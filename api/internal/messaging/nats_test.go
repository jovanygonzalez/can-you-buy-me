package messaging

import (
	"encoding/json"
	"os"
	"testing"
	"time"

	"github.com/nats-io/nats.go"

	"github.com/can-you-buy-me/internal/auction"
)

// Sin NATS el servidor arranca y publicar no bloquea ni falla.
func TestWorksWithoutNATS(t *testing.T) {
	c, err := New("nats://backend:dev@127.0.0.1:1")
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	start := time.Now()
	for range 1000 {
		c.PublishState(auction.State{AuctionID: 1})
	}
	if took := time.Since(start); took > time.Second {
		t.Errorf("publishing without NATS took %v", took)
	}
}

// Requiere el NATS de docker-compose: TEST_NATS_URL y TEST_NATS_WS_URL.
func TestViewersOnlyListen(t *testing.T) {
	url, wsURL := os.Getenv("TEST_NATS_URL"), os.Getenv("TEST_NATS_WS_URL")
	if url == "" || wsURL == "" {
		t.Skip("TEST_NATS_URL / TEST_NATS_WS_URL not set")
	}
	// Un navegador: WebSocket sin credenciales.
	denied := make(chan error, 4)
	viewer, err := nats.Connect(wsURL, nats.ErrorHandler(func(_ *nats.Conn, _ *nats.Subscription, err error) { denied <- err }))
	if err != nil {
		t.Fatal(err)
	}
	defer viewer.Close()
	sub, err := viewer.SubscribeSync("auction.42.state")
	if err != nil {
		t.Fatal(err)
	}
	if err := viewer.Publish("auction.42.state", []byte(`{"highest_bid":1}`)); err != nil {
		t.Fatal(err)
	}
	if err := viewer.Flush(); err != nil {
		t.Fatal(err)
	}
	select {
	case err := <-denied:
		t.Logf("viewer publish denied: %v", err)
	case <-time.After(2 * time.Second):
		t.Error("viewer was allowed to publish")
	}

	backend, err := New(url)
	if err != nil {
		t.Fatal(err)
	}
	defer backend.Close()
	backend.PublishState(auction.State{AuctionID: 42, HighestBid: 430000, Version: 3})
	msg, err := sub.NextMsg(2 * time.Second)
	if err != nil {
		t.Fatal(err)
	}
	var ev StateEvent
	if err := json.Unmarshal(msg.Data, &ev); err != nil || ev.HighestBid != 4300 || ev.Version != 3 {
		t.Errorf("received %s (%v)", msg.Data, err)
	}
	if _, err := nats.Connect(url[:len("nats://")] + "localhost:4222"); err == nil {
		t.Error("TCP without credentials was accepted")
	}
}
