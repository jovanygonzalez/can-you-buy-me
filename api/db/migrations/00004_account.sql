-- +goose Up
-- +goose StatementBegin
-- Nombre público en las pujas. NULL = puja con su número (users.id).
ALTER TABLE users ADD COLUMN alias VARCHAR(20);
-- "Jade" y "jade" son el mismo alias.
CREATE UNIQUE INDEX idx_users_alias ON users (LOWER(alias));

-- Una dirección de entrega por país: la de México no sirve para una pieza de
-- Brasil, y guardar una no borra la otra.
CREATE TABLE addresses (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  country_code VARCHAR(2) NOT NULL CHECK (country_code IN ('MX', 'BR')),

  recipient VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  street VARCHAR(255) NOT NULL,
  neighborhood VARCHAR(120) NOT NULL,
  postal_code VARCHAR(10) NOT NULL,
  city VARCHAR(120) NOT NULL,
  state VARCHAR(120) NOT NULL,
  delivery_notes VARCHAR(500) NOT NULL DEFAULT '',

  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (user_id, country_code)
);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE addresses;
DROP INDEX idx_users_alias;
ALTER TABLE users DROP COLUMN alias;
-- +goose StatementEnd
