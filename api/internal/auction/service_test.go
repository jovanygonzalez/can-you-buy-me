package auction

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/can-you-buy-me/internal/apperr"
)

const (
	testBase  Cents = 300000
	testRaise Cents = 10000
	testUsers       = 50
)

type recorder struct {
	mu     sync.Mutex
	states []State
}

func (r *recorder) PublishState(st State) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.states = append(r.states, st)
}

func (r *recorder) of(auctionID int32) []State {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []State
	for _, st := range r.states {
		if st.AuctionID == auctionID {
			out = append(out, st)
		}
	}
	return out
}

type fixture struct {
	*testing.T
	pool    *pgxpool.Pool
	service *Service
	sent    *recorder
	users   []int32
}

// setup usa una base desechable (make test-integration). Exige que el nombre
// termine en _test porque borra las tablas.
func setup(t *testing.T) *fixture {
	t.Helper()
	url := os.Getenv("TEST_DB_URL")
	if url == "" {
		t.Skip("TEST_DB_URL not set; run make test-integration")
	}
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasSuffix(cfg.ConnConfig.Database, "_test") {
		t.Fatalf("refusing to truncate database %q", cfg.ConnConfig.Database)
	}
	cfg.MaxConns = 10
	pool, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	sent := &recorder{}
	f := &fixture{T: t, pool: pool, service: NewService(pool, sent), sent: sent}
	f.exec(`TRUNCATE payments, bids, audit_log, auctions, user_identities, users RESTART IDENTITY CASCADE`)
	f.exec(`INSERT INTO users (email, name) SELECT 'u' || n || '@example.com', 'u' || n FROM generate_series(1, $1::int) n`, testUsers)
	for i := int32(1); i <= testUsers; i++ {
		f.users = append(f.users, i)
	}
	return f
}

func (f *fixture) exec(sql string, args ...any) {
	f.Helper()
	if _, err := f.pool.Exec(context.Background(), sql, args...); err != nil {
		f.Fatal(err)
	}
}

func scan[V any](f *fixture, sql string, args ...any) V {
	f.Helper()
	var v V
	if err := f.pool.QueryRow(context.Background(), sql, args...).Scan(&v); err != nil {
		f.Fatal(err)
	}
	return v
}

// live crea una subasta activa que cierra en left.
func (f *fixture) live(left time.Duration) int32 {
	f.Helper()
	return scan[int32](f, `
		INSERT INTO auctions (id, internal_name, base_price, min_raise, scheduled_at, status, closes_at)
		SELECT COALESCE(MAX(id), 0) + 1, 'test', 3000, 100, now(), 'active', clock_timestamp() + $1::bigint * interval '1 microsecond'
		FROM auctions RETURNING id`, left.Microseconds())
}

func (f *fixture) bid(auctionID, userID int32, amount Cents) BidResult {
	f.Helper()
	r, err := f.service.PlaceBid(context.Background(), auctionID, userID, amount)
	if err != nil {
		f.Fatal(err)
	}
	return r
}

// consistent comprueba que subasta e historial cuentan lo mismo.
func (f *fixture) consistent(auctionID int32) {
	f.Helper()
	if n := scan[int](f, `
		SELECT count(*) FROM (
			SELECT bid_amount - lag(bid_amount) OVER (ORDER BY id) AS raise FROM bids WHERE auction_id = $1
		) t WHERE raise < 100`, auctionID); n != 0 {
		f.Errorf("%d bids do not raise the previous one by the minimum", n)
	}
	if !scan[bool](f, `
		SELECT (a.current_highest_bid, a.highest_bidder_id) IS NOT DISTINCT FROM (b.bid_amount, b.user_id)
		FROM auctions a LEFT JOIN LATERAL (
			SELECT * FROM bids WHERE auction_id = a.id ORDER BY id DESC LIMIT 1
		) b ON true WHERE a.id = $1`, auctionID) {
		f.Error("auction leader does not match the last bid")
	}
}

func TestBidRules(t *testing.T) {
	f := setup(t)
	id := f.live(time.Hour)

	if r := f.bid(id, 1, testBase-1); r.Rejection != TooLow {
		t.Errorf("below base price: %v", r.Rejection)
	}
	first := f.bid(id, 1, testBase)
	if first.Rejection != Accepted || first.BidID == 0 {
		t.Fatalf("base price: %+v", first)
	}
	if left := first.State.ClosesAt.Sub(first.State.Now); left < 59*time.Minute {
		t.Errorf("early bid moved the clock: %v left", left)
	}
	if r := f.bid(id, 2, testBase+testRaise-1); r.Rejection != TooLow || r.State.MinNextBid() != testBase+testRaise {
		t.Errorf("below raise: %+v", r)
	}
	if r := f.bid(id, 2, testBase); r.Rejection != TooLow {
		t.Errorf("same amount from someone else: %v", r.Rejection)
	}
	if r := f.bid(id, 1, testBase); r.Rejection != Accepted || r.BidID != 0 {
		t.Errorf("retry should succeed without a new bid: %+v", r)
	}
	if r := f.bid(id, 1, testBase+testRaise); r.Rejection != Accepted {
		t.Errorf("leader raising: %v", r.Rejection)
	}
	if n := scan[int](f, `SELECT count(*) FROM bids`); n != 2 {
		t.Errorf("%d bids stored; want 2", n)
	}
	if n := len(f.sent.of(id)); n != 2 {
		t.Errorf("%d updates sent; want one per accepted bid", n)
	}
	f.consistent(id)

	if _, err := f.service.PlaceBid(context.Background(), 999, 1, testBase); !errors.Is(err, ErrNotFound) {
		t.Errorf("unknown auction: %v", err)
	}
	f.exec(`UPDATE auctions SET status = 'draft' WHERE id = $1`, id)
	if r := f.bid(id, 2, testBase*2); r.Rejection != NotOpen {
		t.Errorf("draft: %v", r.Rejection)
	}
}

// Los avisos nombran a quien va ganando: al pujar, al repetirse y al cerrar.
func TestUpdatesCarryLeaderAlias(t *testing.T) {
	f := setup(t)
	f.exec(`UPDATE users SET alias = 'jade' WHERE id = 2`)
	id := f.live(time.Hour)
	last := func() State {
		states := f.sent.of(id)
		return states[len(states)-1]
	}

	f.bid(id, 2, testBase)
	if got := last(); got.HighestBidderAlias != "jade" {
		t.Errorf("after bid: %q", got.HighestBidderAlias)
	}
	if err := f.service.publishLive(context.Background()); err != nil {
		t.Fatal(err)
	}
	if got := last(); got.HighestBidderAlias != "jade" {
		t.Errorf("heartbeat: %q", got.HighestBidderAlias)
	}
	f.bid(id, 3, testBase+testRaise)
	if got := last(); got.HighestBidder != 3 || got.HighestBidderAlias != "" {
		t.Errorf("leader without alias: %+v", got)
	}
	f.bid(id, 2, testBase+2*testRaise)
	if _, err := f.service.Close(context.Background(), id); err != nil {
		t.Fatal(err)
	}
	if got := last(); got.Status != statusClosed || got.HighestBidderAlias != "jade" {
		t.Errorf("closing: %+v", got)
	}
}

func TestLateBidResetsClock(t *testing.T) {
	f := setup(t)
	id := f.live(40 * time.Second)
	r := f.bid(id, 1, testBase)
	if left := r.State.ClosesAt.Sub(r.State.Now); left != FinalWindow {
		t.Errorf("closes in %v; want %v", left, FinalWindow)
	}
	stored := scan[time.Time](f, `SELECT closes_at FROM auctions WHERE id = $1`, id)
	if !stored.Equal(r.State.ClosesAt) {
		t.Errorf("stored %v, answered %v", stored, r.State.ClosesAt)
	}
}

func TestSameAmountHasOneWinner(t *testing.T) {
	f := setup(t)
	id := f.live(time.Hour)
	var accepted atomic.Int32
	var wg sync.WaitGroup
	for i := range 1000 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			// Usuario distinto al ganador o reintento del ganador: solo cuenta
			// quien creó una puja.
			r, err := f.service.PlaceBid(context.Background(), id, f.users[i%testUsers], testBase)
			if err != nil {
				t.Error(err)
			} else if r.BidID != 0 {
				accepted.Add(1)
			}
		}()
	}
	wg.Wait()
	if n := accepted.Load(); n != 1 {
		t.Errorf("%d bids won the same price", n)
	}
	f.consistent(id)
}

func TestConcurrentBidsAlwaysRise(t *testing.T) {
	f := setup(t)
	id := f.live(time.Hour)
	// Otra instancia de Go: comparte la base, no la fila en memoria.
	other := NewService(f.pool, f.sent)
	var wg sync.WaitGroup
	for i := range 600 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			svc := f.service
			if i%2 == 0 {
				svc = other
			}
			amount := testBase + Cents(i*7919%600)*testRaise
			if _, err := svc.PlaceBid(context.Background(), id, f.users[i%testUsers], amount); err != nil {
				t.Error(err)
			}
		}()
	}
	wg.Wait()
	f.consistent(id)
	if got := scan[int64](f, `SELECT (current_highest_bid * 100)::bigint FROM auctions WHERE id = $1`, id); Cents(got) != testBase+599*testRaise {
		t.Errorf("highest bid %d; want the maximum offered", got)
	}
	if !scan[bool](f, `SELECT version = (SELECT count(*) FROM bids WHERE auction_id = a.id) FROM auctions a WHERE id = $1`, id) {
		t.Error("version does not match accepted bids")
	}
}

func TestBidsRacingTheClose(t *testing.T) {
	f := setup(t)
	id := f.live(time.Hour)
	f.bid(id, 1, testBase)
	var wg sync.WaitGroup
	for i := range 200 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if i == 100 {
				if _, err := f.service.Close(context.Background(), id); err != nil {
					t.Error(err)
				}
				return
			}
			if _, err := f.service.PlaceBid(context.Background(), id, f.users[i%testUsers], testBase+Cents(i+1)*testRaise); err != nil {
				t.Error(err)
			}
		}()
	}
	wg.Wait()
	f.consistent(id)
	if !scan[bool](f, `SELECT status = 'closed' AND winner_id = highest_bidder_id AND final_price = current_highest_bid FROM auctions WHERE id = $1`, id) {
		t.Error("winner does not match the last accepted bid")
	}
	if r := f.bid(id, 2, testBase*10); r.Rejection != NotOpen {
		t.Errorf("bid after close: %v", r.Rejection)
	}
}

// Una subasta trabada no debe usar todas las conexiones.
func TestBusyAuctionDoesNotBlockOthers(t *testing.T) {
	f := setup(t)
	mx, br := f.live(time.Hour), f.live(time.Hour)
	ctx := context.Background()
	tx, err := f.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(ctx, `SELECT 1 FROM auctions WHERE id = $1 FOR UPDATE`, mx); err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	for i := range 100 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, _ = f.service.PlaceBid(ctx, mx, f.users[i%testUsers], testBase+Cents(i)*testRaise)
		}()
	}
	time.Sleep(100 * time.Millisecond)
	start := time.Now()
	r := f.bid(br, 1, testBase)
	if took := time.Since(start); r.Rejection != Accepted || took > time.Second {
		t.Errorf("other auction: %v in %v", r.Rejection, took)
	}
	_ = tx.Rollback(ctx)
	wg.Wait()
	f.consistent(mx)
}

func TestCloser(t *testing.T) {
	f := setup(t)
	ctx := context.Background()
	closer := NewCloser(f.service)
	if err := closer.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	sold, unsold, open := f.live(time.Hour), f.live(-time.Second), f.live(time.Minute)
	f.bid(sold, 7, testBase)
	f.exec(`UPDATE auctions SET closes_at = clock_timestamp() WHERE id = $1`, sold)

	if r := f.bid(sold, 8, testBase*2); r.Rejection != NotOpen {
		t.Errorf("expired but not yet closed: %v", r.Rejection)
	}
	for range 2 { // repetir no cambia nada
		if err := closer.Tick(ctx); err != nil {
			t.Fatal(err)
		}
	}
	if !scan[bool](f, `SELECT status = 'closed' AND winner_id = 7 AND final_price = 3000 AND ended_at IS NOT NULL FROM auctions WHERE id = $1`, sold) {
		t.Error("sold auction not closed with its winner")
	}
	if !scan[bool](f, `SELECT status = 'closed' AND winner_id IS NULL AND final_price IS NULL FROM auctions WHERE id = $1`, unsold) {
		t.Error("auction without bids should close without a winner")
	}
	if s := scan[string](f, `SELECT status FROM auctions WHERE id = $1`, open); s != statusActive {
		t.Errorf("open auction is %s", s)
	}
	if n := scan[int](f, `SELECT count(*) FROM audit_log WHERE event_type = 'auction_closed'`); n != 2 {
		t.Errorf("%d closings audited; want 2", n)
	}
	states := f.sent.of(sold)
	if last := states[len(states)-1]; last.Status != statusClosed || last.HighestBidder != 7 {
		t.Errorf("last update: %+v", last)
	}
}

func TestDowntimeGivesTwoMinutes(t *testing.T) {
	f := setup(t)
	expired, ending, far := f.live(-3*time.Minute), f.live(5*time.Second), f.live(time.Hour)
	closer := NewCloser(f.service)
	check := func(when string) {
		t.Helper()
		if err := closer.Tick(context.Background()); err != nil {
			t.Fatal(err)
		}
		for _, id := range []int32{expired, ending} {
			if !scan[bool](f, `SELECT status = 'active' AND closes_at > clock_timestamp() + interval '110 seconds' FROM auctions WHERE id = $1`, id) {
				t.Errorf("%s: auction %d did not get two minutes", when, id)
			}
		}
	}
	check("startup")
	if !scan[bool](f, `SELECT version = 0 FROM auctions WHERE id = $1`, far) {
		t.Error("auction far from closing was touched")
	}
	f.exec(`UPDATE auctions SET closes_at = clock_timestamp() - interval '1 second' WHERE id = ANY($1)`, []int32{expired, ending})
	closer.lastOK = time.Now().Add(-maxBlindTime - time.Second)
	check("after losing the database")
}

// El id une la subasta con su página: Postgres no debe inventar uno.
func TestAuctionNeedsExplicitID(t *testing.T) {
	f := setup(t)
	_, err := f.pool.Exec(context.Background(),
		`INSERT INTO auctions (internal_name, base_price, scheduled_at) VALUES ('sin id', 3000, now())`)
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "23502" || pgErr.ColumnName != "id" {
		t.Fatalf("insert without id: got %v, want not-null violation on id", err)
	}
}

func TestManualOperation(t *testing.T) {
	f := setup(t)
	ctx := context.Background()
	id := scan[int32](f, `INSERT INTO auctions (id, internal_name, base_price, scheduled_at) VALUES (1, 'draft', 3000, now()) RETURNING id`)

	if _, err := f.service.Extend(ctx, id, time.Minute); !errors.Is(err, ErrNotActive) {
		t.Errorf("extend draft: %v", err)
	}
	if _, err := f.service.Open(ctx, id, time.Now().Add(-time.Minute)); !errors.Is(err, ErrInvalidTime) {
		t.Errorf("open in the past: %v", err)
	}
	opened, err := f.service.Open(ctx, id, time.Now().Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.Open(ctx, id, time.Now().Add(time.Hour)); !errors.Is(err, ErrAlreadyOpened) {
		t.Errorf("open twice: %v", err)
	}
	extended, err := f.service.Extend(ctx, id, 5*time.Minute)
	if err != nil || extended.ClosesAt.Sub(opened.ClosesAt) != 5*time.Minute {
		t.Errorf("extend: %v, %v", extended.ClosesAt.Sub(opened.ClosesAt), err)
	}
	if _, err := f.service.Close(ctx, id); err != nil {
		t.Error(err)
	}
	if _, err := f.service.Close(ctx, id); !errors.Is(err, ErrNotActive) {
		t.Errorf("close twice: %v", err)
	}
	if got := scan[string](f, `SELECT string_agg(event_type, ',' ORDER BY id) FROM audit_log`); got != "auction_opened,auction_extended,auction_closed_by_admin" {
		t.Errorf("audit log: %s", got)
	}
}

// Una corrección manual en la base debe verse en unos segundos.
func TestHeartbeatPicksUpManualFixes(t *testing.T) {
	f := setup(t)
	id := f.live(time.Hour)
	f.bid(id, 1, testBase*3)
	f.exec(`UPDATE auctions SET current_highest_bid = NULL, highest_bidder_id = NULL WHERE id = $1`, id)
	if err := f.service.publishLive(context.Background()); err != nil {
		t.Fatal(err)
	}
	if r := f.bid(id, 2, testBase); r.Rejection != Accepted {
		t.Errorf("after fix: %v", r.Rejection)
	}
}

func BenchmarkPlaceBid(b *testing.B) {
	url := os.Getenv("TEST_DB_URL")
	if !strings.Contains(url, "_test") {
		b.Skip("TEST_DB_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		b.Fatal(err)
	}
	defer pool.Close()
	var user, id int32
	email := fmt.Sprintf("bench-%d@example.com", time.Now().UnixNano())
	if err := pool.QueryRow(ctx, `INSERT INTO users (email, name) VALUES ($1, 'b') RETURNING id`, email).Scan(&user); err != nil {
		b.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `INSERT INTO auctions (id, internal_name, base_price, min_raise, scheduled_at, status, closes_at) SELECT COALESCE(MAX(id), 0) + 1, 'b', 1, 1, now(), 'active', now() + interval '1 day' FROM auctions RETURNING id`).Scan(&id); err != nil {
		b.Fatal(err)
	}
	svc := NewService(pool, &recorder{})
	b.ResetTimer()
	for i := range b.N {
		if r, err := svc.PlaceBid(ctx, id, user, Cents(100*(i+1))); err != nil || r.Rejection != Accepted {
			b.Fatal(r, err)
		}
	}
}

// El token de una cuenta desactivada sigue siendo válido hasta por un día.
func TestInactiveAccountCannotBid(t *testing.T) {
	f := setup(t)
	id := f.live(time.Hour)
	f.exec(`UPDATE users SET is_active = false WHERE id = 1`)
	for _, user := range []int32{1, 9999} {
		if _, err := f.service.PlaceBid(context.Background(), id, user, testBase); !errors.Is(err, apperr.ErrAccountRemoved) {
			t.Errorf("user %d: got %v", user, err)
		}
	}
	if n := scan[int](f, `SELECT count(*) FROM bids`); n != 0 {
		t.Errorf("stored %d bids", n)
	}
	if v := scan[int64](f, `SELECT version FROM auctions WHERE id = $1`, id); v != 0 {
		t.Errorf("the auction moved to version %d", v)
	}
	if len(f.sent.of(id)) != 0 {
		t.Error("a rejected bid was announced")
	}
	if res, err := f.service.PlaceBid(context.Background(), id, 2, testBase); err != nil || res.Rejection != Accepted {
		t.Errorf("the next bidder: %+v, %v", res, err)
	}
}
