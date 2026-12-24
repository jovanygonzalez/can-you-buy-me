package handlers

import (
	"context"
	"fmt"
	"slices"
	"testing"
	"time"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/proto"

	"github.com/can-you-buy-me/internal/middleware"
	accountpb "github.com/can-you-buy-me/pkg/gen/account/v1"
	pb "github.com/can-you-buy-me/pkg/gen/profile/v1"
)

// Postores de estas pruebas; todos existen, solo Ana tiene alias.
const (
	ana int32 = iota + 1
	beto
	caro
	dana
)

type profileFixture struct {
	*testing.T
	h    *ProfileHandler
	exec func(string, ...any)
}

func setupProfiles(t *testing.T) *profileFixture {
	t.Helper()
	authHandler, pool := setupAuth(t)
	f := &profileFixture{T: t, h: NewProfileHandler(authHandler.queries)}
	f.exec = func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(context.Background(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	f.exec(`INSERT INTO users (id, email, name, alias)
		SELECT n, n || '@example.com', 'Nombre Real', CASE WHEN n = 1 THEN 'ana_mx' END FROM generate_series(1, 4) n`)
	return f
}

// bid es una puja hecha `before` segundos antes del cierre.
type bid struct {
	user   int32
	amount float64
	before int
}

// auction guarda una subasta (base 1000, aumento 100) que cierra el día `id` de
// noviembre. Si status es "closed", gana la última puja.
func (f *profileFixture) auction(id int32, country, status string, bids ...bid) {
	f.Helper()
	f.exec(`INSERT INTO auctions (id, internal_name, base_price, min_raise, currency, country_code, status, scheduled_at, closes_at)
		VALUES ($1, 'test', 1000, 100, 'MXN', $2, $3, now(), $4)`, id, country, status, closing(id))
	for _, b := range bids {
		f.exec(`INSERT INTO bids (auction_id, user_id, bid_amount, created_at)
			VALUES ($1, $2, $3, $4::timestamptz)`, id, b.user, b.amount, closing(id).Add(-time.Duration(b.before)*time.Second))
	}
	if status == "closed" && len(bids) > 0 {
		last := bids[len(bids)-1]
		f.exec(`UPDATE auctions SET winner_id = $2, final_price = $3 WHERE id = $1`, id, last.user, last.amount)
	}
}

func closing(id int32) time.Time {
	return time.Date(2026, 11, int(id), 21, 0, 0, 0, time.UTC)
}

func (f *profileFixture) profile(id int32, country string) *pb.Profile {
	f.Helper()
	p, err := f.h.GetProfile(context.Background(), &pb.GetProfileRequest{BidderId: id, CountryCode: country})
	if err != nil {
		f.Fatal(err)
	}
	return p
}

func (f *profileFixture) crossings(viewer, bidder int32) []*pb.Crossing {
	f.Helper()
	ctx := context.WithValue(context.Background(), middleware.ContextUserID, viewer)
	res, err := f.h.GetHeadToHead(ctx, &pb.GetHeadToHeadRequest{BidderId: bidder, CountryCode: "MX"})
	if err != nil {
		f.Fatal(err)
	}
	return res.Crossings
}

func TestProfileStates(t *testing.T) {
	f := setupProfiles(t)
	f.auction(1, "MX", "closed", bid{beto, 1000, 900}, bid{ana, 1100, 800}, bid{beto, 1250.50, 700}, bid{ana, 1400, 600})
	f.auction(2, "MX", "closed", bid{ana, 1000, 500})
	f.auction(3, "MX", "active", bid{ana, 1000, 900}, bid{caro, 1100, 800})
	f.auction(4, "MX", "cancelled", bid{beto, 1000, 900}, bid{ana, 1100, 800})
	f.auction(5, "BR", "closed", bid{ana, 1000, 900}, bid{beto, 1100, 800})
	f.auction(6, "MX", "closed") // nadie pujó

	// Ganó: solo las cerradas de México, de la más reciente a la más antigua.
	p := f.profile(ana, "MX")
	if p.Bidder.Id != ana || p.Bidder.Alias != "ana_mx" || p.Currency != "MXN" || p.JoinedAtUnixMs == 0 {
		t.Errorf("header: %v", p)
	}
	if want := closing(1).Add(-800 * time.Second).UnixMilli(); p.FirstBidAtUnixMs != want {
		t.Errorf("first bid at %d; want %d", p.FirstBidAtUnixMs, want)
	}
	if len(p.Wins) != 2 || p.Wins[0].AuctionId != 2 || p.Wins[1].AuctionId != 1 || len(p.LostBids) != 0 {
		t.Fatalf("wins: %v, lost: %v", p.Wins, p.LostBids)
	}
	if p.Wins[0].Margin != nil {
		t.Errorf("nobody else bid, but margin = %v", p.Wins[0].GetMargin())
	}
	if w := p.Wins[1]; w.Amount != 1400 || w.GetMargin() != 149.50 || w.ClosedAtUnixMs != closing(1).UnixMilli() {
		t.Errorf("win: %v", w)
	}

	// Pujó sin ganar: su última puja, no la primera.
	p = f.profile(beto, "MX")
	if len(p.Wins) != 0 || len(p.LostBids) != 1 {
		t.Fatalf("wins: %v, lost: %v", p.Wins, p.LostBids)
	}
	if l := p.LostBids[0]; l.AuctionId != 1 || l.LastBid != 1250.50 || l.FinalPrice != 1400 || l.Winner.Id != ana || l.Winner.Alias != "ana_mx" {
		t.Errorf("lost bid: %v", l)
	}
	if p = f.profile(beto, "BR"); len(p.Wins) != 1 || p.Wins[0].AuctionId != 5 || p.Currency != "BRL" {
		t.Errorf("Brazil: %v", p)
	}

	// Solo puja en la que está en vivo, y nunca ha pujado.
	if p = f.profile(caro, "MX"); p.FirstBidAtUnixMs == 0 || len(p.Wins)+len(p.LostBids) != 0 {
		t.Errorf("only live: %v", p)
	}
	if p = f.profile(dana, "MX"); p.FirstBidAtUnixMs != 0 || p.JoinedAtUnixMs == 0 || p.Habits == nil || len(p.Wins)+len(p.LostBids) != 0 {
		t.Errorf("never bid: %v", p)
	}

	// Una puja anulada no cuenta como segundo lugar ni como derrota.
	f.exec(`UPDATE bids SET is_valid = false WHERE auction_id = 1 AND user_id = $1`, beto)
	if m := f.profile(ana, "MX").Wins[1].Margin; m != nil {
		t.Errorf("margin over invalid bids: %v", *m)
	}
	if p = f.profile(beto, "MX"); len(p.LostBids) != 0 {
		t.Errorf("lost with invalid bids: %v", p.LostBids)
	}
}

func TestProfileErrors(t *testing.T) {
	f := setupProfiles(t)
	f.exec(`UPDATE users SET is_active = false WHERE id = $1`, beto)
	for _, c := range []struct {
		id      int32
		country string
		want    codes.Code
	}{
		{ana, "MX", codes.OK},
		{beto, "MX", codes.NotFound},
		{99, "MX", codes.NotFound},
		{0, "MX", codes.NotFound},
		{ana, "", codes.InvalidArgument},
		{ana, "mx", codes.InvalidArgument},
		{ana, "US", codes.InvalidArgument},
	} {
		_, err := f.h.GetProfile(context.Background(), &pb.GetProfileRequest{BidderId: c.id, CountryCode: c.country})
		if status.Code(err) != c.want {
			t.Errorf("profile %d in %q: %v; want %v", c.id, c.country, err, c.want)
		}
		viewer := context.WithValue(context.Background(), middleware.ContextUserID, caro)
		_, err = f.h.GetHeadToHead(viewer, &pb.GetHeadToHeadRequest{BidderId: c.id, CountryCode: c.country})
		if status.Code(err) != c.want {
			t.Errorf("head to head with %d in %q: %v; want %v", c.id, c.country, err, c.want)
		}
	}
	if _, err := f.h.GetHeadToHead(context.Background(), &pb.GetHeadToHeadRequest{BidderId: ana, CountryCode: "MX"}); status.Code(err) != codes.Unauthenticated {
		t.Errorf("without session: %v", err)
	}
	if _, err := f.h.ListCollections(context.Background(), &pb.ListCollectionsRequest{}); status.Code(err) != codes.InvalidArgument {
		t.Errorf("collections without country: %v", err)
	}
}

func TestHeadToHead(t *testing.T) {
	f := setupProfiles(t)
	f.auction(1, "MX", "closed", bid{ana, 1000, 900}, bid{beto, 1100, 800}, bid{ana, 1200, 700})
	f.auction(2, "MX", "closed", bid{ana, 1000, 900}, bid{beto, 1100, 800})
	f.auction(3, "MX", "closed", bid{ana, 1000, 900}, bid{beto, 1100, 800}, bid{caro, 1200, 700}) // ganó otra
	f.auction(4, "MX", "active", bid{ana, 1000, 900}, bid{beto, 1100, 800})
	f.auction(5, "BR", "closed", bid{ana, 1000, 900}, bid{beto, 1100, 800})
	f.auction(6, "MX", "closed", bid{ana, 1000, 900})

	check := func(viewer, bidder int32, want ...[3]float64) {
		t.Helper()
		var got [][3]float64
		for _, c := range f.crossings(viewer, bidder) {
			got = append(got, [3]float64{float64(c.AuctionId), c.YourBid, c.TheirBid})
			if c.ClosedAtUnixMs != closing(c.AuctionId).UnixMilli() {
				t.Errorf("auction %d closed at %d", c.AuctionId, c.ClosedAtUnixMs)
			}
		}
		if !slices.Equal(got, want) {
			t.Errorf("%d against %d: got %v, want %v", viewer, bidder, got, want)
		}
	}
	check(ana, beto, [3]float64{2, 1000, 1100}, [3]float64{1, 1200, 1100})
	check(beto, ana, [3]float64{2, 1100, 1000}, [3]float64{1, 1100, 1200})
	check(ana, dana)
	check(ana, ana)
}

func TestListCollections(t *testing.T) {
	f := setupProfiles(t)
	for id := int32(1); id <= 5; id++ {
		f.auction(id, "MX", "closed", bid{ana, 1000, 900})
	}
	f.auction(6, "MX", "closed", bid{beto, 1000, 900})
	f.auction(7, "MX", "closed", bid{dana, 1000, 900})
	f.auction(8, "BR", "closed", bid{caro, 1000, 900})
	f.auction(9, "MX", "active", bid{caro, 1000, 900})
	f.exec(`UPDATE users SET is_active = false WHERE id = $1`, dana)

	list := func(limit int32) string {
		t.Helper()
		res, err := f.h.ListCollections(context.Background(), &pb.ListCollectionsRequest{CountryCode: "MX", Limit: limit})
		if err != nil {
			t.Fatal(err)
		}
		var out string
		for _, c := range res.Collections {
			out += fmt.Sprintf("%d%s:%v/%d ", c.Bidder.Id, c.Bidder.Alias, c.AuctionIds, c.Total)
		}
		return out
	}
	if got, want := list(0), "2:[6]/1 1ana_mx:[5 4 3 2]/5 "; got != want {
		t.Errorf("got %s; want %s", got, want)
	}
	if got, want := list(1), "2:[6]/1 "; got != want {
		t.Errorf("limit 1: got %s; want %s", got, want)
	}
}

func TestProfileHabits(t *testing.T) {
	f := setupProfiles(t)
	// En cada subasta lo superan dos veces y contesta en 40 y 20 segundos. Beto
	// salta 250 al final, así que Ana nunca deja de pujar el mínimo.
	battle := func(id int32, last int) {
		f.auction(id, "MX", "closed",
			bid{ana, 1000, 1000}, bid{beto, 1100, 900}, bid{ana, 1200, 860},
			bid{beto, 1450, last + 20}, bid{ana, 1550, last})
	}
	battle(1, 120) // justo en el límite
	battle(2, 60)
	if h := f.profile(ana, "MX").Habits; h.LateWins != nil || h.MinimumRaises != nil || h.QuickReplies != nil {
		t.Errorf("two auctions are not enough: %v", h)
	}
	battle(3, 121)
	// En vivo no cuenta.
	f.auction(4, "MX", "active", bid{ana, 5000, 900}, bid{beto, 6000, 800}, bid{ana, 9000, 10})

	h := f.profile(ana, "MX").Habits
	if h.LateWins.GetCount() != 2 || h.LateWins.GetTotal() != 3 {
		t.Errorf("late wins: %v; want 2 of 3", h.LateWins)
	}
	if h.MinimumRaises != nil {
		t.Errorf("9 bids are not enough: %v", h.MinimumRaises)
	}
	if h.QuickReplies.GetMedianSeconds() != 30 {
		t.Errorf("quick replies: %v; want 30", h.QuickReplies)
	}

	// Subir su propia puja no es contestar, y no es el mínimo.
	f.auction(5, "MX", "closed", bid{ana, 1000, 9000}, bid{ana, 1500, 5000}, bid{beto, 1600, 4000})
	h = f.profile(ana, "MX").Habits
	if h.MinimumRaises.GetCount() != 10 || h.MinimumRaises.GetTotal() != 11 {
		t.Errorf("minimum raises: %v; want 10 of 11", h.MinimumRaises)
	}
	if h.QuickReplies.GetMedianSeconds() != 30 || h.LateWins.GetTotal() != 3 {
		t.Errorf("raising your own bid changed other habits: %v", h)
	}
	if h := f.profile(beto, "MX").Habits; h.LateWins != nil || h.QuickReplies != nil {
		t.Errorf("Beto won once and answers slowly: %v", h)
	}
}

func TestPrivateProfile(t *testing.T) {
	f := setupProfiles(t)
	f.auction(1, "MX", "closed", bid{beto, 1000, 900}, bid{ana, 1100, 800})
	f.auction(2, "MX", "closed", bid{ana, 1000, 900}, bid{beto, 1100, 800})
	accounts := NewAccountHandler(f.h.queries)
	as := func(user int32) context.Context {
		return context.WithValue(context.Background(), middleware.ContextUserID, user)
	}
	setPrivate := func(private bool) {
		t.Helper()
		got, err := accounts.SetProfileVisibility(as(ana), &accountpb.SetProfileVisibilityRequest{IsPrivate: private})
		if err != nil || got.IsProfilePrivate != private {
			t.Fatalf("set private %v: %v, %v", private, got, err)
		}
	}
	view := func(ctx context.Context) *pb.Profile {
		t.Helper()
		p, err := f.h.GetProfile(ctx, &pb.GetProfileRequest{BidderId: ana, CountryCode: "MX"})
		if err != nil {
			t.Fatal(err)
		}
		return p
	}
	collections := func() int {
		t.Helper()
		res, err := f.h.ListCollections(context.Background(), &pb.ListCollectionsRequest{CountryCode: "MX"})
		if err != nil {
			t.Fatal(err)
		}
		return len(res.Collections)
	}

	if view(context.Background()).IsPrivate || collections() != 2 {
		t.Error("profiles should start public")
	}

	setPrivate(true)
	// El mensaje completo: un campo nuevo que se filtre rompe esta prueba.
	want := &pb.Profile{Bidder: &pb.Bidder{Id: ana, Alias: "ana_mx"}, Currency: "MXN", Habits: &pb.Habits{}, IsPrivate: true}
	for name, ctx := range map[string]context.Context{"visitor": context.Background(), "someone else": as(beto)} {
		if got := view(ctx); !proto.Equal(got, want) {
			t.Errorf("%s sees %v", name, got)
		}
	}
	if p := view(as(ana)); !p.IsPrivate || len(p.Wins) != 1 || len(p.LostBids) != 1 || p.FirstBidAtUnixMs == 0 {
		t.Errorf("the owner should see everything: %v", p)
	}
	if got := f.crossings(beto, ana); len(got) != 0 {
		t.Errorf("head to head with a private profile: %v", got)
	}
	if got := f.crossings(ana, beto); len(got) != 2 {
		t.Errorf("a private bidder can still compare: %v", got)
	}
	if collections() != 1 {
		t.Error("private profiles should not be listed")
	}

	setPrivate(false)
	if p := view(context.Background()); p.IsPrivate || len(p.Wins) != 1 || collections() != 2 {
		t.Errorf("public again: %v", p)
	}

	f.exec(`UPDATE users SET is_active = false WHERE id = $1`, ana)
	for name, ctx := range map[string]context.Context{"removed account": as(ana), "no session": context.Background()} {
		_, err := accounts.SetProfileVisibility(ctx, &accountpb.SetProfileVisibilityRequest{IsPrivate: true})
		if status.Code(err) != codes.Unauthenticated {
			t.Errorf("%s: %v", name, err)
		}
	}
}
