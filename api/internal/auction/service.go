package auction

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	db "github.com/can-you-buy-me/db/sqlc"
	"github.com/can-you-buy-me/internal/apperr"
)

// txTimeout limita cuánto puede tardar una transacción del motor.
const txTimeout = 5 * time.Second

var (
	ErrNotFound         = apperr.New(apperr.AuctionNotFound, "auction not found")
	ErrNotActive        = apperr.New(apperr.AuctionNotActive, "auction is not active")
	ErrAlreadyOpened    = apperr.New(apperr.AuctionAlreadyOpened, "auction was already opened")
	ErrInvalidTime      = apperr.InvalidField("closes_at", apperr.Invalid, "closing time must be in the future")
	ErrInvalidExtension = apperr.InvalidField("minutes", apperr.Invalid, "minutes must be positive")
)

// Rejection es el motivo por el que no se aceptó una puja.
type Rejection int

const (
	Accepted Rejection = iota
	TooLow
	NotOpen
)

// BidResult es la respuesta a una puja, con el estado que la decidió.
type BidResult struct {
	Rejection Rejection
	// BidID es 0 si se rechazó o si era el reintento de una puja ya aceptada.
	BidID int64
	State State
}

// Notifier avisa a los navegadores. Es de mejor esfuerzo: no decide nada y no
// debe bloquear.
type Notifier interface {
	PublishState(State)
}

// Service aplica las reglas de la subasta sobre Postgres.
type Service struct {
	pool     *pgxpool.Pool
	queries  *db.Queries
	notifier Notifier
	gates    gates

	// SimulatePayments marca cada compra como pagada al cerrar, mientras no
	// exista el cobro con Stripe. Solo para desarrollo.
	SimulatePayments bool
}

func NewService(pool *pgxpool.Pool, notifier Notifier) *Service {
	return &Service{
		pool:     pool,
		queries:  db.New(pool),
		notifier: notifier,
		gates:    gates{m: map[int32]*gate{}},
	}
}

// PlaceBid registra una puja si alcanza el mínimo y la subasta sigue abierta.
// Las pujas de una misma subasta se procesan de una en una; con montos iguales
// gana la primera.
func (s *Service) PlaceBid(ctx context.Context, auctionID, userID int32, amount Cents) (BidResult, error) {
	g := s.gates.get(auctionID)
	if seen, low := g.tooLow(userID, amount); low {
		return BidResult{Rejection: TooLow, State: seen}, nil
	}
	if err := g.enter(ctx); err != nil {
		return BidResult{}, err
	}
	defer g.leave()
	// Pudo subir el precio mientras esperaba su turno.
	if seen, low := g.tooLow(userID, amount); low {
		return BidResult{Rejection: TooLow, State: seen}, nil
	}

	var result BidResult
	state, err := s.change(ctx, auctionID, func(ctx context.Context, q *db.Queries, st *State) (bool, error) {
		switch {
		case st.isRetryOf(userID, amount):
			return false, nil
		case !st.IsOpen():
			result.Rejection = NotOpen
			return false, nil
		case amount < st.MinNextBid():
			result.Rejection = TooLow
			return false, nil
		}

		st.ClosesAt = st.closingAfterBid()
		st.HighestBid = amount
		st.HighestBidder = userID
		st.Version++
		bid, err := q.ApplyBid(ctx, db.ApplyBidParams{
			AuctionID: auctionID, UserID: userID, AmountCents: int64(amount),
			ClosesAt: timestamptz(st.ClosesAt), Version: st.Version,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			return false, apperr.ErrAccountRemoved
		}
		if err != nil {
			return false, fmt.Errorf("apply bid: %w", err)
		}
		result.BidID = bid.ID
		st.HighestBidderAlias = bid.Alias
		return true, nil
	})
	if errors.Is(err, ErrNotFound) {
		s.gates.drop(auctionID)
	}
	if err != nil {
		return BidResult{}, err
	}
	if result.Rejection == NotOpen {
		g.seen.Store(nil)
	} else {
		g.seen.Store(&state)
	}
	result.State = state
	return result, nil
}

// Open abre hasta closesAt una subasta que todavía no tiene hora de cierre.
func (s *Service) Open(ctx context.Context, auctionID int32, closesAt time.Time) (State, error) {
	// Postgres guarda microsegundos: que el aviso diga lo mismo que la base.
	closesAt = closesAt.Truncate(time.Microsecond)
	return s.change(ctx, auctionID, func(ctx context.Context, q *db.Queries, st *State) (bool, error) {
		// Las activas de antes de closes_at también necesitan abrirse.
		if st.Status != statusDraft && !(st.Status == statusActive && st.ClosesAt.IsZero()) {
			return false, ErrAlreadyOpened
		}
		if !closesAt.After(st.Now) {
			return false, ErrInvalidTime
		}
		st.Status = statusActive
		st.ClosesAt = closesAt
		st.Version++
		if err := q.OpenAuction(ctx, db.OpenAuctionParams{
			ID: auctionID, ClosesAt: timestamptz(closesAt), Version: st.Version,
		}); err != nil {
			return false, err
		}
		return true, audit(ctx, q, "auction_opened", *st, nil)
	})
}

// Extend agrega tiempo a una subasta activa, contado desde su cierre o, si ya
// venció, desde ahora.
func (s *Service) Extend(ctx context.Context, auctionID int32, extra time.Duration) (State, error) {
	if extra <= 0 {
		return State{}, ErrInvalidExtension
	}
	return s.change(ctx, auctionID, func(ctx context.Context, q *db.Queries, st *State) (bool, error) {
		if st.Status != statusActive || st.ClosesAt.IsZero() {
			return false, ErrNotActive
		}
		from := st.ClosesAt
		if from.Before(st.Now) {
			from = st.Now
		}
		return true, moveClosing(ctx, q, st, from.Add(extra), "auction_extended")
	})
}

// Close cierra una subasta activa antes de tiempo; gana quien va al frente.
func (s *Service) Close(ctx context.Context, auctionID int32) (State, error) {
	return s.change(ctx, auctionID, func(ctx context.Context, q *db.Queries, st *State) (bool, error) {
		if st.Status != statusActive {
			return false, ErrNotActive
		}
		return true, s.closeAuction(ctx, q, st, st.Now, "auction_closed_by_admin")
	})
}

// change ejecuta fn con la subasta bloqueada y avisa después del commit si fn
// cambió algo. fn debe dejar st igual a lo que escribió en la base.
func (s *Service) change(
	ctx context.Context,
	auctionID int32,
	fn func(ctx context.Context, q *db.Queries, st *State) (changed bool, err error),
) (State, error) {
	// Si el cliente se desconecta a media transacción, se termina igual: así el
	// aviso siempre sale y no se tira la conexión a la base.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), txTimeout)
	defer cancel()

	var st State
	var changed bool
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.queries.WithTx(tx)
		row, err := q.LockAuction(ctx, auctionID)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		if err != nil {
			return fmt.Errorf("lock auction: %w", err)
		}
		st = stateFrom(row)
		changed, err = fn(ctx, q, &st)
		return err
	})
	if err != nil {
		return State{}, err
	}
	if changed {
		s.notifier.PublishState(st)
	}
	return st, nil
}

func moveClosing(ctx context.Context, q *db.Queries, st *State, closesAt time.Time, event string) error {
	previous := st.ClosesAt
	st.ClosesAt = closesAt
	st.Version++
	if err := q.MoveClosing(ctx, db.MoveClosingParams{
		ID: st.AuctionID, ClosesAt: timestamptz(closesAt), Version: st.Version,
	}); err != nil {
		return err
	}
	return audit(ctx, q, event, *st, map[string]any{"previous_closes_at": previous})
}

// closeAuction declara al ganador y crea su compra, todo en la transacción de q.
func (s *Service) closeAuction(ctx context.Context, q *db.Queries, st *State, closedAt time.Time, event string) error {
	st.Status = statusClosed
	st.ClosesAt = closedAt
	st.Version++
	if err := q.CloseAuction(ctx, db.CloseAuctionParams{
		ID: st.AuctionID, ClosedAt: timestamptz(closedAt), Version: st.Version,
	}); err != nil {
		return err
	}
	if err := audit(ctx, q, event, *st, nil); err != nil {
		return err
	}
	if st.HighestBidder == 0 {
		return nil
	}

	created, err := q.CreatePurchase(ctx, db.CreatePurchaseParams{
		AuctionID: st.AuctionID, Paid: s.SimulatePayments,
	})
	if err != nil {
		return fmt.Errorf("create purchase: %w", err)
	}
	if created == 0 {
		// Mejor cerrar y avisar que dejar la subasta abierta para siempre.
		slog.Error("auction already had a purchase; it was kept", "auction_id", st.AuctionID, "winner_id", st.HighestBidder)
		return audit(ctx, q, "purchase_conflict", *st, nil)
	}
	if err := audit(ctx, q, "purchase_created", *st, nil); err != nil {
		return err
	}
	if s.SimulatePayments {
		return audit(ctx, q, "payment_simulated", *st, nil)
	}
	return nil
}

// audit registra un cambio de la subasta. Las pujas tienen su propia tabla.
func audit(ctx context.Context, q *db.Queries, event string, st State, extra map[string]any) error {
	meta := map[string]any{
		"closes_at":   st.ClosesAt,
		"highest_bid": st.HighestBid.Float(),
		"currency":    st.Currency,
		"version":     st.Version,
	}
	for k, v := range extra {
		meta[k] = v
	}
	data, err := json.Marshal(meta)
	if err != nil {
		return err
	}
	return q.CreateAuditLog(ctx, db.CreateAuditLogParams{
		EventType: event,
		// Quien va al frente; al cerrar, el ganador.
		UserID:    pgtype.Int4{Int32: st.HighestBidder, Valid: st.HighestBidder != 0},
		AuctionID: pgtype.Int4{Int32: st.AuctionID, Valid: true},
		Metadata:  data,
	})
}

func stateFrom(row db.LockAuctionRow) State {
	return State{
		AuctionID:          row.ID,
		Status:             row.Status,
		CountryCode:        row.CountryCode,
		Currency:           row.Currency,
		BasePrice:          Cents(row.BasePriceCents),
		HighestBid:         Cents(row.HighestBidCents),
		HighestBidder:      row.HighestBidderID,
		HighestBidderAlias: row.HighestBidderAlias,
		MinRaise:           Cents(row.MinRaiseCents),
		ClosesAt:           row.ClosesAt.Time,
		Version:            row.Version,
		Now:                row.Now.Time,
	}
}

func timestamptz(t time.Time) pgtype.Timestamptz {
	return pgtype.Timestamptz{Time: t, Valid: true}
}
