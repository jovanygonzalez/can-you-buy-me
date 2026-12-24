package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/can-you-buy-me/internal/apperr"
	"github.com/can-you-buy-me/internal/auction"
	accountpb "github.com/can-you-buy-me/pkg/gen/account/v1"
	auctionpb "github.com/can-you-buy-me/pkg/gen/auction/v1"
	authpb "github.com/can-you-buy-me/pkg/gen/auth/v1"
	errorspb "github.com/can-you-buy-me/pkg/gen/errors/v1"
	paymentpb "github.com/can-you-buy-me/pkg/gen/payment/v1"
	profilepb "github.com/can-you-buy-me/pkg/gen/profile/v1"
	purchasepb "github.com/can-you-buy-me/pkg/gen/purchase/v1"
)

// Los códigos se prueban con cada handler; aquí, los motivos que la web usa
// para decidir qué mostrar.
func TestReasons(t *testing.T) {
	purchases, accounts, ana, _, exec := setupPurchases(t)
	q := accounts.queries
	if _, err := purchases.SetPurchaseAddress(ana, &purchasepb.SetPurchaseAddressRequest{AuctionId: 1, Address: mxAddress()}); err != nil {
		t.Fatal(err)
	}
	exec(`UPDATE purchases SET shipped_at = now() WHERE auction_id = 1`)
	profiles, auctions := NewProfileHandler(q), NewAuctionHandler(q, auction.NewService(purchases.pool, silent{}))
	payments := NewPaymentHandler(q, nil)
	login := &AuthHandler{}
	bg := context.Background()
	check := func(name string, err error, want errorspb.ErrorReason) {
		t.Helper()
		if err == nil {
			t.Errorf("%s: no error, want %v", name, want)
		} else if got := apperr.From(err).Reason; got != want {
			t.Errorf("%s: got %v (%v), want %v", name, got, err, want)
		}
	}

	_, err := accounts.GetAccount(bg, &accountpb.GetAccountRequest{})
	check("no session", err, apperr.SessionInvalid)
	_, err = accounts.SetAlias(ana, &accountpb.SetAliasRequest{Alias: "admin"})
	check("reserved alias", err, apperr.AliasTaken)
	_, err = login.LoginWithProvider(bg, &authpb.LoginWithProviderRequest{Provider: "facebook", IdToken: "x"})
	check("unknown provider", err, apperr.ProviderDisabled)
	_, err = auctions.GetAuction(bg, &auctionpb.GetAuctionRequest{AuctionId: 99})
	check("missing auction", err, apperr.AuctionNotFound)
	_, err = auctions.ListAuctions(bg, &auctionpb.ListAuctionsRequest{Status: "open"})
	check("unknown status", err, apperr.InvalidFields)
	_, err = auctions.PlaceBid(ana, &auctionpb.PlaceBidRequest{AuctionId: 99, BidAmount: 10})
	check("bid in a missing auction", err, apperr.AuctionNotFound)
	_, err = auctions.PlaceBid(ana, &auctionpb.PlaceBidRequest{AuctionId: 1, BidAmount: -1})
	check("negative bid", err, apperr.InvalidFields)
	_, err = profiles.GetProfile(bg, &profilepb.GetProfileRequest{BidderId: 99, CountryCode: "MX"})
	check("missing bidder", err, apperr.BidderNotFound)
	_, err = purchases.SetPurchaseAddress(ana, &purchasepb.SetPurchaseAddressRequest{AuctionId: 3, Address: mxAddress()})
	check("someone else's purchase", err, apperr.PurchaseNotFound)
	_, err = purchases.SetPurchaseAddress(ana, &purchasepb.SetPurchaseAddressRequest{AuctionId: 1, Address: mxAddress()})
	check("shipped purchase", err, apperr.PurchaseShipped)
	_, err = payments.InitializeStripePayment(ana, &paymentpb.InitializeStripePaymentRequest{})
	check("no Stripe", err, apperr.PaymentsUnavailable)

	exec(`UPDATE users SET is_active = false`)
	_, err = accounts.GetAccount(ana, &accountpb.GetAccountRequest{})
	check("inactive: account", err, apperr.AccountRemoved)
	_, err = purchases.ListMyPurchases(ana, &purchasepb.ListMyPurchasesRequest{})
	check("inactive: purchases", err, apperr.AccountRemoved)
	_, err = profiles.GetHeadToHead(ana, &profilepb.GetHeadToHeadRequest{BidderId: 2, CountryCode: "MX"})
	check("inactive: head to head", err, apperr.AccountRemoved)
}

func TestAdminErrors(t *testing.T) {
	mux := http.NewServeMux()
	NewAdminHandler(nil, "right").Register(mux)
	for name, tc := range map[string]struct {
		token, body, reason string
		code                int
	}{
		"bad token": {"wrong", `{}`, "SESSION_INVALID", http.StatusUnauthorized},
		"bad body":  {"right", `{"nope": 1}`, "INVALID_FIELDS", http.StatusBadRequest},
	} {
		req := httptest.NewRequest("POST", "/admin/close-auction", strings.NewReader(tc.body))
		req.Header.Set("Authorization", "Bearer "+tc.token)
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, req)
		var body struct {
			Error struct {
				Reason    string `json:"reason"`
				RequestID string `json:"request_id"`
			} `json:"error"`
		}
		if err := json.Unmarshal(res.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if res.Code != tc.code || body.Error.Reason != tc.reason || body.Error.RequestID == "" {
			t.Errorf("%s: %d %s", name, res.Code, res.Body)
		}
	}
}
