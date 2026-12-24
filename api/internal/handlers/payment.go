package handlers

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/stripe/stripe-go/v76"

	db "github.com/can-you-buy-me/db/sqlc"
	"github.com/can-you-buy-me/internal/apperr"
	"github.com/can-you-buy-me/internal/payment"
	pb "github.com/can-you-buy-me/pkg/gen/payment/v1"
)

// PaymentHandler maneja las operaciones de pago y Stripe
type PaymentHandler struct {
	pb.UnimplementedPaymentServiceServer
	queries      *db.Queries
	stripeClient *payment.StripeClient
}

// NewPaymentHandler crea un nuevo PaymentHandler. Sin Stripe configurado,
// stripeClient es nil y responde PAYMENTS_UNAVAILABLE.
func NewPaymentHandler(queries *db.Queries, stripeClient *payment.StripeClient) *PaymentHandler {
	return &PaymentHandler{
		queries:      queries,
		stripeClient: stripeClient,
	}
}

// InitializeStripePayment crea un Stripe Customer (si no existe) y un Setup Intent
// El cliente (web) usa el client_secret para confirmar la tarjeta con Stripe.js
func (h *PaymentHandler) InitializeStripePayment(ctx context.Context, req *pb.InitializeStripePaymentRequest) (*pb.InitializeStripePaymentResponse, error) {
	user, err := activeUser(ctx, h.queries)
	if err != nil {
		return nil, err
	}
	if h.stripeClient == nil {
		return nil, apperr.New(apperr.PaymentsUnavailable, "payments are not configured")
	}

	// stripe_customer_id es nullable en la BD → sqlc lo expone como pgtype.Text
	var stripeCustomerID string
	if user.StripeCustomerID.Valid {
		stripeCustomerID = user.StripeCustomerID.String
	}

	// Si el usuario no tiene un Customer en Stripe, crearlo
	if stripeCustomerID == "" {
		cust, err := h.stripeClient.CreateCustomer(user.Email, user.Name)
		if err != nil {
			return nil, stripeError(err)
		}

		stripeCustomerID = cust.ID

		// Guardar el Customer ID en la base de datos
		_, err = h.queries.UpdateUserStripeCustomer(ctx, db.UpdateUserStripeCustomerParams{
			StripeCustomerID: pgtype.Text{String: stripeCustomerID, Valid: true},
			ID:               user.ID,
		})
		if err != nil {
			return nil, fmt.Errorf("save Stripe customer: %w", err)
		}
	}

	// Crear un Setup Intent para que el cliente pueda guardar su tarjeta
	intent, err := h.stripeClient.CreateSetupIntent(stripeCustomerID)
	if err != nil {
		return nil, stripeError(err)
	}

	return &pb.InitializeStripePaymentResponse{
		ClientSecret:     intent.ClientSecret,
		StripeCustomerId: stripeCustomerID,
		Message:          "Setup Intent created successfully",
	}, nil
}

// stripeError distingue "Stripe no responde" de una petición nuestra mal hecha,
// que es un error interno. La causa solo va al log.
func stripeError(err error) error {
	var stripeErr *stripe.Error
	if errors.As(err, &stripeErr) && stripeErr.HTTPStatusCode < 500 && stripeErr.HTTPStatusCode != 429 {
		return apperr.Wrap(apperr.Internal, "internal error", err)
	}
	return apperr.Wrap(apperr.PaymentsUnavailable, "payments unavailable", err)
}
