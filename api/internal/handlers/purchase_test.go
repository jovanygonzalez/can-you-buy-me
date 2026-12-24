package handlers

import (
	"context"
	"testing"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/can-you-buy-me/internal/middleware"
	accountpb "github.com/can-you-buy-me/pkg/gen/account/v1"
	pb "github.com/can-you-buy-me/pkg/gen/purchase/v1"
)

// setupPurchases da a Ana la compra 1 (la más vieja) y la 2, y a la otra
// cuenta la 3. Todas pagadas y sin dirección.
func setupPurchases(t *testing.T) (h *PurchaseHandler, accounts *AccountHandler, ana, other context.Context, exec func(string, ...any)) {
	t.Helper()
	authHandler, pool := setupAuth(t)
	session := func(provider, token string) (context.Context, int32) {
		id := login(t, authHandler, provider, token).UserId
		return context.WithValue(context.Background(), middleware.ContextUserID, id), id
	}
	exec = func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(context.Background(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	ana, anaID := session("google", "ana")
	other, otherID := session("apple", "relay")
	exec(`INSERT INTO auctions (id, internal_name, base_price, scheduled_at) SELECT n, 'test', 1, now() FROM generate_series(1, 3) n`)
	exec(`INSERT INTO purchases (auction_id, user_id, country_code, amount, currency, won_at, payment_status, paid_at)
		VALUES (1, $1, 'MX', 3000.50, 'MXN', now() - interval '1 day', 'paid', now()),
		       (2, $1, 'BR', 640, 'BRL', now(), 'paid', now()),
		       (3, $2, 'MX', 900, 'MXN', now(), 'paid', now())`, anaID, otherID)
	return NewPurchaseHandler(pool, authHandler.queries), NewAccountHandler(authHandler.queries), ana, other, exec
}

func listPurchases(t *testing.T, h *PurchaseHandler, ctx context.Context) []*pb.Purchase {
	t.Helper()
	res, err := h.ListMyPurchases(ctx, &pb.ListMyPurchasesRequest{})
	if err != nil {
		t.Fatal(err)
	}
	return res.Purchases
}

func TestListMyPurchases(t *testing.T) {
	h, _, ana, other, _ := setupPurchases(t)

	mine := listPurchases(t, h, ana)
	if len(mine) != 2 || mine[0].AuctionId != 2 || mine[1].AuctionId != 1 {
		t.Fatalf("got %v; want 2 and then 1", mine)
	}
	if p := mine[1]; p.Amount != 3000.50 || p.Currency != "MXN" || p.Address != nil || p.ShippingCost != nil || p.WonAtUnixMs == 0 || p.ShippedAtUnixMs != 0 {
		t.Errorf("unexpected purchase: %v", p)
	}
	if theirs := listPurchases(t, h, other); len(theirs) != 1 || theirs[0].AuctionId != 3 {
		t.Errorf("other account got %v", theirs)
	}
	if _, err := h.ListMyPurchases(context.Background(), nil); status.Code(err) != codes.Unauthenticated {
		t.Errorf("without session: %v", err)
	}
}

func TestPurchaseStages(t *testing.T) {
	h, _, ana, _, exec := setupPurchases(t)
	const address = `address = '{"recipient":"Ana"}'`
	// Cada paso parte de como lo dejó el anterior.
	for _, step := range []struct {
		set  string
		want pb.PurchaseStage
	}{
		{`auction_id = 1`, pb.PurchaseStage_PURCHASE_STAGE_NEEDS_ADDRESS},
		{`payment_status = 'pending', paid_at = NULL`, pb.PurchaseStage_PURCHASE_STAGE_NEEDS_ADDRESS},
		{`payment_status = 'declined'`, pb.PurchaseStage_PURCHASE_STAGE_PAYMENT_DECLINED},
		{address, pb.PurchaseStage_PURCHASE_STAGE_PAYMENT_DECLINED},
		{`payment_status = 'pending'`, pb.PurchaseStage_PURCHASE_STAGE_PAYMENT_PENDING},
		{`payment_status = 'paid', paid_at = now()`, pb.PurchaseStage_PURCHASE_STAGE_PREPARING},
		{`shipped_at = now(), tracking_number = 'ABC', shipping_cost = 480`, pb.PurchaseStage_PURCHASE_STAGE_SHIPPED},
		{`delivered_at = now()`, pb.PurchaseStage_PURCHASE_STAGE_DELIVERED},
	} {
		exec(`UPDATE purchases SET ` + step.set + ` WHERE auction_id = 1`)
		if got := listPurchases(t, h, ana)[1].Stage; got != step.want {
			t.Errorf("after %s: got %v, want %v", step.set, got, step.want)
		}
	}
	if p := listPurchases(t, h, ana)[1]; p.TrackingNumber != "ABC" || p.GetShippingCost() != 480 || p.DeliveredAtUnixMs == 0 {
		t.Errorf("shipping data: %v", p)
	}
}

func TestSetPurchaseAddress(t *testing.T) {
	h, accounts, ana, other, exec := setupPurchases(t)
	set := func(ctx context.Context, id int32, a *accountpb.Address) (*pb.Purchase, codes.Code) {
		p, err := h.SetPurchaseAddress(ctx, &pb.SetPurchaseAddressRequest{AuctionId: id, Address: a})
		return p, status.Code(err)
	}

	p, code := set(ana, 1, mxAddress())
	if code != codes.OK || p.Stage != pb.PurchaseStage_PURCHASE_STAGE_PREPARING || p.Address.Phone != "5512345678" || p.Address.References != "Portón verde" {
		t.Fatalf("first address: %v, %v", p, code)
	}
	if saved := getAccount(t, accounts, ana).Addresses; len(saved) != 1 || saved[0].Street != "Calle Durango 100" {
		t.Errorf("the account had no address, so it should keep this one: %v", saved)
	}

	moved := mxAddress()
	moved.Street = "Otra 200"
	if p, code := set(ana, 1, moved); code != codes.OK || p.Address.Street != "Otra 200" {
		t.Errorf("change: %v, %v", p, code)
	}
	if saved := getAccount(t, accounts, ana).Addresses; saved[0].Street != "Calle Durango 100" {
		t.Error("changing a purchase must not change the account")
	}

	invalid := mxAddress()
	invalid.PostalCode = "1"
	for name, c := range map[string]struct {
		ctx     context.Context
		id      int32
		address *accountpb.Address
		want    codes.Code
	}{
		"someone else's": {other, 1, moved, codes.NotFound},
		"missing":        {ana, 99, moved, codes.NotFound},
		"other country":  {ana, 2, moved, codes.InvalidArgument},
		"invalid":        {ana, 1, invalid, codes.InvalidArgument},
		"empty":          {ana, 1, nil, codes.InvalidArgument},
		"no session":     {context.Background(), 1, moved, codes.Unauthenticated},
	} {
		if _, code := set(c.ctx, c.id, c.address); code != c.want {
			t.Errorf("%s: got %v, want %v", name, code, c.want)
		}
	}

	exec(`UPDATE purchases SET shipped_at = now() WHERE auction_id = 1`)
	if _, code := set(ana, 1, mxAddress()); code != codes.FailedPrecondition {
		t.Errorf("already shipped: %v", code)
	}
	if got := listPurchases(t, h, ana)[1].Address.Street; got != "Otra 200" {
		t.Errorf("address changed after shipping: %s", got)
	}
}
