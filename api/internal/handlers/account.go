package handlers

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"github.com/jackc/pgx/v5/pgconn"

	db "github.com/can-you-buy-me/db/sqlc"
	"github.com/can-you-buy-me/internal/account"
	"github.com/can-you-buy-me/internal/apperr"
	pb "github.com/can-you-buy-me/pkg/gen/account/v1"
)

// uniqueViolation es el código de Postgres para un valor repetido.
const uniqueViolation = "23505"

// AccountHandler guarda lo que el usuario edita en /account.
type AccountHandler struct {
	pb.UnimplementedAccountServiceServer
	queries *db.Queries
}

// NewAccountHandler crea un nuevo AccountHandler.
func NewAccountHandler(queries *db.Queries) *AccountHandler {
	return &AccountHandler{queries: queries}
}

// GetAccount devuelve el alias, las direcciones y la privacidad del usuario.
func (h *AccountHandler) GetAccount(ctx context.Context, _ *pb.GetAccountRequest) (*pb.Account, error) {
	return h.load(ctx)
}

// SetAlias cambia el nombre público en las pujas; vacío vuelve al número.
func (h *AccountHandler) SetAlias(ctx context.Context, req *pb.SetAliasRequest) (*pb.Account, error) {
	userID, err := sessionUser(ctx)
	if err != nil {
		return nil, err
	}
	alias, err := account.CleanAlias(req.Alias)
	if err != nil {
		return nil, err
	}

	// El índice único decide: dos personas pueden pedir el mismo alias a la vez.
	updated, err := h.queries.SetUserAlias(ctx, db.SetUserAliasParams{Alias: textOrNull(alias), ID: userID})
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == uniqueViolation {
		return nil, account.ErrAliasTaken
	}
	if err != nil {
		return nil, fmt.Errorf("set alias: %w", err)
	}
	if updated == 0 {
		return nil, apperr.ErrAccountRemoved
	}
	return h.load(ctx)
}

// SetProfileVisibility decide si los demás ven el perfil público completo.
func (h *AccountHandler) SetProfileVisibility(ctx context.Context, req *pb.SetProfileVisibilityRequest) (*pb.Account, error) {
	userID, err := sessionUser(ctx)
	if err != nil {
		return nil, err
	}
	updated, err := h.queries.SetProfileVisibility(ctx, db.SetProfileVisibilityParams{IsPrivate: req.IsPrivate, ID: userID})
	if err != nil {
		return nil, fmt.Errorf("set profile visibility: %w", err)
	}
	if updated == 0 {
		return nil, apperr.ErrAccountRemoved
	}
	return h.load(ctx)
}

// suggestionCount es una para el campo y tres como botones; se generan de más
// para descartar las ocupadas con una sola consulta.
const (
	suggestionCount      = 4
	suggestionCandidates = 24
)

// SuggestAliases propone alias al azar que nadie usa.
func (h *AccountHandler) SuggestAliases(ctx context.Context, _ *pb.SuggestAliasesRequest) (*pb.SuggestAliasesResponse, error) {
	if _, err := sessionUser(ctx); err != nil {
		return nil, err
	}
	free, err := h.freeAliases(ctx, account.Suggestions(suggestionCandidates))
	if err == nil && len(free) < suggestionCount {
		var spare []string
		spare, err = h.freeAliases(ctx, account.SpareSuggestions(suggestionCandidates))
		free = append(free, spare...)
	}
	if err != nil {
		return nil, fmt.Errorf("suggest aliases: %w", err)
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
	userID, err := sessionUser(ctx)
	if err != nil {
		return nil, err
	}
	address, err := account.CleanAddress(addressFromProto(req.GetAddress()))
	if err != nil {
		return nil, err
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
		return nil, fmt.Errorf("save address: %w", err)
	}
	if saved == 0 {
		return nil, apperr.ErrAccountRemoved
	}
	return h.load(ctx)
}

func (h *AccountHandler) load(ctx context.Context) (*pb.Account, error) {
	user, err := activeUser(ctx, h.queries)
	if err != nil {
		return nil, err
	}
	rows, err := h.queries.ListAddresses(ctx, user.ID)
	if err != nil {
		return nil, fmt.Errorf("load addresses: %w", err)
	}

	out := &pb.Account{BidderNumber: user.ID, Alias: textVal(user.Alias), IsProfilePrivate: user.IsProfilePrivate}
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
