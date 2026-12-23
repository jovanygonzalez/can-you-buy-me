package handlers

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/can-you-buy-me/internal/auction"
)

// AdminHandler expone las operaciones manuales de la subasta por HTTP.
type AdminHandler struct {
	service *auction.Service
	token   string
}

// NewAdminHandler crea el handler; token no puede estar vacío.
func NewAdminHandler(service *auction.Service, token string) *AdminHandler {
	return &AdminHandler{service: service, token: token}
}

type adminRequest struct {
	AuctionID int32 `json:"auction_id"`
	// ClosesAt (RFC 3339) solo se usa al abrir.
	ClosesAt time.Time `json:"closes_at"`
	// Minutes solo se usa al extender.
	Minutes int `json:"minutes"`
}

// Register agrega las rutas /admin/* al mux.
func (h *AdminHandler) Register(mux *http.ServeMux) {
	mux.HandleFunc("POST /admin/open-auction", h.handle(func(ctx context.Context, r adminRequest) (auction.State, error) {
		return h.service.Open(ctx, r.AuctionID, r.ClosesAt)
	}))
	mux.HandleFunc("POST /admin/extend-auction", h.handle(func(ctx context.Context, r adminRequest) (auction.State, error) {
		return h.service.Extend(ctx, r.AuctionID, time.Duration(r.Minutes)*time.Minute)
	}))
	mux.HandleFunc("POST /admin/close-auction", h.handle(func(ctx context.Context, r adminRequest) (auction.State, error) {
		return h.service.Close(ctx, r.AuctionID)
	}))
}

func (h *AdminHandler) handle(action func(context.Context, adminRequest) (auction.State, error)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !h.authorized(r) {
			writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "invalid admin token"})
			return
		}
		var req adminRequest
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
			return
		}

		st, err := action(r.Context(), req)
		if err != nil {
			code := adminStatus(err)
			message := err.Error()
			if code == http.StatusInternalServerError {
				slog.Error("admin action failed", "path", r.URL.Path, "auction_id", req.AuctionID, "error", err)
				message = "internal error"
			}
			writeJSON(w, code, map[string]any{"error": message})
			return
		}
		slog.Info("admin action", "path", r.URL.Path, "auction_id", st.AuctionID)
		writeJSON(w, http.StatusOK, map[string]any{
			"auction_id":        st.AuctionID,
			"status":            st.Status,
			"closes_at":         st.ClosesAt,
			"highest_bid":       st.HighestBid.Float(),
			"highest_bidder_id": st.HighestBidder,
			"currency":          st.Currency,
		})
	}
}

// authorized compara hashes para no revelar el token por tiempo ni por largo.
func (h *AdminHandler) authorized(r *http.Request) bool {
	given, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	a, b := sha256.Sum256([]byte(given)), sha256.Sum256([]byte(h.token))
	return ok && subtle.ConstantTimeCompare(a[:], b[:]) == 1
}

func adminStatus(err error) int {
	switch {
	case errors.Is(err, auction.ErrNotFound):
		return http.StatusNotFound
	case errors.Is(err, auction.ErrInvalidTime):
		return http.StatusBadRequest
	case errors.Is(err, auction.ErrNotActive), errors.Is(err, auction.ErrAlreadyOpened):
		return http.StatusConflict
	default:
		return http.StatusInternalServerError
	}
}

func writeJSON(w http.ResponseWriter, code int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(body)
}
