package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	db "github.com/can-you-buy-me/db/sqlc"
	"github.com/can-you-buy-me/internal/account"
	"github.com/can-you-buy-me/internal/apperr"
	accountpb "github.com/can-you-buy-me/pkg/gen/account/v1"
	pb "github.com/can-you-buy-me/pkg/gen/purchase/v1"
)

var errPurchaseNotFound = apperr.New(apperr.PurchaseNotFound, "purchase not found")

// PurchaseHandler muestra a cada usuario lo que ganó. Las compras las crea el
// cierre de la subasta (internal/auction).
type PurchaseHandler struct {
	pb.UnimplementedPurchaseServiceServer
	pool    *pgxpool.Pool
	queries *db.Queries
}

// NewPurchaseHandler crea un nuevo PurchaseHandler.
func NewPurchaseHandler(pool *pgxpool.Pool, queries *db.Queries) *PurchaseHandler {
	return &PurchaseHandler{pool: pool, queries: queries}
}

// ListMyPurchases devuelve las compras del usuario, de la más reciente a la
// más antigua.
func (h *PurchaseHandler) ListMyPurchases(ctx context.Context, _ *pb.ListMyPurchasesRequest) (*pb.ListMyPurchasesResponse, error) {
	user, err := activeUser(ctx, h.queries)
	if err != nil {
		return nil, err
	}
	rows, err := h.queries.ListPurchasesByUser(ctx, user.ID)
	if err != nil {
		return nil, fmt.Errorf("list purchases: %w", err)
	}
	out := &pb.ListMyPurchasesResponse{}
	for _, row := range rows {
		purchase, err := purchaseToProto(row)
		if err != nil {
			return nil, err
		}
		out.Purchases = append(out.Purchases, purchase)
	}
	return out, nil
}

// SetPurchaseAddress cambia a dónde se envía una compra que todavía no sale.
func (h *PurchaseHandler) SetPurchaseAddress(ctx context.Context, req *pb.SetPurchaseAddressRequest) (*pb.Purchase, error) {
	user, err := activeUser(ctx, h.queries)
	if err != nil {
		return nil, err
	}
	address, err := account.CleanAddress(addressFromProto(req.GetAddress()))
	if err != nil {
		return nil, err
	}
	key := db.GetUserPurchaseParams{AuctionID: req.AuctionId, UserID: user.ID}
	current, err := h.queries.GetUserPurchase(ctx, key)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errPurchaseNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("load purchase: %w", err)
	}
	if address.Country != current.CountryCode {
		return nil, apperr.InvalidField("address.country_code", apperr.Invalid, "country_code must be "+current.CountryCode)
	}
	data, err := json.Marshal(address)
	if err != nil {
		return nil, fmt.Errorf("encode address: %w", err)
	}

	var saved db.Purchase
	err = pgx.BeginFunc(ctx, h.pool, func(tx pgx.Tx) error {
		q := h.queries.WithTx(tx)
		// La consulta vuelve a comprobar que no haya salido mientras tanto.
		updated, err := q.SetPurchaseAddress(ctx, db.SetPurchaseAddressParams{
			AuctionID: req.AuctionId, UserID: user.ID, Address: data,
		})
		if err != nil {
			return err
		}
		if updated == 0 {
			return apperr.New(apperr.PurchaseShipped, "purchase was already shipped")
		}
		if err := q.AddAddressIfMissing(ctx, db.AddAddressIfMissingParams{
			UserID:        user.ID,
			CountryCode:   address.Country,
			Recipient:     address.Recipient,
			Phone:         address.Phone,
			Street:        address.Street,
			Neighborhood:  address.Neighborhood,
			PostalCode:    address.PostalCode,
			City:          address.City,
			State:         address.State,
			DeliveryNotes: address.References,
		}); err != nil {
			return err
		}
		// Sin la dirección: la auditoría no guarda datos personales.
		if err := q.CreateAuditLog(ctx, db.CreateAuditLogParams{
			EventType: "purchase_address_set",
			UserID:    pgtype.Int4{Int32: user.ID, Valid: true},
			AuctionID: pgtype.Int4{Int32: req.AuctionId, Valid: true},
		}); err != nil {
			return err
		}
		saved, err = q.GetUserPurchase(ctx, key)
		return err
	})
	if err != nil {
		return nil, fmt.Errorf("set purchase address: %w", err)
	}
	return purchaseToProto(saved)
}

// stageOf resume en qué va una compra. Primero lo que ya pasó; después, lo que
// le toca resolver al comprador.
func stageOf(p db.Purchase) pb.PurchaseStage {
	switch {
	case p.DeliveredAt.Valid:
		return pb.PurchaseStage_PURCHASE_STAGE_DELIVERED
	case p.ShippedAt.Valid:
		return pb.PurchaseStage_PURCHASE_STAGE_SHIPPED
	case p.PaymentStatus == "declined":
		return pb.PurchaseStage_PURCHASE_STAGE_PAYMENT_DECLINED
	case p.Address == nil:
		return pb.PurchaseStage_PURCHASE_STAGE_NEEDS_ADDRESS
	case p.PaymentStatus == "paid":
		return pb.PurchaseStage_PURCHASE_STAGE_PREPARING
	default:
		return pb.PurchaseStage_PURCHASE_STAGE_PAYMENT_PENDING
	}
}

func purchaseToProto(p db.Purchase) (*pb.Purchase, error) {
	out := &pb.Purchase{
		AuctionId:                 p.AuctionID,
		CountryCode:               p.CountryCode,
		Currency:                  p.Currency,
		Amount:                    numVal(p.Amount),
		Stage:                     stageOf(p),
		TrackingNumber:            textVal(p.TrackingNumber),
		WonAtUnixMs:               unixMs(p.WonAt.Time),
		PaidAtUnixMs:              unixMs(p.PaidAt.Time),
		ShippedAtUnixMs:           unixMs(p.ShippedAt.Time),
		EstimatedDeliveryAtUnixMs: unixMs(p.EstimatedDeliveryAt.Time),
		DeliveredAtUnixMs:         unixMs(p.DeliveredAt.Time),
	}
	if p.ShippingCost.Valid {
		cost := numVal(p.ShippingCost)
		out.ShippingCost = &cost
	}
	if p.Address != nil {
		var a account.Address
		if err := json.Unmarshal(p.Address, &a); err != nil {
			return nil, fmt.Errorf("address of purchase %d is not valid JSON", p.AuctionID)
		}
		out.Address = &accountpb.Address{
			CountryCode:  p.CountryCode,
			Recipient:    a.Recipient,
			Phone:        a.Phone,
			Street:       a.Street,
			Neighborhood: a.Neighborhood,
			PostalCode:   a.PostalCode,
			City:         a.City,
			State:        a.State,
			References:   a.References,
		}
	}
	return out, nil
}
