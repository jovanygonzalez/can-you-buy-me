package handlers

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"

	db "github.com/can-you-buy-me/db/sqlc"
	"github.com/can-you-buy-me/internal/apperr"
	"github.com/can-you-buy-me/internal/auction"
	"github.com/can-you-buy-me/internal/middleware"
	"github.com/can-you-buy-me/internal/profile"
	pb "github.com/can-you-buy-me/pkg/gen/profile/v1"
)

const (
	defaultCollections = 6
	maxCollections     = 24
	// collectionPieces son las que caben en una repisa chica.
	collectionPieces = 4
)

// currencies es la moneda de cada país con subastas.
var currencies = map[string]string{"MX": "MXN", "BR": "BRL"}

// ProfileHandler muestra lo que cualquiera puede ver de un postor. Nada de lo
// que devuelve identifica a la persona fuera de la plataforma.
type ProfileHandler struct {
	pb.UnimplementedProfileServiceServer
	queries *db.Queries
}

// NewProfileHandler crea un nuevo ProfileHandler.
func NewProfileHandler(queries *db.Queries) *ProfileHandler {
	return &ProfileHandler{queries: queries}
}

// GetProfile devuelve lo que un postor ha ganado y cómo puja en un país. De un
// perfil privado, quien no es su dueño solo recibe de quién es.
func (h *ProfileHandler) GetProfile(ctx context.Context, req *pb.GetProfileRequest) (*pb.Profile, error) {
	currency, err := currencyOf(req.CountryCode)
	if err != nil {
		return nil, err
	}
	bidder, err := h.bidder(ctx, req.BidderId, req.CountryCode)
	if err != nil {
		return nil, err
	}
	out := &pb.Profile{
		Bidder:    &pb.Bidder{Id: bidder.ID, Alias: bidder.Alias},
		Currency:  currency,
		IsPrivate: bidder.IsProfilePrivate,
		Habits:    &pb.Habits{},
	}
	viewerID, signedIn := middleware.GetUserIDFromContext(ctx)
	if bidder.IsProfilePrivate && (!signedIn || viewerID != bidder.ID) {
		return out, nil
	}
	out.JoinedAtUnixMs = unixMs(bidder.JoinedAt.Time)
	out.FirstBidAtUnixMs = unixMs(bidder.FirstBidAt.Time)
	if !bidder.FirstBidAt.Valid {
		return out, nil
	}

	wins, err := h.queries.ListWins(ctx, db.ListWinsParams{BidderID: bidder.ID, CountryCode: req.CountryCode})
	if err != nil {
		return nil, fmt.Errorf("list wins: %w", err)
	}
	for _, w := range wins {
		win := &pb.Win{
			AuctionId:      w.AuctionID,
			ClosedAtUnixMs: unixMs(w.ClosedAt.Time),
			Amount:         auction.Cents(w.AmountCents).Float(),
		}
		if w.RunnerUpCents > 0 {
			margin := auction.Cents(w.AmountCents - w.RunnerUpCents).Float()
			win.Margin = &margin
		}
		out.Wins = append(out.Wins, win)
	}

	lost, err := h.queries.ListLostBids(ctx, db.ListLostBidsParams{BidderID: bidder.ID, CountryCode: req.CountryCode})
	if err != nil {
		return nil, fmt.Errorf("list lost bids: %w", err)
	}
	for _, l := range lost {
		out.LostBids = append(out.LostBids, &pb.LostBid{
			AuctionId:      l.AuctionID,
			ClosedAtUnixMs: unixMs(l.ClosedAt.Time),
			LastBid:        auction.Cents(l.LastBidCents).Float(),
			FinalPrice:     auction.Cents(l.FinalPriceCents).Float(),
			Winner:         &pb.Bidder{Id: l.WinnerID, Alias: l.WinnerAlias},
		})
	}

	stats, err := h.queries.GetBiddingStats(ctx, db.GetBiddingStatsParams{
		BidderID:           bidder.ID,
		CountryCode:        req.CountryCode,
		FinalWindowSeconds: auction.FinalWindow.Seconds(),
	})
	if err != nil {
		return nil, fmt.Errorf("read bidding stats: %w", err)
	}
	out.Habits = habitsToProto(profile.HabitsFrom(profile.Stats(stats)))
	return out, nil
}

// GetHeadToHead devuelve las piezas por las que pujaron tanto quien pregunta
// como otro postor, y que ganó uno de los dos. Nada si el otro es privado.
func (h *ProfileHandler) GetHeadToHead(ctx context.Context, req *pb.GetHeadToHeadRequest) (*pb.GetHeadToHeadResponse, error) {
	viewer, err := activeUser(ctx, h.queries)
	if err != nil {
		return nil, err
	}
	if _, err := currencyOf(req.CountryCode); err != nil {
		return nil, err
	}
	bidder, err := h.bidder(ctx, req.BidderId, req.CountryCode)
	if err != nil {
		return nil, err
	}
	out := &pb.GetHeadToHeadResponse{}
	if bidder.ID == viewer.ID || bidder.IsProfilePrivate {
		return out, nil
	}
	rows, err := h.queries.ListCrossings(ctx, db.ListCrossingsParams{
		ViewerID: viewer.ID, BidderID: bidder.ID, CountryCode: req.CountryCode,
	})
	if err != nil {
		return nil, fmt.Errorf("list crossings: %w", err)
	}
	for _, c := range rows {
		out.Crossings = append(out.Crossings, &pb.Crossing{
			AuctionId:      c.AuctionID,
			ClosedAtUnixMs: unixMs(c.ClosedAt.Time),
			YourBid:        auction.Cents(c.YourBidCents).Float(),
			TheirBid:       auction.Cents(c.TheirBidCents).Float(),
		})
	}
	return out, nil
}

// ListCollections devuelve a quienes han ganado piezas en un país, sin los
// perfiles privados.
func (h *ProfileHandler) ListCollections(ctx context.Context, req *pb.ListCollectionsRequest) (*pb.ListCollectionsResponse, error) {
	if _, err := currencyOf(req.CountryCode); err != nil {
		return nil, err
	}
	limit := req.Limit
	if limit <= 0 {
		limit = defaultCollections
	}
	rows, err := h.queries.ListCollections(ctx, db.ListCollectionsParams{
		CountryCode: req.CountryCode, MaxRows: min(limit, maxCollections),
	})
	if err != nil {
		return nil, fmt.Errorf("list collections: %w", err)
	}
	out := &pb.ListCollectionsResponse{}
	for _, c := range rows {
		out.Collections = append(out.Collections, &pb.Collection{
			Bidder:     &pb.Bidder{Id: c.BidderID, Alias: c.Alias},
			AuctionIds: c.AuctionIds[:min(len(c.AuctionIds), collectionPieces)],
			Total:      int32(len(c.AuctionIds)),
		})
	}
	return out, nil
}

func (h *ProfileHandler) bidder(ctx context.Context, id int32, country string) (db.GetPublicBidderRow, error) {
	bidder, err := h.queries.GetPublicBidder(ctx, db.GetPublicBidderParams{BidderID: id, CountryCode: country})
	if errors.Is(err, pgx.ErrNoRows) {
		return bidder, apperr.New(apperr.BidderNotFound, "bidder not found")
	}
	if err != nil {
		return bidder, fmt.Errorf("load bidder: %w", err)
	}
	return bidder, nil
}

func currencyOf(country string) (string, error) {
	currency, ok := currencies[country]
	if !ok {
		return "", apperr.InvalidField("country_code", apperr.Invalid, "country_code must be MX or BR")
	}
	return currency, nil
}

func habitsToProto(h profile.Habits) *pb.Habits {
	out := &pb.Habits{LateWins: ratioToProto(h.LateWins), MinimumRaises: ratioToProto(h.MinimumRaises)}
	if h.QuickReplySeconds != nil {
		out.QuickReplies = &pb.QuickReplies{MedianSeconds: *h.QuickReplySeconds}
	}
	return out
}

func ratioToProto(r *profile.Ratio) *pb.Ratio {
	if r == nil {
		return nil
	}
	return &pb.Ratio{Count: r.Count, Total: r.Total}
}
