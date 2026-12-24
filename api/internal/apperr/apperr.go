// Package apperr define los errores que puede ver el cliente. Cada motivo tiene
// un solo código gRPC y un solo código HTTP. El estándar completo está en
// docs/ERROR_HANDLING.md.
package apperr

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5/pgconn"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	pb "github.com/can-you-buy-me/pkg/gen/errors/v1"
)

// Motivos con nombres cortos para los paquetes que los usan.
const (
	SessionInvalid       = pb.ErrorReason_ERROR_REASON_SESSION_INVALID
	AccountRemoved       = pb.ErrorReason_ERROR_REASON_ACCOUNT_REMOVED
	LoginRejected        = pb.ErrorReason_ERROR_REASON_LOGIN_REJECTED
	EmailNotVerified     = pb.ErrorReason_ERROR_REASON_EMAIL_NOT_VERIFIED
	AccountDisabled      = pb.ErrorReason_ERROR_REASON_ACCOUNT_DISABLED
	InvalidFields        = pb.ErrorReason_ERROR_REASON_INVALID_FIELDS
	AuctionNotFound      = pb.ErrorReason_ERROR_REASON_AUCTION_NOT_FOUND
	BidderNotFound       = pb.ErrorReason_ERROR_REASON_BIDDER_NOT_FOUND
	PurchaseNotFound     = pb.ErrorReason_ERROR_REASON_PURCHASE_NOT_FOUND
	AliasTaken           = pb.ErrorReason_ERROR_REASON_ALIAS_TAKEN
	PurchaseShipped      = pb.ErrorReason_ERROR_REASON_PURCHASE_SHIPPED
	AuctionNotActive     = pb.ErrorReason_ERROR_REASON_AUCTION_NOT_ACTIVE
	AuctionAlreadyOpened = pb.ErrorReason_ERROR_REASON_AUCTION_ALREADY_OPENED
	ProviderDisabled     = pb.ErrorReason_ERROR_REASON_PROVIDER_DISABLED
	DatabaseUnavailable  = pb.ErrorReason_ERROR_REASON_DATABASE_UNAVAILABLE
	ProviderUnavailable  = pb.ErrorReason_ERROR_REASON_PROVIDER_UNAVAILABLE
	PaymentsUnavailable  = pb.ErrorReason_ERROR_REASON_PAYMENTS_UNAVAILABLE
	Internal             = pb.ErrorReason_ERROR_REASON_INTERNAL
)

const (
	Required = pb.FieldProblem_FIELD_PROBLEM_REQUIRED
	TooLong  = pb.FieldProblem_FIELD_PROBLEM_TOO_LONG
	Invalid  = pb.FieldProblem_FIELD_PROBLEM_INVALID
)

var codeOf = map[pb.ErrorReason]codes.Code{
	SessionInvalid:       codes.Unauthenticated,
	AccountRemoved:       codes.Unauthenticated,
	LoginRejected:        codes.Unauthenticated,
	EmailNotVerified:     codes.PermissionDenied,
	AccountDisabled:      codes.PermissionDenied,
	InvalidFields:        codes.InvalidArgument,
	AuctionNotFound:      codes.NotFound,
	BidderNotFound:       codes.NotFound,
	PurchaseNotFound:     codes.NotFound,
	AliasTaken:           codes.AlreadyExists,
	PurchaseShipped:      codes.FailedPrecondition,
	AuctionNotActive:     codes.FailedPrecondition,
	AuctionAlreadyOpened: codes.FailedPrecondition,
	ProviderDisabled:     codes.Unimplemented,
	DatabaseUnavailable:  codes.Unavailable,
	ProviderUnavailable:  codes.Unavailable,
	PaymentsUnavailable:  codes.Unavailable,
	Internal:             codes.Internal,
}

// Errores que devuelven varios paquetes.
var (
	ErrSessionInvalid = New(SessionInvalid, "missing or invalid session")
	ErrAccountRemoved = New(AccountRemoved, "account does not exist or is inactive")
)

// Error es un error que el cliente puede ver. La causa solo va al log.
type Error struct {
	Code   codes.Code
	Reason pb.ErrorReason
	// Message es para desarrolladores: la web no lo muestra ni lo compara.
	Message string
	Fields  []*pb.FieldError

	cause error
}

// New crea un error sin causa.
func New(reason pb.ErrorReason, message string) *Error { return Wrap(reason, message, nil) }

// Wrap crea un error que conserva la causa para el log.
func Wrap(reason pb.ErrorReason, message string, cause error) *Error {
	code, ok := codeOf[reason]
	if !ok {
		code = codes.Internal
	}
	return &Error{Code: code, Reason: reason, Message: message, cause: cause}
}

// InvalidField es INVALID_FIELDS con un solo campo.
func InvalidField(field string, problem pb.FieldProblem, message string) *Error {
	return New(InvalidFields, message).WithField(field, problem)
}

// WithField devuelve una copia que además señala un campo.
func (e *Error) WithField(field string, problem pb.FieldProblem) *Error {
	out := *e
	out.Fields = append(out.Fields[:len(out.Fields):len(out.Fields)], &pb.FieldError{Field: field, Problem: problem})
	return &out
}

// Error incluye la causa: es para el log, nunca para el cliente.
func (e *Error) Error() string {
	if e.cause == nil {
		return e.Message
	}
	return e.Message + ": " + e.cause.Error()
}

func (e *Error) Unwrap() error { return e.cause }

// GRPCStatus hace que status.Code y grpc-go reconozcan el error.
func (e *Error) GRPCStatus() *status.Status { return e.Status("") }

// Status arma lo que recibe el cliente: sin la causa.
func (e *Error) Status(requestID string) *status.Status {
	st := status.New(e.Code, e.Message)
	detailed, err := st.WithDetails(&pb.ErrorDetail{Reason: e.Reason, Fields: e.Fields, RequestId: requestID})
	if err != nil {
		return st
	}
	return detailed
}

// HTTPStatus es el código equivalente para las rutas HTTP.
func (e *Error) HTTPStatus() int {
	switch e.Code {
	case codes.InvalidArgument:
		return http.StatusBadRequest
	case codes.Unauthenticated:
		return http.StatusUnauthorized
	case codes.PermissionDenied:
		return http.StatusForbidden
	case codes.NotFound:
		return http.StatusNotFound
	case codes.AlreadyExists, codes.FailedPrecondition:
		return http.StatusConflict
	case codes.Unavailable, codes.DeadlineExceeded, codes.Canceled:
		return http.StatusServiceUnavailable
	default:
		return http.StatusInternalServerError
	}
}

// ReasonName es el motivo como va en JSON: "AUCTION_NOT_FOUND".
func (e *Error) ReasonName() string {
	return strings.TrimPrefix(e.Reason.String(), "ERROR_REASON_")
}

// From clasifica cualquier error. Lo que nadie clasificó es INTERNAL, sin
// revelar la causa.
func From(err error) *Error {
	var known *Error
	switch {
	case errors.As(err, &known):
		if error(known) == err {
			return known
		}
		// Conserva el contexto que agregó fmt.Errorf.
		out := *known
		out.cause = err
		return &out
	case errors.Is(err, context.Canceled):
		return &Error{Code: codes.Canceled, Message: "request canceled", cause: err}
	case errors.Is(err, context.DeadlineExceeded):
		return &Error{Code: codes.DeadlineExceeded, Message: "deadline exceeded", cause: err}
	case databaseDown(err):
		return Wrap(DatabaseUnavailable, "database unavailable", err)
	default:
		return Wrap(Internal, "internal error", err)
	}
}

// databaseDown distingue "no hay base" de una consulta que falló. Quien llame a
// otro servicio por red debe clasificar sus errores antes (PROVIDER_UNAVAILABLE).
func databaseDown(err error) bool {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return strings.HasPrefix(pgErr.Code, "08") || // conexión
			strings.HasPrefix(pgErr.Code, "57P0") || // apagándose o arrancando
			pgErr.Code == "53300" // demasiadas conexiones
	}
	var connectErr *pgconn.ConnectError
	var netErr *net.OpError
	return errors.As(err, &connectErr) || errors.As(err, &netErr) || errors.Is(err, io.ErrUnexpectedEOF)
}
