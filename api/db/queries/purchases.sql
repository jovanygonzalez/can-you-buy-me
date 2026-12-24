-- name: CreatePurchase :execrows
-- Se llama con la subasta bloqueada y ya cerrada. Sin filas = no hubo ganador o
-- la subasta ya tenía compra (alguien la reabrió con SQL sin borrarla).
INSERT INTO purchases (
  auction_id, user_id, country_code, amount, currency, won_at,
  payment_status, paid_at, address
)
SELECT
  a.id, a.winner_id, COALESCE(a.country_code, 'MX'), a.final_price, a.currency, a.closes_at,
  CASE WHEN sqlc.arg(paid)::bool THEN 'paid' ELSE 'pending' END,
  CASE WHEN sqlc.arg(paid)::bool THEN clock_timestamp() END,
  CASE WHEN d.user_id IS NOT NULL THEN jsonb_build_object(
    'recipient', d.recipient, 'phone', d.phone, 'street', d.street,
    'neighborhood', d.neighborhood, 'postal_code', d.postal_code,
    'city', d.city, 'state', d.state, 'references', d.delivery_notes
  ) END
FROM auctions a
LEFT JOIN addresses d ON d.user_id = a.winner_id AND d.country_code = COALESCE(a.country_code, 'MX')
WHERE a.id = sqlc.arg(auction_id)::int AND a.winner_id IS NOT NULL
ON CONFLICT (auction_id) DO NOTHING;

-- name: ListPurchasesByUser :many
SELECT * FROM purchases
WHERE user_id = $1
ORDER BY won_at DESC, auction_id DESC;

-- name: GetUserPurchase :one
SELECT * FROM purchases
WHERE auction_id = $1 AND user_id = $2;

-- name: SetPurchaseAddress :execrows
-- Sin filas = no es suya o ya salió.
UPDATE purchases
SET address = @address, updated_at = CURRENT_TIMESTAMP
WHERE auction_id = @auction_id AND user_id = @user_id AND shipped_at IS NULL;

-- name: AddAddressIfMissing :exec
INSERT INTO addresses (
  user_id, country_code, recipient, phone, street, neighborhood,
  postal_code, city, state, delivery_notes
)
VALUES (@user_id, @country_code, @recipient, @phone, @street, @neighborhood,
        @postal_code, @city, @state, @delivery_notes)
ON CONFLICT (user_id, country_code) DO NOTHING;
