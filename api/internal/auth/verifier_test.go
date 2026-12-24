package auth

import (
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/golang-jwt/jwt/v5"
)

const testServicesID = "mx.canyoubuyme.web"

func newKey(t *testing.T) *rsa.PrivateKey {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	return key
}

func TestAppleVerifier(t *testing.T) {
	key, otherKey := newKey(t), newKey(t)
	verifier := newAppleVerifier(testServicesID, &oidc.StaticKeySet{
		PublicKeys: []crypto.PublicKey{key.Public()},
	})

	tests := []struct {
		name         string
		change       jwt.MapClaims
		key          *rsa.PrivateKey
		wantErr      bool
		wantVerified bool
	}{
		{name: "valid", key: key, wantVerified: true},
		{name: "email_verified as string", change: jwt.MapClaims{"email_verified": "true"}, key: key, wantVerified: true},
		{name: "email not verified", change: jwt.MapClaims{"email_verified": "false"}, key: key},
		{name: "other audience", change: jwt.MapClaims{"aud": "com.other.app"}, key: key, wantErr: true},
		{name: "other issuer", change: jwt.MapClaims{"iss": "https://accounts.google.com"}, key: key, wantErr: true},
		{name: "expired", change: jwt.MapClaims{"exp": time.Now().Add(-time.Hour).Unix()}, key: key, wantErr: true},
		{name: "other signature", key: otherKey, wantErr: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			claims := jwt.MapClaims{
				"iss":            appleIssuer,
				"aud":            testServicesID,
				"sub":            "001234.abc",
				"iat":            time.Now().Unix(),
				"exp":            time.Now().Add(time.Hour).Unix(),
				"email":          "x@privaterelay.appleid.com",
				"email_verified": true,
			}
			for name, value := range tt.change {
				claims[name] = value
			}
			raw, err := jwt.NewWithClaims(jwt.SigningMethodRS256, claims).SignedString(tt.key)
			if err != nil {
				t.Fatal(err)
			}

			got, err := verifier.Verify(context.Background(), raw)
			if tt.wantErr {
				if err == nil {
					t.Fatal("token accepted, want error")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			want := Identity{
				Provider:      "apple",
				Sub:           "001234.abc",
				Email:         "x@privaterelay.appleid.com",
				EmailVerified: tt.wantVerified,
			}
			if *got != want {
				t.Errorf("got %+v, want %+v", *got, want)
			}
		})
	}
}

// Si no se pueden leer las llaves, el problema no es el token.
func TestAppleKeysUnavailable(t *testing.T) {
	down := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusBadGateway)
	}))
	failing := down.URL
	defer down.Close()
	gone := httptest.NewServer(nil)
	gone.Close()

	token := jwt.NewWithClaims(jwt.SigningMethodRS256, jwt.MapClaims{
		"iss": appleIssuer, "aud": testServicesID, "sub": "1", "exp": time.Now().Add(time.Hour).Unix(),
	})
	raw, err := token.SignedString(newKey(t))
	if err != nil {
		t.Fatal(err)
	}
	for _, url := range []string{failing, gone.URL} {
		verifier := newAppleVerifier(testServicesID, oidc.NewRemoteKeySet(context.Background(), url))
		if _, err := verifier.Verify(context.Background(), raw); !errors.Is(err, ErrProviderUnavailable) {
			t.Errorf("got %v", err)
		}
	}
}
