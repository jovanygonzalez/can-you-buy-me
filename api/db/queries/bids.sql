-- name: GetBidByID :one
SELECT * FROM bids
WHERE id = $1;

-- name: ListBidHistory :many
-- Historial público: solo el número y el alias de cada postor, nunca su nombre
-- ni su correo. created_at no guarda zona horaria; está en la de la sesión.
SELECT
  b.id,
  b.user_id,
  COALESCE(u.alias, '')::text AS alias,
  (b.bid_amount * 100)::bigint AS amount_cents,
  b.created_at::timestamptz AS placed_at
FROM bids b
JOIN users u ON u.id = b.user_id
WHERE b.auction_id = $1 AND b.is_valid IS NOT FALSE
ORDER BY b.id DESC
LIMIT $2;

-- name: GetHighestBidForAuction :one
SELECT * FROM bids
WHERE auction_id = $1
ORDER BY bid_amount DESC, id ASC
LIMIT 1;

-- name: ListBidsByUser :many
SELECT * FROM bids
WHERE user_id = $1
ORDER BY created_at DESC
LIMIT $2 OFFSET $3;

-- name: CountBidsByAuction :one
SELECT COUNT(*) as bid_count FROM bids
WHERE auction_id = $1 AND is_valid = true;

-- name: InvalidateBid :exec
UPDATE bids
SET is_valid = false, reject_reason = $1
WHERE id = $2;
