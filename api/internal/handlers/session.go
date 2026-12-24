package handlers

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"

	db "github.com/can-you-buy-me/db/sqlc"
	"github.com/can-you-buy-me/internal/apperr"
	"github.com/can-you-buy-me/internal/middleware"
)

// sessionUser devuelve el id de quien hace la petición.
func sessionUser(ctx context.Context) (int32, error) {
	userID, ok := middleware.GetUserIDFromContext(ctx)
	if !ok {
		return 0, apperr.ErrSessionInvalid
	}
	return userID, nil
}

// activeUser además comprueba en la base que la cuenta siga activa: el token
// dura un día y no se entera si la desactivan.
func activeUser(ctx context.Context, queries *db.Queries) (db.User, error) {
	userID, err := sessionUser(ctx)
	if err != nil {
		return db.User{}, err
	}
	user, err := queries.GetActiveUser(ctx, userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return db.User{}, apperr.ErrAccountRemoved
	}
	if err != nil {
		return db.User{}, fmt.Errorf("load user: %w", err)
	}
	return user, nil
}
