// Package auth verifica id_tokens de proveedores OIDC (Google, Apple, ...) y
// los normaliza a una Identity común que el handler usa para resolver/crear el
// usuario. El backend NUNCA confía en datos del cliente salvo el id_token, que
// se valida criptográficamente contra el proveedor.
package auth

import (
	"context"
	"errors"
	"fmt"
	"net"
	"strings"

	"github.com/coreos/go-oidc/v3/oidc"
	"google.golang.org/api/idtoken"
)

// Identity es el resultado normalizado de verificar un id_token.
type Identity struct {
	Provider      string
	Sub           string // identificador estable del usuario dentro del proveedor
	Email         string
	EmailVerified bool
	Name          string
	Picture       string
}

// ProviderVerifier verifica un id_token y extrae la identidad. Cada proveedor
// implementa esta interfaz.
type ProviderVerifier interface {
	Verify(ctx context.Context, idToken string) (*Identity, error)
}

// googleVerifier valida ID tokens de Google contra los JWKS públicos de Google
// y comprueba que la audience sea nuestro clientID (GOOGLE_CLIENT_ID).
type googleVerifier struct {
	clientID string
}

// NewGoogleVerifier crea el verificador de Google. clientID es el OAuth Client
// ID de Google Cloud, usado como audience esperada del token.
func NewGoogleVerifier(clientID string) ProviderVerifier {
	return &googleVerifier{clientID: clientID}
}

func (g *googleVerifier) Verify(ctx context.Context, idToken string) (*Identity, error) {
	payload, err := idtoken.Validate(ctx, idToken, g.clientID)
	if err != nil {
		return nil, verifyError("google", err)
	}

	id := &Identity{
		Provider:      "google",
		Sub:           payload.Subject,
		Email:         claimString(payload.Claims, "email"),
		EmailVerified: claimBool(payload.Claims, "email_verified"),
		Name:          claimString(payload.Claims, "name"),
		Picture:       claimString(payload.Claims, "picture"),
	}
	return id, nil
}

const (
	appleIssuer  = "https://appleid.apple.com"
	appleKeysURL = "https://appleid.apple.com/auth/keys"
)

// appleVerifier valida ID tokens de Apple: firma, emisor, audience y
// vencimiento.
type appleVerifier struct {
	verifier *oidc.IDTokenVerifier
}

// NewAppleVerifier crea el verificador de Apple. clientID es el Services ID
// (web), no el App ID. Las llaves públicas se descargan en el primer login y
// se guardan en memoria.
func NewAppleVerifier(clientID string) ProviderVerifier {
	return newAppleVerifier(clientID, oidc.NewRemoteKeySet(context.Background(), appleKeysURL))
}

func newAppleVerifier(clientID string, keys oidc.KeySet) ProviderVerifier {
	return &appleVerifier{
		verifier: oidc.NewVerifier(appleIssuer, keys, &oidc.Config{ClientID: clientID}),
	}
}

// Verify no devuelve nombre ni foto: Apple no los incluye en el id_token.
func (a *appleVerifier) Verify(ctx context.Context, idToken string) (*Identity, error) {
	token, err := a.verifier.Verify(ctx, idToken)
	if err != nil {
		return nil, verifyError("apple", err)
	}
	var claims map[string]interface{}
	if err := token.Claims(&claims); err != nil {
		return nil, fmt.Errorf("invalid apple id_token claims: %w", err)
	}
	return &Identity{
		Provider:      "apple",
		Sub:           token.Subject,
		Email:         claimString(claims, "email"),
		EmailVerified: claimBool(claims, "email_verified"),
	}, nil
}

// ErrProviderUnavailable: no se pudieron leer las llaves públicas del proveedor,
// así que no se sabe si el token es válido.
var ErrProviderUnavailable = errors.New("login provider unavailable")

func verifyError(provider string, err error) error {
	var netErr net.Error
	// Las dos bibliotecas solo dan texto cuando el proveedor responde con error.
	if errors.As(err, &netErr) ||
		errors.Is(err, context.DeadlineExceeded) ||
		strings.Contains(err.Error(), "unable to retrieve cert") ||
		strings.Contains(err.Error(), "fetching keys") {
		return fmt.Errorf("%w: %s: %w", ErrProviderUnavailable, provider, err)
	}
	return fmt.Errorf("invalid %s id_token: %w", provider, err)
}

// claimString extrae un claim string de forma segura.
func claimString(claims map[string]interface{}, key string) string {
	if v, ok := claims[key].(string); ok {
		return v
	}
	return ""
}

// claimBool extrae un claim booleano. Google lo emite como bool, pero algunos
// proveedores/flujos lo serializan como la cadena "true": se aceptan ambos.
func claimBool(claims map[string]interface{}, key string) bool {
	switch v := claims[key].(type) {
	case bool:
		return v
	case string:
		return v == "true"
	default:
		return false
	}
}
