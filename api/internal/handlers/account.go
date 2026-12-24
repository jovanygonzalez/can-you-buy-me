package handlers

import (
	"context"
	"errors"
	"log/slog"
	"slices"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	db "github.com/can-you-buy-me/db/sqlc"
	"github.com/can-you-buy-me/internal/account"
	"github.com/can-you-buy-me/internal/middleware"
	pb "github.com/can-you-buy-me/pkg/gen/account/v1"
)

// uniqueViolation es el código de Postgres para un valor repetido.
const uniqueViolation = "23505"

var errUserNotFound = status.Error(codes.NotFound, "user not found")

// AccountHandler guarda lo que el usuario edita en /account.
type AccountHandler struct {
	pb.UnimplementedAccountServiceServer
	queries *db.Queries
}

// NewAccountHandler crea un nuevo AccountHandler.
func NewAccountHandler(queries *db.Queries) *AccountHandler {
	return &AccountHandler{queries: queries}
}

// GetAccount devuelve el alias y las direcciones del usuario.
func (h *AccountHandler) GetAccount(ctx context.Context, _ *pb.GetAccountRequest) (*pb.Account, error) {
	userID, ok := middleware.GetUserIDFromContext(ctx)
	if !ok {
		return nil, status.Error(codes.Unauthenticated, "user_id not found in context")
	}
	return h.load(ctx, userID)
}

// SetAlias cambia el nombre público en las pujas; vacío vuelve al número.
func (h *AccountHandler) SetAlias(ctx context.Context, req *pb.SetAliasRequest) (*pb.Account, error) {
	userID, ok := middleware.GetUserIDFromContext(ctx)
	if !ok {
		return nil, status.Error(codes.Unauthenticated, "user_id not found in context")
	}
	alias, err := account.CleanAlias(req.Alias)
	if errors.Is(err, account.ErrReservedAlias) {
		return nil, status.Error(codes.AlreadyExists, "alias is not available")
	}
	if err != nil {
		return nil, status.Error(codes.InvalidArgument, err.Error())
	}

	// El índice único decide: dos personas pueden pedir el mismo alias a la vez.
	updated, err := h.queries.SetUserAlias(ctx, db.SetUserAliasParams{Alias: textOrNull(alias), ID: userID})
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == uniqueViolation {
		return nil, status.Error(codes.AlreadyExists, "alias is not available")
	}
	if err != nil {
		return nil, accountError("set alias", userID, err)
	}
	if updated == 0 {
		return nil, errUserNotFound
	}
	return h.load(ctx, userID)
}

// suggestionCount es una para el campo y tres como botones; se generan de más
// para descartar las ocupadas con una sola consulta.
const (
	suggestionCount      = 4
	suggestionCandidates = 24
)

// SuggestAliases propone alias al azar que nadie usa.
func (h *AccountHandler) SuggestAliases(ctx context.Context, _ *pb.SuggestAliasesRequest) (*pb.SuggestAliasesResponse, error) {
	userID, ok := middleware.GetUserIDFromContext(ctx)
	if !ok {
		return nil, status.Error(codes.Unauthenticated, "user_id not found in context")
	}
	free, err := h.freeAliases(ctx, account.Suggestions(suggestionCandidates))
	if err == nil && len(free) < suggestionCount {
		var spare []string
		spare, err = h.freeAliases(ctx, account.SpareSuggestions(suggestionCandidates))
		free = append(free, spare...)
	}
	if err != nil {
		return nil, accountError("suggest aliases", userID, err)
	}
	return &pb.SuggestAliasesResponse{Aliases: free[:min(len(free), suggestionCount)]}, nil
}

// freeAliases quita los candidatos ocupados. Van en minúsculas, como los genera
// internal/account.
func (h *AccountHandler) freeAliases(ctx context.Context, candidates []string) ([]string, error) {
	taken, err := h.queries.TakenAliases(ctx, candidates)
	if err != nil {
		return nil, err
	}
	return slices.DeleteFunc(candidates, func(alias string) bool {
		return slices.Contains(taken, alias)
	}), nil
}

// SaveAddress crea o reemplaza la dirección de entrega de un país.
func (h *AccountHandler) SaveAddress(ctx context.Context, req *pb.SaveAddressRequest) (*pb.Account, error) {
	userID, ok := middleware.GetUserIDFromContext(ctx)
	if !ok {
		return nil, status.Error(codes.Unauthenticated, "user_id not found in context")
	}
	address, err := account.CleanAddress(addressFromProto(req.GetAddress()))
	if err != nil {
		return nil, status.Error(codes.InvalidArgument, err.Error())
	}

	saved, err := h.queries.SaveAddress(ctx, db.SaveAddressParams{
		UserID:        userID,
		CountryCode:   address.Country,
		Recipient:     address.Recipient,
		Phone:         address.Phone,
		Street:        address.Street,
		Neighborhood:  address.Neighborhood,
		PostalCode:    address.PostalCode,
		City:          address.City,
		State:         address.State,
		DeliveryNotes: address.References,
	})
	if err != nil {
		return nil, accountError("save address", userID, err)
	}
	if saved == 0 {
		return nil, errUserNotFound
	}
	return h.load(ctx, userID)
}

func (h *AccountHandler) load(ctx context.Context, userID int32) (*pb.Account, error) {
	user, err := h.queries.GetActiveUser(ctx, userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errUserNotFound
	}
	if err != nil {
		return nil, accountError("load user", userID, err)
	}
	rows, err := h.queries.ListAddresses(ctx, userID)
	if err != nil {
		return nil, accountError("load addresses", userID, err)
	}

	out := &pb.Account{BidderNumber: user.ID, Alias: textVal(user.Alias)}
	for _, a := range rows {
		out.Addresses = append(out.Addresses, &pb.Address{
			CountryCode:  a.CountryCode,
			Recipient:    a.Recipient,
			Phone:        a.Phone,
			Street:       a.Street,
			Neighborhood: a.Neighborhood,
			PostalCode:   a.PostalCode,
			City:         a.City,
			State:        a.State,
			References:   a.DeliveryNotes,
		})
	}
	return out, nil
}

// accountError registra la causa sin datos personales: el detalle de un error
// de Postgres puede traer la fila completa, y Error() no lo incluye.
func accountError(action string, userID int32, err error) error {
	if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
		return status.FromContextError(err).Err()
	}
	slog.Error("account request failed", "action", action, "user_id", userID, "error", err)
	return status.Error(codes.Internal, "could not process account request")
}

func addressFromProto(in *pb.Address) account.Address {
	return account.Address{
		Country:      in.GetCountryCode(),
		Recipient:    in.GetRecipient(),
		Phone:        in.GetPhone(),
		Street:       in.GetStreet(),
		Neighborhood: in.GetNeighborhood(),
		PostalCode:   in.GetPostalCode(),
		City:         in.GetCity(),
		State:        in.GetState(),
		References:   in.GetReferences(),
	}
}
