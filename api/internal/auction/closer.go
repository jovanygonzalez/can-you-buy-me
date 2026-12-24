package auction

import (
	"context"
	"errors"
	"log/slog"
	"time"

	db "github.com/can-you-buy-me/db/sqlc"
)

const (
	closeInterval = time.Second
	// heartbeatInterval repite el estado para quien se perdió un aviso.
	heartbeatInterval = 5 * time.Second
	// maxBlindTime es cuánto puede pasar sin revisar antes de asumir que la
	// gente no pudo pujar.
	maxBlindTime = 10 * time.Second
)

// Closer cierra las subastas vencidas. La precisión no depende de él: pasada la
// hora de cierre ninguna puja entra, aunque Closer tarde en declarar al ganador.
type Closer struct {
	service *Service
	lastOK  time.Time
}

func NewCloser(service *Service) *Closer { return &Closer{service: service} }

// Run revisa hasta que se cancele ctx. Conviene llamar antes a Tick una vez,
// para dar el tiempo de gracia antes de recibir pujas.
func (c *Closer) Run(ctx context.Context) {
	tick := time.NewTicker(closeInterval)
	defer tick.Stop()
	heartbeat := time.NewTicker(heartbeatInterval)
	defer heartbeat.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
			if err := c.Tick(ctx); err != nil && ctx.Err() == nil {
				slog.Error("closer: check failed, will retry", "error", err)
			}
		case <-heartbeat.C:
			if err := c.service.publishLive(ctx); err != nil && ctx.Err() == nil {
				slog.Error("closer: heartbeat failed, will retry", "error", err)
			}
		}
	}
}

// Tick cierra lo vencido. Tras un arranque o una caída, primero da FinalWindow
// completa a lo que estaba por cerrar: nadie pierde por una falla nuestra.
func (c *Closer) Tick(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, txTimeout)
	defer cancel()
	if c.lastOK.IsZero() || time.Since(c.lastOK) > maxBlindTime {
		if err := c.service.grantGrace(ctx); err != nil {
			return err
		}
	}
	if err := c.service.closeExpired(ctx); err != nil {
		return err
	}
	c.lastOK = time.Now()
	return nil
}

func (s *Service) grantGrace(ctx context.Context) error {
	return s.eachClosingWithin(ctx, FinalWindow, func(ctx context.Context, q *db.Queries, st *State) (bool, error) {
		if st.Status != statusActive || st.ClosesAt.Sub(st.Now) >= FinalWindow {
			return false, nil
		}
		slog.Warn("auction extended after downtime", "auction_id", st.AuctionID)
		return true, moveClosing(ctx, q, st, st.Now.Add(FinalWindow), "auction_extended_after_downtime")
	})
}

func (s *Service) closeExpired(ctx context.Context) error {
	return s.eachClosingWithin(ctx, 0, func(ctx context.Context, q *db.Queries, st *State) (bool, error) {
		// Una puja o una extensión pudo mover el reloj antes del bloqueo.
		if st.Status != statusActive || st.IsOpen() {
			return false, nil
		}
		return true, s.closeAuction(ctx, q, st, st.ClosesAt, "auction_closed")
	})
}

// eachClosingWithin aplica fn a cada subasta que cierra dentro de d. Si una
// falla sigue con las demás.
func (s *Service) eachClosingWithin(
	ctx context.Context,
	d time.Duration,
	fn func(ctx context.Context, q *db.Queries, st *State) (bool, error),
) error {
	now, err := s.queries.DatabaseNow(ctx)
	if err != nil {
		return err
	}
	ids, err := s.queries.ListAuctionsClosingBy(ctx, timestamptz(now.Time.Add(d)))
	if err != nil {
		return err
	}
	var errs []error
	for _, id := range ids {
		st, err := s.change(ctx, id, fn)
		if err != nil {
			errs = append(errs, err)
			continue
		}
		if st.Status == statusClosed {
			s.gates.drop(id)
			slog.Info("auction closed", "auction_id", id,
				"winner_id", st.HighestBidder, "final_price", st.HighestBid.Float(), "currency", st.Currency)
		}
	}
	return errors.Join(errs...)
}

// publishLive repite el estado de las subastas activas y refresca lo que sabe
// cada fila, por si alguien corrigió un precio a mano en la base.
func (s *Service) publishLive(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, txTimeout)
	defer cancel()
	rows, err := s.queries.ListLiveAuctions(ctx)
	if err != nil {
		return err
	}
	for _, row := range rows {
		st := stateFrom(db.LockAuctionRow(row))
		s.gates.get(row.ID).seen.Store(&st)
		s.notifier.PublishState(st)
	}
	return nil
}
