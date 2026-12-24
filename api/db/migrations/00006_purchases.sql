-- +goose Up
-- +goose StatementBegin
-- Lo que pasa después de ganar. La crea el cierre de la subasta, en la misma
-- transacción; el envío se llena a mano. Los intentos de cobro van en payments.
CREATE TABLE purchases (
  -- Una subasta se vende una sola vez.
  auction_id INTEGER PRIMARY KEY REFERENCES auctions(id),
  user_id INTEGER NOT NULL REFERENCES users(id),

  country_code VARCHAR(2) NOT NULL CHECK (country_code IN ('MX', 'BR')),
  amount DECIMAL(12, 2) NOT NULL CHECK (amount > 0),
  currency VARCHAR(3) NOT NULL,
  won_at TIMESTAMPTZ NOT NULL,

  payment_status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid', 'declined')),
  paid_at TIMESTAMPTZ,

  -- Copia de la dirección: cambiar la de la cuenta no mueve una compra.
  -- NULL = falta pedirla.
  address JSONB,

  shipping_cost DECIMAL(12, 2) CHECK (shipping_cost >= 0),
  tracking_number VARCHAR(100),
  shipped_at TIMESTAMPTZ,
  estimated_delivery_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CHECK ((payment_status = 'paid') = (paid_at IS NOT NULL)),
  -- Nada sale sin pago ni dirección, ni llega sin haber salido.
  CHECK (shipped_at IS NULL OR (paid_at IS NOT NULL AND address IS NOT NULL)),
  CHECK (delivered_at IS NULL OR shipped_at IS NOT NULL)
);

CREATE INDEX idx_purchases_user ON purchases (user_id, won_at DESC);

-- Subastas que cerraron con ganador antes de existir esta tabla.
INSERT INTO purchases (
  auction_id, user_id, country_code, amount, currency, won_at,
  payment_status, paid_at, address
)
SELECT
  a.id, a.winner_id, COALESCE(a.country_code, 'MX'), a.final_price, a.currency,
  COALESCE(a.closes_at, a.ended_at AT TIME ZONE 'UTC'),
  CASE WHEN p.paid_at IS NULL THEN 'pending' ELSE 'paid' END, p.paid_at,
  CASE WHEN d.user_id IS NOT NULL THEN jsonb_build_object(
    'recipient', d.recipient, 'phone', d.phone, 'street', d.street,
    'neighborhood', d.neighborhood, 'postal_code', d.postal_code,
    'city', d.city, 'state', d.state, 'references', d.delivery_notes
  ) END
FROM auctions a
LEFT JOIN addresses d ON d.user_id = a.winner_id AND d.country_code = COALESCE(a.country_code, 'MX')
LEFT JOIN LATERAL (
  SELECT MIN(created_at) AT TIME ZONE 'UTC' AS paid_at
  FROM payments
  WHERE auction_id = a.id AND user_id = a.winner_id AND status = 'succeeded'
) p ON true
WHERE a.status = 'closed' AND a.winner_id IS NOT NULL AND a.final_price > 0;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE purchases;
-- +goose StatementEnd
