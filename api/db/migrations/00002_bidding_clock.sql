-- +goose Up
-- +goose StatementBegin
-- Postgres pasa a ser la autoridad de las pujas: precio y hora de cierre viven
-- en la misma fila y cambian en la misma transacción.
ALTER TABLE auctions
  -- NULL = todavía no se abre (se fija con /admin/open-auction).
  ADD COLUMN closes_at TIMESTAMPTZ,
  ADD COLUMN min_raise DECIMAL(12, 2) NOT NULL DEFAULT 100 CHECK (min_raise > 0),
  ADD COLUMN currency VARCHAR(3) NOT NULL DEFAULT 'MXN',
  -- Sube con cada cambio visible; el navegador ignora versiones anteriores.
  ADD COLUMN version BIGINT NOT NULL DEFAULT 0;

CREATE INDEX idx_auctions_active_closes_at ON auctions(closes_at) WHERE status = 'active';

-- El orden de las pujas lo da bids.id: se asigna con la subasta bloqueada.
ALTER TABLE bids DROP COLUMN stream_seq;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE bids ADD COLUMN stream_seq BIGINT UNIQUE;
DROP INDEX IF EXISTS idx_auctions_active_closes_at;
ALTER TABLE auctions
  DROP COLUMN version,
  DROP COLUMN currency,
  DROP COLUMN min_raise,
  DROP COLUMN closes_at;
-- +goose StatementEnd
