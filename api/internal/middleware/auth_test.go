package middleware

import (
	"context"
	"testing"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"

	"github.com/can-you-buy-me/internal/security"
)

func TestProfileAccess(t *testing.T) {
	jwt, err := security.NewJWTManager()
	if err != nil {
		t.Fatal(err)
	}
	token, err := jwt.GenerateToken(7, "ana@example.com")
	if err != nil {
		t.Fatal(err)
	}
	intercept := AuthInterceptor(jwt)
	call := func(method, token string) (int32, codes.Code) {
		ctx := metadata.NewIncomingContext(context.Background(), metadata.Pairs("authorization", "Bearer "+token))
		var userID int32
		_, err := intercept(ctx, nil, &grpc.UnaryServerInfo{FullMethod: "/profile.v1.ProfileService/" + method},
			func(ctx context.Context, _ any) (any, error) {
				userID, _ = GetUserIDFromContext(ctx)
				return nil, nil
			})
		return userID, status.Code(err)
	}

	// Una sesión vencida no debe impedir ver un perfil.
	for _, method := range []string{"GetProfile", "ListCollections"} {
		if _, code := call(method, "expired"); code != codes.OK {
			t.Errorf("%s should be public: %v", method, code)
		}
	}
	// Con sesión, GetProfile sabe si quien pregunta es el dueño.
	if id, _ := call("GetProfile", token); id != 7 {
		t.Errorf("GetProfile with a session: user %d; want 7", id)
	}
	if id, _ := call("GetProfile", "expired"); id != 0 {
		t.Errorf("GetProfile with an expired session: user %d", id)
	}
	if _, err := intercept(context.Background(), nil, &grpc.UnaryServerInfo{FullMethod: "/profile.v1.ProfileService/GetProfile"},
		func(context.Context, any) (any, error) { return nil, nil }); err != nil {
		t.Errorf("GetProfile without a token: %v", err)
	}
	if _, code := call("GetHeadToHead", "expired"); code != codes.Unauthenticated {
		t.Errorf("GetHeadToHead without a valid session: %v", code)
	}
	if id, code := call("GetHeadToHead", token); code != codes.OK || id != 7 {
		t.Errorf("GetHeadToHead with a session: user %d, %v", id, code)
	}
}
