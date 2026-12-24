package middleware

import (
	"context"
	"strings"

	"github.com/can-you-buy-me/internal/apperr"
	"github.com/can-you-buy-me/internal/security"
	"google.golang.org/grpc"
	"google.golang.org/grpc/metadata"
)

const (
	// ContextUserID es la llave para almacenar el user_id en el context
	ContextUserID = "user_id"
	// ContextEmail es la llave para almacenar el email en el context
	ContextEmail = "email"
)

// AuthInterceptor valida JWT tokens en Unary RPCs
func AuthInterceptor(jwtManager *security.JWTManager) grpc.UnaryServerInterceptor {
	// Públicos que además reconocen a quien tiene sesión. Un token vencido no
	// impide usarlos: responden como a un visitante.
	optionalAuthMethods := map[string]bool{
		// Un perfil privado solo se muestra completo a su dueño.
		"/profile.v1.ProfileService/GetProfile": true,
	}

	return func(ctx context.Context, req interface{}, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (interface{}, error) {
		// Métodos públicos que no requieren autenticación
		publicMethods := map[string]bool{
			"/auth.v1.AuthService/LoginWithProvider": true,
			// Mirar una subasta no requiere sesión; pujar sí.
			"/auction.v1.AuctionService/GetAuction":   true,
			"/auction.v1.AuctionService/ListAuctions": true,
			"/auction.v1.AuctionService/ListBids":     true,
			// Compararte con alguien (GetHeadToHead) sí requiere sesión.
			"/profile.v1.ProfileService/ListCollections": true,
			"/health.v1.HealthService/Ping":              true,
			"/health.v1.HealthService/Check":             true,
		}

		// Si es un método público, saltarse validación
		if publicMethods[info.FullMethod] {
			return handler(ctx, req)
		}

		claims, err := claimsFrom(ctx, jwtManager)
		if err != nil {
			if optionalAuthMethods[info.FullMethod] {
				return handler(ctx, req)
			}
			return nil, err
		}

		// Agregar información del usuario al contexto
		ctx = context.WithValue(ctx, ContextUserID, claims.UserID)
		ctx = context.WithValue(ctx, ContextEmail, claims.Email)
		if c, ok := ctx.Value(callKey{}).(*call); ok {
			c.userID = claims.UserID
		}

		return handler(ctx, req)
	}
}

// claimsFrom valida el token que viene en el metadata.
func claimsFrom(ctx context.Context, jwtManager *security.JWTManager) (*security.Claims, error) {
	// Sin metadata, md es nil y Get no devuelve nada.
	md, _ := metadata.FromIncomingContext(ctx)
	tokens := md.Get("authorization")
	if len(tokens) == 0 {
		return nil, apperr.ErrSessionInvalid
	}

	// El token viene como "Bearer <token>" — tolerar mayúsculas/minúsculas
	// y espacios alrededor ("bearer ", "BEARER ", etc.)
	tokenString := strings.TrimSpace(tokens[0])
	const bearerPrefix = "Bearer "
	if len(tokenString) >= len(bearerPrefix) && strings.EqualFold(tokenString[:len(bearerPrefix)], bearerPrefix) {
		tokenString = strings.TrimSpace(tokenString[len(bearerPrefix):])
	}

	claims, err := jwtManager.ValidateToken(tokenString)
	if err != nil {
		return nil, apperr.Wrap(apperr.SessionInvalid, "invalid session", err)
	}
	return claims, nil
}

// GetUserIDFromContext extrae el user_id del contexto
func GetUserIDFromContext(ctx context.Context) (int32, bool) {
	userID, ok := ctx.Value(ContextUserID).(int32)
	return userID, ok
}

// GetEmailFromContext extrae el email del contexto
func GetEmailFromContext(ctx context.Context) (string, bool) {
	email, ok := ctx.Value(ContextEmail).(string)
	return email, ok
}
