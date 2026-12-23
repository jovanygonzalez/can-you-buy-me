package handlers

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	db "github.com/can-you-buy-me/db/sqlc"
	"github.com/can-you-buy-me/internal/auth"
	"github.com/can-you-buy-me/internal/security"
	pb "github.com/can-you-buy-me/pkg/gen/auth/v1"
)

// fakeVerifier usa el id_token como llave de identidades ya verificadas.
type fakeVerifier map[string]auth.Identity

func (f fakeVerifier) Verify(_ context.Context, idToken string) (*auth.Identity, error) {
	identity, ok := f[idToken]
	if !ok {
		return nil, errors.New("unknown token")
	}
	return &identity, nil
}

func setupAuth(t *testing.T) (*AuthHandler, *pgxpool.Pool) {
	t.Helper()
	url := os.Getenv("TEST_DB_URL")
	if url == "" {
		t.Skip("TEST_DB_URL not set; run make test-integration")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if name := pool.Config().ConnConfig.Database; !strings.HasSuffix(name, "_test") {
		t.Fatalf("refusing to truncate database %q", name)
	}
	if _, err := pool.Exec(ctx, `TRUNCATE payments, bids, audit_log, auctions, user_identities, users RESTART IDENTITY CASCADE`); err != nil {
		t.Fatal(err)
	}
	jwtManager, err := security.NewJWTManager()
	if err != nil {
		t.Fatal(err)
	}
	handler := NewAuthHandler(pool, db.New(pool), jwtManager, map[string]auth.ProviderVerifier{
		"google": fakeVerifier{
			"ana":        {Provider: "google", Sub: "g-ana", Email: "Ana@Example.com", EmailVerified: true, Name: "Ana"},
			"unverified": {Provider: "google", Sub: "g-x", Email: "x@example.com"},
			"no-email":   {Provider: "google", Sub: "g-y", EmailVerified: true},
		},
		"apple": fakeVerifier{
			"ana":   {Provider: "apple", Sub: "a-ana", Email: "ana@example.com", EmailVerified: true},
			"relay": {Provider: "apple", Sub: "a-relay", Email: "x1@privaterelay.appleid.com", EmailVerified: true},
		},
	})
	return handler, pool
}

func login(t *testing.T, h *AuthHandler, provider, token string) *pb.LoginResponse {
	t.Helper()
	res, err := h.LoginWithProvider(context.Background(), &pb.LoginWithProviderRequest{Provider: provider, IdToken: token})
	if err != nil {
		t.Fatalf("%s/%s: %v", provider, token, err)
	}
	return res
}

func wantCode(t *testing.T, h *AuthHandler, provider, token string, want codes.Code) {
	t.Helper()
	_, err := h.LoginWithProvider(context.Background(), &pb.LoginWithProviderRequest{Provider: provider, IdToken: token})
	if got := status.Code(err); got != want {
		t.Errorf("%s/%s: got %v, want %v", provider, token, got, want)
	}
}

func count(t *testing.T, pool *pgxpool.Pool, table string) int {
	t.Helper()
	var n int
	if err := pool.QueryRow(context.Background(), `SELECT count(*) FROM `+table).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestLoginLinksProvidersByEmail(t *testing.T) {
	h, pool := setupAuth(t)

	first := login(t, h, "google", "ana")
	if !first.IsNewUser || first.Email != "ana@example.com" {
		t.Errorf("first login: %+v", first)
	}
	claims, err := h.jwtManager.ValidateToken(first.JwtToken)
	if err != nil || claims.UserID != first.UserId {
		t.Errorf("jwt: %+v, %v", claims, err)
	}

	for _, provider := range []string{"google", "apple", "apple"} {
		if again := login(t, h, provider, "ana"); again.IsNewUser || again.UserId != first.UserId {
			t.Errorf("%s: %+v, want user %d", provider, again, first.UserId)
		}
	}
	if users, identities := count(t, pool, "users"), count(t, pool, "user_identities"); users != 1 || identities != 2 {
		t.Errorf("got %d users and %d identities, want 1 and 2", users, identities)
	}

	// "Ocultar mi correo": Apple da otra dirección, así que es otra cuenta.
	if relay := login(t, h, "apple", "relay"); !relay.IsNewUser || relay.UserId == first.UserId {
		t.Errorf("relay: %+v", relay)
	}
}

func TestLoginRejects(t *testing.T) {
	h, pool := setupAuth(t)

	wantCode(t, h, "google", "", codes.InvalidArgument)
	wantCode(t, h, "facebook", "ana", codes.Unimplemented)
	wantCode(t, h, "google", "forged", codes.Unauthenticated)
	wantCode(t, h, "google", "unverified", codes.PermissionDenied)
	wantCode(t, h, "google", "no-email", codes.PermissionDenied)
	if n := count(t, pool, "users"); n != 0 {
		t.Errorf("rejected logins created %d users", n)
	}
}

func TestLoginRejectsInactiveUser(t *testing.T) {
	h, pool := setupAuth(t)

	user := login(t, h, "google", "ana")
	if err := h.queries.DeactivateUser(context.Background(), user.UserId); err != nil {
		t.Fatal(err)
	}
	wantCode(t, h, "google", "ana", codes.PermissionDenied)
	wantCode(t, h, "apple", "ana", codes.PermissionDenied)
	if n := count(t, pool, "user_identities"); n != 1 {
		t.Errorf("got %d identities, want 1", n)
	}
}
