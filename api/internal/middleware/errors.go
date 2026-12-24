package middleware

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log/slog"
	"runtime/debug"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"

	"github.com/can-you-buy-me/internal/apperr"
)

type callKey struct{}

// call junta lo que se sabe de una petición para el log. AuthInterceptor llena
// userID; el interceptor de errores va por fuera y no ve su contexto.
type call struct {
	userID int32
}

// ErrorInterceptor convierte lo que devuelva un RPC en un status con ErrorDetail,
// registra las fallas nuestras y recupera panics: grpc-go no lo hace, y uno solo
// apagaría el servidor. Debe ser el interceptor de más afuera.
func ErrorInterceptor() grpc.UnaryServerInterceptor {
	return func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (res any, err error) {
		c := &call{}
		defer func() {
			if p := recover(); p != nil {
				err = fmt.Errorf("panic: %v\n%s", p, debug.Stack())
			}
			if err != nil {
				requestID := NewRequestID()
				appErr := apperr.From(err)
				LogError(ctx, appErr, "method", info.FullMethod, "request_id", requestID, "user_id", c.userID)
				res, err = nil, appErr.Status(requestID).Err()
			}
		}()
		return handler(context.WithValue(ctx, callKey{}, c), req)
	}
}

// NewRequestID identifica una respuesta de error en el log.
func NewRequestID() string {
	id := make([]byte, 8)
	_, _ = rand.Read(id) // nunca falla desde Go 1.24
	return hex.EncodeToString(id)
}

// LogError registra un error una sola vez. Solo lo que falló de nuestro lado es
// Error; lo que hizo mal el cliente es Info. No agregar datos personales a los
// errores: el detalle de uno de Postgres puede traer la fila completa, y por eso
// PgError.Error() no lo incluye.
func LogError(ctx context.Context, err *apperr.Error, attrs ...any) {
	level := slog.LevelInfo
	switch err.Code {
	case codes.Internal, codes.Unavailable:
		level = slog.LevelError
	case codes.DeadlineExceeded:
		level = slog.LevelWarn
	case codes.Canceled:
		level = slog.LevelDebug
	}
	attrs = append([]any{"code", err.Code.String(), "reason", err.ReasonName(), "error", err}, attrs...)
	slog.Log(ctx, level, "request failed", attrs...)
}
