// Package messaging avisa a los navegadores por NATS Core.
//
// NATS solo transmite: no guarda ni decide nada. Un aviso perdido se recupera
// con la repetición periódica del estado (ver internal/auction/closer.go).
package messaging

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/nats-io/nats.go"

	"github.com/can-you-buy-me/internal/auction"
)

// StateEvent es el mensaje de auction.<id>.state. Lleva el estado completo, así
// que basta con el más reciente (mayor version).
type StateEvent struct {
	AuctionID          int32   `json:"auction_id"`
	Status             string  `json:"status"`
	HighestBid         float64 `json:"highest_bid"`          // 0 = sin pujas
	HighestBidderID    int32   `json:"highest_bidder_id"`    // al cerrar, quien ganó
	HighestBidderAlias string  `json:"highest_bidder_alias"` // vacío = puja con su número
	MinNextBid         float64 `json:"min_next_bid"`
	Currency           string  `json:"currency"`
	ClosesAt           int64   `json:"closes_at"`  // unix millis
	ServerNow          int64   `json:"server_now"` // unix millis
	Version            int64   `json:"version"`
}

// Client publica el estado de las subastas.
type Client struct {
	nc *nats.Conn
}

// New prepara la conexión. Si NATS no está disponible sigue intentando en
// segundo plano: sin avisos en vivo las pujas todavía funcionan.
func New(natsURL string) (*Client, error) {
	nc, err := nats.Connect(natsURL,
		nats.Name("auction-api"),
		nats.RetryOnFailedConnect(true),
		nats.MaxReconnects(-1),
		nats.ReconnectWait(2*time.Second),
		// Sin conexión se descartan los avisos: al volver ya serían viejos.
		nats.ReconnectBufSize(-1),
		// Una contraseña equivocada tampoco debe apagar los avisos para siempre.
		nats.IgnoreAuthErrorAbort(),
		nats.ErrorHandler(func(_ *nats.Conn, _ *nats.Subscription, err error) {
			slog.Error("NATS error", "error", err)
		}),
		nats.ConnectHandler(func(*nats.Conn) { slog.Info("NATS connected") }),
		nats.ReconnectHandler(func(*nats.Conn) { slog.Info("NATS reconnected") }),
		nats.DisconnectErrHandler(func(_ *nats.Conn, err error) {
			slog.Warn("NATS disconnected, live updates paused", "error", err)
		}),
	)
	if err != nil {
		return nil, fmt.Errorf("connect to NATS: %w", err)
	}
	if !nc.IsConnected() {
		slog.Warn("NATS not available, retrying in background (check NATS_URL user and password)", "error", nc.LastError())
	}
	return &Client{nc: nc}, nil
}

// StateSubject es el tema al que se suscribe el navegador.
func StateSubject(auctionID int32) string {
	return fmt.Sprintf("auction.%d.state", auctionID)
}

// PublishState implementa auction.Notifier.
func (c *Client) PublishState(st auction.State) {
	data, err := json.Marshal(StateEvent{
		AuctionID:          st.AuctionID,
		Status:             st.Status,
		HighestBid:         st.HighestBid.Float(),
		HighestBidderID:    st.HighestBidder,
		HighestBidderAlias: st.HighestBidderAlias,
		MinNextBid:         st.MinNextBid().Float(),
		Currency:           st.Currency,
		ClosesAt:           st.ClosesAt.UnixMilli(),
		ServerNow:          st.Now.UnixMilli(),
		Version:            st.Version,
	})
	if err == nil {
		err = c.nc.Publish(StateSubject(st.AuctionID), data)
	}
	// La desconexión ya se registró una vez; no repetirla en cada puja.
	if err != nil && !errors.Is(err, nats.ErrReconnectBufExceeded) {
		slog.Warn("live update not sent", "error", err, "auction_id", st.AuctionID)
	}
}

// Close cierra la conexión a NATS.
func (c *Client) Close() { c.nc.Close() }
