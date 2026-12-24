package middleware

import (
	"context"
	"errors"
	"strings"
	"testing"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/can-you-buy-me/internal/apperr"
	pb "github.com/can-you-buy-me/pkg/gen/errors/v1"
)

func TestErrorInterceptor(t *testing.T) {
	for name, tc := range map[string]struct {
		handler func() (any, error)
		code    codes.Code
		reason  pb.ErrorReason
	}{
		"known":   {func() (any, error) { return nil, apperr.ErrAccountRemoved }, codes.Unauthenticated, apperr.AccountRemoved},
		"unknown": {func() (any, error) { return nil, errors.New("secret") }, codes.Internal, apperr.Internal},
		"panic":   {func() (any, error) { panic("secret") }, codes.Internal, apperr.Internal},
		"timeout": {func() (any, error) { return nil, context.DeadlineExceeded }, codes.DeadlineExceeded, 0},
	} {
		_, err := ErrorInterceptor()(context.Background(), nil, &grpc.UnaryServerInfo{FullMethod: "/test"},
			func(context.Context, any) (any, error) { return tc.handler() })
		st := status.Convert(err)
		if st.Code() != tc.code || strings.Contains(st.Proto().String(), "secret") {
			t.Errorf("%s: got %v", name, err)
		}
		detail, ok := st.Details()[0].(*pb.ErrorDetail)
		if !ok || detail.Reason != tc.reason || detail.RequestId == "" {
			t.Errorf("%s: detail %v", name, st.Details())
		}
	}

	res, err := ErrorInterceptor()(context.Background(), nil, &grpc.UnaryServerInfo{},
		func(context.Context, any) (any, error) { return "ok", nil })
	if res != "ok" || err != nil {
		t.Errorf("success: %v, %v", res, err)
	}
}
