package handlers

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	db "github.com/can-you-buy-me/db/sqlc"
	"github.com/can-you-buy-me/internal/apperr"
	"github.com/can-you-buy-me/internal/auction"
	pb "github.com/can-you-buy-me/pkg/gen/auction/v1"
)

// maxHistory limita cuántas pujas devuelve ListBids.
const maxHistory = 500

// AuctionHandler traduce entre gRPC y el motor de pujas (internal/auction).
type AuctionHandler struct {
	pb.UnimplementedAuctionServiceServer
	queries *db.Queries
	service *auction.Service
}

// NewAuctionHandler crea un nuevo AuctionHandler.
func NewAuctionHandler(queries *db.Queries, service *auction.Service) *AuctionHandler {
	return &AuctionHandler{queries: queries, service: service}
}

// PlaceBid registra una puja. Un rechazo por monto o por cierre no es un error
// gRPC: responde success=false con el motivo y el estado actual.
func (h *AuctionHandler) PlaceBid(ctx context.Context, req *pb.PlaceBidRequest) (*pb.PlaceBidResponse, error) {
	userID, err := sessionUser(ctx)
	if err != nil {
		return nil, err
	}
	if req.AuctionId <= 0 {
		return nil, auction.ErrNotFound
	}
	amount, err := auction.CentsFrom(req.BidAmount)
	if err != nil {
		return nil, err
	}

	// TODO: exigir tarjeta ANTES de aceptar pujas reales. Falta que el webhook de
	// Stripe marque has_active_payment_method; hoy siempre es false y el check
	// bloquearía todas las pujas.

	result, err := h.service.PlaceBid(ctx, req.AuctionId, userID, amount)
	if err != nil {
		return nil, fmt.Errorf("place bid in auction %d: %w", req.AuctionId, err)
	}

	st := result.State
	out := &pb.PlaceBidResponse{
		Success:           result.Rejection == auction.Accepted,
		BidId:             result.BidID,
		CurrentHighestBid: st.HighestBid.Float(),
		MinNextBid:        st.MinNextBid().Float(),
		ClosesAtUnixMs:    unixMs(st.ClosesAt),
		ServerNowUnixMs:   unixMs(st.Now),
		Version:           st.Version,
	}
	switch result.Rejection {
	case auction.TooLow:
		out.Rejection = pb.BidRejection_BID_REJECTION_TOO_LOW
		out.Message = fmt.Sprintf("bid must be at least %.2f", out.MinNextBid)
	case auction.NotOpen:
		out.Rejection = pb.BidRejection_BID_REJECTION_NOT_OPEN
		out.Message = "auction is not open for bidding"
	default:
		out.Message = "bid accepted"
	}
	return out, nil
}

// GetAuction devuelve el estado de una subasta. Se llama al abrir la página y
// después de cada reconexión; los cambios llegan por NATS.
func (h *AuctionHandler) GetAuction(ctx context.Context, req *pb.GetAuctionRequest) (*pb.Auction, error) {
	row, err := h.queries.GetAuctionByID(ctx, req.AuctionId)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, auction.ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("get auction %d: %w", req.AuctionId, err)
	}
	out := auctionToProto(row.Auction, row.ServerNow.Time)
	out.HighestBidderAlias = row.HighestBidderAlias
	return out, nil
}

// ListBids devuelve las pujas más recientes de una subasta. Las siguientes
// llegan por NATS, dentro del estado.
func (h *AuctionHandler) ListBids(ctx context.Context, req *pb.ListBidsRequest) (*pb.ListBidsResponse, error) {
	// Primero la versión: así la lista nunca está más atrasada de lo que dice.
	row, err := h.queries.GetAuctionByID(ctx, req.AuctionId)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, auction.ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("get auction %d: %w", req.AuctionId, err)
	}
	bids, err := h.queries.ListBidHistory(ctx, db.ListBidHistoryParams{AuctionID: req.AuctionId, Limit: maxHistory})
	if err != nil {
		return nil, fmt.Errorf("list bids of auction %d: %w", req.AuctionId, err)
	}

	out := &pb.ListBidsResponse{
		Bids:            make([]*pb.Bid, 0, len(bids)),
		Version:         row.Auction.Version,
		ServerNowUnixMs: unixMs(row.ServerNow.Time),
	}
	for _, b := range bids {
		out.Bids = append(out.Bids, &pb.Bid{
			Id:             b.ID,
			BidderId:       b.UserID,
			BidderAlias:    b.Alias,
			Amount:         auction.Cents(b.AmountCents).Float(),
			PlacedAtUnixMs: unixMs(b.PlacedAt.Time),
		})
	}
	return out, nil
}

// ListAuctions devuelve el catálogo (filtrable por status).
func (h *AuctionHandler) ListAuctions(ctx context.Context, req *pb.ListAuctionsRequest) (*pb.ListAuctionsResponse, error) {
	if req.Status != "" && !slices.Contains(auction.Statuses, req.Status) {
		return nil, apperr.InvalidField("status", apperr.Invalid, "unknown auction status")
	}
	limit := req.Limit
	// Es público: limitar cuánto se puede pedir de una vez.
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	offset := req.Offset
	if offset < 0 {
		offset = 0
	}

	var rows []db.Auction
	var err error
	if req.Status != "" {
		rows, err = h.queries.ListAuctionsByStatus(ctx, db.ListAuctionsByStatusParams{
			Status: pgtype.Text{String: req.Status, Valid: true},
			Limit:  limit,
			Offset: offset,
		})
	} else {
		rows, err = h.queries.ListActiveAuctions(ctx, db.ListActiveAuctionsParams{
			Limit:  limit,
			Offset: offset,
		})
	}
	if err != nil {
		return nil, fmt.Errorf("list auctions: %w", err)
	}
	now, err := h.queries.DatabaseNow(ctx)
	if err != nil {
		return nil, fmt.Errorf("read clock: %w", err)
	}

	out := make([]*pb.Auction, 0, len(rows))
	for _, a := range rows {
		out = append(out, auctionToProto(a, now.Time))
	}
	return &pb.ListAuctionsResponse{Auctions: out, Total: int32(len(out))}, nil
}

// auctionToProto mapea una fila de la BD al mensaje proto.
func auctionToProto(a db.Auction, now time.Time) *pb.Auction {
	return &pb.Auction{
		Id:                a.ID,
		BasePrice:         numVal(a.BasePrice),
		CurrentHighestBid: numVal(a.CurrentHighestBid),
		ScheduledAtUnix:   tsUnix(a.ScheduledAt),
		StartedAtUnix:     tsUnix(a.StartedAt),
		EndedAtUnix:       tsUnix(a.EndedAt),
		Status:            textVal(a.Status),
		WinnerId:          int4Val(a.WinnerID),
		HighestBidderId:   int4Val(a.HighestBidderID),
		ClosesAtUnixMs:    unixMs(a.ClosesAt.Time),
		ServerNowUnixMs:   unixMs(now),
		Version:           a.Version,
		MinRaise:          numVal(a.MinRaise),
		Currency:          a.Currency,
		CountryCode:       textVal(a.CountryCode),
	}
}

// --- helpers de conversión pgtype → tipos proto ---

func textVal(t pgtype.Text) string {
	if t.Valid {
		return t.String
	}
	return ""
}

func int4Val(i pgtype.Int4) int32 {
	if i.Valid {
		return i.Int32
	}
	return 0
}

func numVal(n pgtype.Numeric) float64 {
	if !n.Valid {
		return 0
	}
	f, err := n.Float64Value()
	if err != nil {
		return 0
	}
	return f.Float64
}

func tsUnix(t pgtype.Timestamp) int64 {
	if t.Valid {
		return t.Time.Unix()
	}
	return 0
}

// unixMs convierte a milisegundos; una fecha vacía es 0.
func unixMs(t time.Time) int64 {
	if t.IsZero() {
		return 0
	}
	return t.UnixMilli()
}
