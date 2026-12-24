-- +goose Up
-- +goose StatementBegin
-- El historial se lee por subasta, de la puja más reciente a la primera.
CREATE INDEX idx_bids_auction_history ON bids(auction_id, id DESC);
-- Cubierto por el nuevo.
DROP INDEX idx_bids_auction_id;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
CREATE INDEX idx_bids_auction_id ON bids(auction_id);
DROP INDEX idx_bids_auction_history;
-- +goose StatementEnd
