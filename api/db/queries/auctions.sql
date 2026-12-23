-- name: GetAuctionByID :one
SELECT sqlc.embed(auctions), clock_timestamp()::timestamptz AS server_now
FROM auctions
WHERE id = $1;

-- name: ListActiveAuctions :many
SELECT * FROM auctions
WHERE status IN ('draft', 'active')
ORDER BY scheduled_at DESC
LIMIT $1 OFFSET $2;

-- name: ListAuctionsByStatus :many
SELECT * FROM auctions
WHERE status = $1
ORDER BY scheduled_at DESC
LIMIT $2 OFFSET $3;

-- name: CreateAuction :one
INSERT INTO auctions (
  title,
  subtitle,
  description,
  category,
  base_price,
  image_urls,
  thumbnail_url,
  scheduled_at,
  status,
  sku,
  condition,
  authentication_status,
  created_at,
  updated_at,
  created_by,
  country_code,
  is_featured
)
VALUES (
  $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
  $11, $12, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, $13, $14, $15
)
RETURNING *;

-- =====================================================
-- MOTOR DE PUJAS (internal/auction)
-- Los montos entran y salen en centavos enteros; 0 = sin pujas.
-- =====================================================

-- name: LockAuction :one
-- Bloquea la subasta: a partir de aquí las pujas y el cierre van de uno en uno.
-- La hora se lee fuera del CTE para que sea la de DESPUÉS del bloqueo; now() y
-- CURRENT_TIMESTAMP darían la hora en que empezó la transacción.
WITH locked AS MATERIALIZED (
  SELECT * FROM auctions WHERE auctions.id = $1 FOR UPDATE
)
SELECT
  id,
  COALESCE(status, '')::text AS status,
  COALESCE(country_code, '')::text AS country_code,
  currency,
  (base_price * 100)::bigint AS base_price_cents,
  COALESCE(current_highest_bid * 100, 0)::bigint AS highest_bid_cents,
  COALESCE(highest_bidder_id, 0)::int AS highest_bidder_id,
  (min_raise * 100)::bigint AS min_raise_cents,
  closes_at,
  version,
  clock_timestamp()::timestamptz AS now
FROM locked;

-- name: ListLiveAuctions :many
-- Mismas columnas que LockAuction, sin bloquear.
SELECT
  id,
  COALESCE(status, '')::text AS status,
  COALESCE(country_code, '')::text AS country_code,
  currency,
  (base_price * 100)::bigint AS base_price_cents,
  COALESCE(current_highest_bid * 100, 0)::bigint AS highest_bid_cents,
  COALESCE(highest_bidder_id, 0)::int AS highest_bidder_id,
  (min_raise * 100)::bigint AS min_raise_cents,
  closes_at,
  version,
  clock_timestamp()::timestamptz AS now
FROM auctions
WHERE status = 'active' AND closes_at IS NOT NULL
ORDER BY id;

-- name: DatabaseNow :one
SELECT clock_timestamp()::timestamptz AS now;

-- name: ListAuctionsClosingBy :many
SELECT id FROM auctions
WHERE status = 'active' AND closes_at <= sqlc.arg(deadline)::timestamptz
ORDER BY closes_at;

-- name: ApplyBid :one
-- Guarda la puja y mueve la subasta en un solo viaje. Se llama con la subasta
-- bloqueada, así que el id de la puja respeta el orden de llegada.
WITH moved AS (
  UPDATE auctions
  SET
    current_highest_bid = sqlc.arg(amount_cents)::bigint / 100.0,
    highest_bidder_id = sqlc.arg(user_id)::int,
    closes_at = sqlc.arg(closes_at)::timestamptz,
    version = sqlc.arg(version)::bigint,
    updated_at = CURRENT_TIMESTAMP
  WHERE auctions.id = sqlc.arg(auction_id)::int
)
INSERT INTO bids (auction_id, user_id, bid_amount, created_at, is_valid)
VALUES (
  sqlc.arg(auction_id)::int,
  sqlc.arg(user_id)::int,
  sqlc.arg(amount_cents)::bigint / 100.0,
  clock_timestamp(),
  true
)
RETURNING id;

-- name: OpenAuction :exec
UPDATE auctions
SET
  status = 'active',
  started_at = clock_timestamp(),
  closes_at = sqlc.arg(closes_at)::timestamptz,
  version = sqlc.arg(version)::bigint,
  updated_at = CURRENT_TIMESTAMP
WHERE id = sqlc.arg(id);

-- name: MoveClosing :exec
UPDATE auctions
SET
  closes_at = sqlc.arg(closes_at)::timestamptz,
  version = sqlc.arg(version)::bigint,
  updated_at = CURRENT_TIMESTAMP
WHERE id = sqlc.arg(id);

-- name: CloseAuction :exec
-- Gana quien va al frente. Sin pujas, winner_id y final_price quedan en NULL.
UPDATE auctions
SET
  status = 'closed',
  closes_at = sqlc.arg(closed_at)::timestamptz,
  ended_at = sqlc.arg(closed_at)::timestamptz,
  winner_id = highest_bidder_id,
  final_price = current_highest_bid,
  version = sqlc.arg(version)::bigint,
  updated_at = CURRENT_TIMESTAMP
WHERE id = sqlc.arg(id);

-- name: CreateAuditLog :exec
INSERT INTO audit_log (event_type, user_id, auction_id, description, metadata)
VALUES ($1, $2, $3, $4, $5);
