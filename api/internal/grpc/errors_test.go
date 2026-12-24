package grpc

import (
	"context"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	statuspb "google.golang.org/genproto/googleapis/rpc/status"
	"google.golang.org/grpc"
	"google.golang.org/protobuf/proto"

	"github.com/can-you-buy-me/internal/apperr"
	"github.com/can-you-buy-me/internal/middleware"
	errorspb "github.com/can-you-buy-me/pkg/gen/errors/v1"
	pb "github.com/can-you-buy-me/pkg/gen/health/v1"
)

type failing struct {
	pb.UnimplementedHealthServiceServer
}

func (failing) Ping(context.Context, *pb.PingRequest) (*pb.PingResponse, error) {
	return nil, apperr.ErrAccountRemoved
}

// El navegador solo puede leer el motivo si el detalle llega en una cabecera
// que CORS le deja ver.
func TestErrorDetailReachesTheBrowser(t *testing.T) {
	server := grpc.NewServer(grpc.UnaryInterceptor(middleware.ErrorInterceptor()))
	pb.RegisterHealthServiceServer(server, failing{})
	web := httptest.NewServer(NewGRPCWebHandler(server))
	defer web.Close()

	req, err := http.NewRequest("POST", web.URL+"/health.v1.HealthService/Ping", strings.NewReader("\x00\x00\x00\x00\x00"))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/grpc-web+proto")
	req.Header.Set("X-Grpc-Web", "1")
	req.Header.Set("Origin", "http://localhost:4321")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()

	const header = "Grpc-Status-Details-Bin"
	if exposed := strings.ToLower(res.Header.Get("Access-Control-Expose-Headers")); !strings.Contains(exposed, strings.ToLower(header)) {
		t.Errorf("CORS hides the detail: %q", exposed)
	}
	raw, err := base64.RawStdEncoding.DecodeString(strings.TrimRight(res.Header.Get(header), "="))
	if err != nil {
		t.Fatal(err)
	}
	var st statuspb.Status
	if err := proto.Unmarshal(raw, &st); err != nil || len(st.Details) != 1 {
		t.Fatalf("status %v, %v", &st, err)
	}
	var detail errorspb.ErrorDetail
	if err := st.Details[0].UnmarshalTo(&detail); err != nil || detail.Reason != apperr.AccountRemoved {
		t.Errorf("detail %v, %v", &detail, err)
	}
}
