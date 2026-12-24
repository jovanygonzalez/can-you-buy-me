package apperr

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	pb "github.com/can-you-buy-me/pkg/gen/errors/v1"
)

func TestEveryReasonHasACode(t *testing.T) {
	for number, name := range pb.ErrorReason_name {
		reason := pb.ErrorReason(number)
		if _, ok := codeOf[reason]; !ok && reason != pb.ErrorReason_ERROR_REASON_UNSPECIFIED {
			t.Errorf("%s has no gRPC code", name)
		}
	}
}

func TestFrom(t *testing.T) {
	notFound := New(AuctionNotFound, "auction not found")
	for name, tc := range map[string]struct {
		err    error
		code   codes.Code
		reason pb.ErrorReason
		http   int
	}{
		"known":           {notFound, codes.NotFound, AuctionNotFound, http.StatusNotFound},
		"known, wrapped":  {fmt.Errorf("bid: %w", notFound), codes.NotFound, AuctionNotFound, http.StatusNotFound},
		"canceled":        {fmt.Errorf("query: %w", context.Canceled), codes.Canceled, 0, http.StatusServiceUnavailable},
		"deadline":        {context.DeadlineExceeded, codes.DeadlineExceeded, 0, http.StatusServiceUnavailable},
		"database down":   {fmt.Errorf("q: %w", &pgconn.PgError{Code: "57P01"}), codes.Unavailable, DatabaseUnavailable, http.StatusServiceUnavailable},
		"connection lost": {io.ErrUnexpectedEOF, codes.Unavailable, DatabaseUnavailable, http.StatusServiceUnavailable},
		"bad query":       {&pgconn.PgError{Code: "42601"}, codes.Internal, Internal, http.StatusInternalServerError},
		"unknown":         {errors.New("secret"), codes.Internal, Internal, http.StatusInternalServerError},
	} {
		got := From(tc.err)
		if got.Code != tc.code || got.Reason != tc.reason || got.HTTPStatus() != tc.http {
			t.Errorf("%s: got %v, %v, %d", name, got.Code, got.Reason, got.HTTPStatus())
		}
		if !errors.Is(got, tc.err) {
			t.Errorf("%s: the cause was lost", name)
		}
	}
}

func TestStatusHidesTheCause(t *testing.T) {
	err := Wrap(PaymentsUnavailable, "payments unavailable", errors.New("sk_live_123"))
	if !strings.Contains(err.Error(), "sk_live_123") {
		t.Error("the log should have the cause")
	}
	if got := err.Status("r1").Proto().String(); strings.Contains(got, "sk_live") {
		t.Errorf("the client sees the cause: %s", got)
	}
	if status.Code(fmt.Errorf("wrapped: %w", err)) != codes.Unavailable {
		t.Error("status.Code should see the code")
	}
}

func TestWithFieldDoesNotChangeTheOriginal(t *testing.T) {
	base := InvalidField("a", Required, "a is required")
	one, two := base.WithField("b", Invalid), base.WithField("c", Invalid)
	if len(base.Fields) != 1 || one.Fields[1].Field != "b" || two.Fields[1].Field != "c" {
		t.Errorf("shared fields: %v, %v, %v", base.Fields, one.Fields, two.Fields)
	}
}
