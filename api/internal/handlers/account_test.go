package handlers

import (
	"context"
	"strings"
	"sync"
	"testing"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/can-you-buy-me/internal/middleware"
	pb "github.com/can-you-buy-me/pkg/gen/account/v1"
)

// setupAccount crea dos usuarios y devuelve el contexto con sesión de cada uno.
func setupAccount(t *testing.T) (h *AccountHandler, ana, other context.Context) {
	t.Helper()
	authHandler, _ := setupAuth(t)
	session := func(provider, token string) context.Context {
		user := login(t, authHandler, provider, token)
		return context.WithValue(context.Background(), middleware.ContextUserID, user.UserId)
	}
	return NewAccountHandler(authHandler.queries), session("google", "ana"), session("apple", "relay")
}

func getAccount(t *testing.T, h *AccountHandler, ctx context.Context) *pb.Account {
	t.Helper()
	res, err := h.GetAccount(ctx, &pb.GetAccountRequest{})
	if err != nil {
		t.Fatal(err)
	}
	return res
}

func setAlias(h *AccountHandler, ctx context.Context, alias string) codes.Code {
	_, err := h.SetAlias(ctx, &pb.SetAliasRequest{Alias: alias})
	return status.Code(err)
}

func mxAddress() *pb.Address {
	return &pb.Address{
		CountryCode: "MX", Recipient: "Ana Pérez", Phone: "+52 55 1234 5678",
		Street: "Calle Durango 100", Neighborhood: "Roma Norte", PostalCode: "06700",
		City: "Cuauhtémoc", State: "CDMX", References: "Portón verde",
	}
}

func TestAlias(t *testing.T) {
	h, ana, other := setupAccount(t)

	if got := getAccount(t, h, ana); got.Alias != "" || got.BidderNumber == 0 || len(got.Addresses) != 0 {
		t.Errorf("new account: %+v", got)
	}
	for _, step := range []struct {
		name  string
		ctx   context.Context
		alias string
		want  codes.Code
	}{
		{"choose", ana, "Ñandu_7", codes.OK},
		{"keep own", ana, "ñandu_7", codes.OK},
		{"taken, other case", other, "ÑANDU_7", codes.AlreadyExists},
		{"reserved", other, "admin", codes.AlreadyExists},
		{"invalid", other, "a b", codes.InvalidArgument},
		{"back to number", ana, "", codes.OK},
		{"both on number", other, "", codes.OK},
		{"released", other, "ñandu_7", codes.OK},
	} {
		if got := setAlias(h, step.ctx, step.alias); got != step.want {
			t.Errorf("%s: got %v, want %v", step.name, got, step.want)
		}
	}
	if a, b := getAccount(t, h, ana).Alias, getAccount(t, h, other).Alias; a != "" || b != "ñandu_7" {
		t.Errorf("got %q and %q", a, b)
	}
}

func TestAliasRace(t *testing.T) {
	h, ana, other := setupAccount(t)

	var results [2]codes.Code
	var wg sync.WaitGroup
	for i, ctx := range []context.Context{ana, other} {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results[i] = setAlias(h, ctx, "jade_verde")
		}()
	}
	wg.Wait()
	if results != [2]codes.Code{codes.OK, codes.AlreadyExists} && results != [2]codes.Code{codes.AlreadyExists, codes.OK} {
		t.Errorf("got %v, want one winner", results)
	}
}

func TestSuggestAliases(t *testing.T) {
	h, ana, other := setupAccount(t)
	suggest := func() []string {
		t.Helper()
		res, err := h.SuggestAliases(ana, &pb.SuggestAliasesRequest{})
		if err != nil {
			t.Fatal(err)
		}
		return res.Aliases
	}

	first := suggest()
	if len(first) != 4 {
		t.Fatalf("got %v, want 4", first)
	}
	// Lo sugerido se puede guardar.
	if got := setAlias(h, ana, first[0]); got != codes.OK {
		t.Errorf("save %q: %v", first[0], got)
	}

	// Ocupado sin distinguir mayúsculas; sugerir no aparta los demás.
	if got := setAlias(h, other, strings.ToUpper(first[1])); got != codes.OK {
		t.Fatalf("save %q: %v", first[1], got)
	}
	free, err := h.freeAliases(context.Background(), []string{first[0], first[1], first[2]})
	if err != nil || len(free) != 1 || free[0] != first[2] {
		t.Errorf("got %v (%v), want only %q", free, err, first[2])
	}

	_, err = h.SuggestAliases(context.Background(), &pb.SuggestAliasesRequest{})
	if got := status.Code(err); got != codes.Unauthenticated {
		t.Errorf("no session: got %v", got)
	}
}

func TestSaveAddress(t *testing.T) {
	h, ana, other := setupAccount(t)
	save := func(a *pb.Address) *pb.Account {
		t.Helper()
		res, err := h.SaveAddress(ana, &pb.SaveAddressRequest{Address: a})
		if err != nil {
			t.Fatal(err)
		}
		return res
	}

	if got := save(mxAddress()).Addresses; len(got) != 1 || got[0].Phone != "5512345678" || got[0].References != "Portón verde" {
		t.Errorf("first save: %+v", got)
	}

	// Guardar otra vez reemplaza, incluso para vaciar las referencias.
	moved := mxAddress()
	moved.Street, moved.References = "Calle Orizaba 20", ""
	save(moved)

	br := mxAddress()
	br.CountryCode, br.Phone, br.PostalCode = "BR", "11 91234-5678", "01310-100"
	save(br)

	got := getAccount(t, h, ana).Addresses
	if len(got) != 2 || got[0].CountryCode != "BR" || got[0].PostalCode != "01310100" ||
		got[1].Street != "Calle Orizaba 20" || got[1].References != "" {
		t.Errorf("got %+v", got)
	}
	if n := len(getAccount(t, h, other).Addresses); n != 0 {
		t.Errorf("other user sees %d addresses", n)
	}
}

func TestSaveAddressRejects(t *testing.T) {
	h, ana, _ := setupAccount(t)

	bad := mxAddress()
	bad.PostalCode = "123"
	for name, address := range map[string]*pb.Address{"missing": nil, "postal code": bad} {
		_, err := h.SaveAddress(ana, &pb.SaveAddressRequest{Address: address})
		if got := status.Code(err); got != codes.InvalidArgument {
			t.Errorf("%s: got %v", name, got)
		}
	}
	if n := len(getAccount(t, h, ana).Addresses); n != 0 {
		t.Errorf("rejected saves stored %d addresses", n)
	}
}

func TestAccountNeedsActiveUser(t *testing.T) {
	h, ana, _ := setupAccount(t)
	userID, _ := middleware.GetUserIDFromContext(ana)
	if err := h.queries.DeactivateUser(context.Background(), userID); err != nil {
		t.Fatal(err)
	}

	for name, tc := range map[string]struct {
		ctx  context.Context
		want codes.Code
	}{
		"no session": {context.Background(), codes.Unauthenticated},
		"inactive":   {ana, codes.Unauthenticated},
		"deleted":    {context.WithValue(context.Background(), middleware.ContextUserID, int32(9999)), codes.Unauthenticated},
	} {
		_, getErr := h.GetAccount(tc.ctx, &pb.GetAccountRequest{})
		_, saveErr := h.SaveAddress(tc.ctx, &pb.SaveAddressRequest{Address: mxAddress()})
		got := []codes.Code{status.Code(getErr), setAlias(h, tc.ctx, "jade_verde"), status.Code(saveErr)}
		for _, code := range got {
			if code != tc.want {
				t.Errorf("%s: got %v, want all %v", name, got, tc.want)
				break
			}
		}
	}
}
