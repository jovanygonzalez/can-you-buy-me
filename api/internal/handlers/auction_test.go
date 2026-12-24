package handlers

import (
	"context"
	"net"
	"testing"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/status"
	"google.golang.org/grpc/test/bufconn"

	"github.com/can-you-buy-me/internal/auction"
	"github.com/can-you-buy-me/internal/middleware"
	"github.com/can-you-buy-me/internal/security"
	pb "github.com/can-you-buy-me/pkg/gen/auction/v1"
)

type silent struct{}

func (silent) PublishState(auction.State) {}

// setupAuctions levanta el servicio con el interceptor real. La subasta 7 está
// abierta; "jade" es el usuario 1 y el 2 puja con su número.
func setupAuctions(t *testing.T) (client pb.AuctionServiceClient, exec func(sql string, args ...any)) {
	t.Helper()
	authHandler, pool := setupAuth(t)
	exec = func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(context.Background(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`INSERT INTO users (email, name, alias) VALUES ('ana@example.com', 'Ana Pérez', 'jade'), ('luis@example.com', 'Luis', NULL)`)
	exec(`INSERT INTO auctions (id, internal_name, base_price, min_raise, scheduled_at, status, closes_at)
		VALUES (7, 'test', 3000, 100, now(), 'active', now() + interval '1 hour')`)

	jwtManager, err := security.NewJWTManager()
	if err != nil {
		t.Fatal(err)
	}
	server := grpc.NewServer(grpc.UnaryInterceptor(middleware.AuthInterceptor(jwtManager)))
	pb.RegisterAuctionServiceServer(server, NewAuctionHandler(authHandler.queries, auction.NewService(pool, silent{})))
	listener := bufconn.Listen(1 << 20)
	go func() { _ = server.Serve(listener) }()
	t.Cleanup(server.Stop)
	conn, err := grpc.NewClient("passthrough:///test",
		grpc.WithContextDialer(func(context.Context, string) (net.Conn, error) { return listener.Dial() }),
		grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.Close() })
	return pb.NewAuctionServiceClient(conn), exec
}

func TestListBids(t *testing.T) {
	client, exec := setupAuctions(t)
	ctx := context.Background() // sin sesión: el historial es público

	empty, err := client.ListBids(ctx, &pb.ListBidsRequest{AuctionId: 7})
	if err != nil || len(empty.Bids) != 0 {
		t.Fatalf("without bids: %v, %v", empty, err)
	}

	exec(`INSERT INTO bids (auction_id, user_id, bid_amount, is_valid) VALUES
		(7, 1, 3000, true), (7, 2, 3100.50, true), (7, 2, 9000, false), (7, 1, 3300, true)`)
	exec(`UPDATE auctions SET version = 4, current_highest_bid = 3300, highest_bidder_id = 1 WHERE id = 7`)
	res, err := client.ListBids(ctx, &pb.ListBidsRequest{AuctionId: 7})
	if err != nil {
		t.Fatal(err)
	}
	want := []struct {
		bidder int32
		alias  string
		amount float64
	}{{1, "jade", 3300}, {2, "", 3100.50}, {1, "jade", 3000}}
	if len(res.Bids) != len(want) || res.Version != 4 {
		t.Fatalf("got %v", res)
	}
	for i, w := range want {
		b := res.Bids[i]
		if b.BidderId != w.bidder || b.BidderAlias != w.alias || b.Amount != w.amount {
			t.Errorf("bid %d: got %v, want %+v", i, b, w)
		}
		if age := res.ServerNowUnixMs - b.PlacedAtUnixMs; age < 0 || age > time.Minute.Milliseconds() {
			t.Errorf("bid %d is %d ms old", i, age)
		}
	}

	a, err := client.GetAuction(ctx, &pb.GetAuctionRequest{AuctionId: 7})
	if err != nil || a.HighestBidderAlias != "jade" {
		t.Errorf("leader alias: %v, %v", a, err)
	}
	if _, err := client.ListBids(ctx, &pb.ListBidsRequest{AuctionId: 999}); status.Code(err) != codes.NotFound {
		t.Errorf("unknown auction: %v", err)
	}
	if _, err := client.PlaceBid(ctx, &pb.PlaceBidRequest{AuctionId: 7, BidAmount: 5000}); status.Code(err) != codes.Unauthenticated {
		t.Errorf("bid without session: %v", err)
	}
}

func TestListBidsKeepsTheNewest(t *testing.T) {
	client, exec := setupAuctions(t)
	exec(`INSERT INTO bids (auction_id, user_id, bid_amount) SELECT 7, 1, 3000 + n FROM generate_series(1, 600) n`)
	res, err := client.ListBids(context.Background(), &pb.ListBidsRequest{AuctionId: 7})
	if err != nil {
		t.Fatal(err)
	}
	if n := len(res.Bids); n != maxHistory || res.Bids[0].Amount != 3600 || res.Bids[n-1].Amount != 3101 {
		t.Errorf("%d bids, from %v to %v", n, res.Bids[0].Amount, res.Bids[n-1].Amount)
	}
}
