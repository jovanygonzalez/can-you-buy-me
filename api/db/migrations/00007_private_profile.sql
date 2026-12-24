-- +goose Up
-- +goose StatementBegin
-- Oculta a los demás lo que reúne /postor. No oculta sus pujas ni lo que ganó en
-- la página de cada subasta.
ALTER TABLE users ADD COLUMN is_profile_private BOOLEAN NOT NULL DEFAULT FALSE;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE users DROP COLUMN is_profile_private;
-- +goose StatementEnd
