-- name: GetAuctionByID :one
SELECT
  sqlc.embed(auctions),
  COALESCE(u.alias, '')::text AS highest_bidder_alias,
  clock_timestamp()::timestamptz AS server_now
FROM auctions
LEFT JOIN users u ON u.id = auctions.highest_bidder_id
WHERE auctions.id = $1;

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
  a.id,
  COALESCE(a.status, '')::text AS status,
  COALESCE(a.country_code, '')::text AS country_code,
  a.currency,
  (a.base_price * 100)::bigint AS base_price_cents,
  COALESCE(a.current_highest_bid * 100, 0)::bigint AS highest_bid_cents,
  COALESCE(a.highest_bidder_id, 0)::int AS highest_bidder_id,
  COALESCE(u.alias, '')::text AS highest_bidder_alias,
  (a.min_raise * 100)::bigint AS min_raise_cents,
  a.closes_at,
  a.version,
  clock_timestamp()::timestamptz AS now
FROM locked a
LEFT JOIN users u ON u.id = a.highest_bidder_id;

-- name: ListLiveAuctions :many
-- Mismas columnas que LockAuction, sin bloquear.
SELECT
  a.id,
  COALESCE(a.status, '')::text AS status,
  COALESCE(a.country_code, '')::text AS country_code,
  a.currency,
  (a.base_price * 100)::bigint AS base_price_cents,
  COALESCE(a.current_highest_bid * 100, 0)::bigint AS highest_bid_cents,
  COALESCE(a.highest_bidder_id, 0)::int AS highest_bidder_id,
  COALESCE(u.alias, '')::text AS highest_bidder_alias,
  (a.min_raise * 100)::bigint AS min_raise_cents,
  a.closes_at,
  a.version,
  clock_timestamp()::timestamptz AS now
FROM auctions a
LEFT JOIN users u ON u.id = a.highest_bidder_id
WHERE a.status = 'active' AND a.closes_at IS NOT NULL
ORDER BY a.id;

-- name: DatabaseNow :one
SELECT clock_timestamp()::timestamptz AS now;

-- name: ListAuctionsClosingBy :many
SELECT id FROM auctions
WHERE status = 'active' AND closes_at <= sqlc.arg(deadline)::timestamptz
ORDER BY closes_at;

-- name: ApplyBid :one
-- Guarda la puja y mueve la subasta en un solo viaje. Se llama con la subasta
-- bloqueada, así que el id de la puja respeta el orden de llegada.
-- Sin filas = la cuenta no existe o está desactivada, y no cambia nada.
WITH bidder AS (
  SELECT u.id, u.alias FROM users u
  WHERE u.id = sqlc.arg(user_id)::int AND u.is_active IS NOT FALSE
),
moved AS (
  UPDATE auctions
  SET
    current_highest_bid = sqlc.arg(amount_cents)::bigint / 100.0,
    highest_bidder_id = sqlc.arg(user_id)::int,
    closes_at = sqlc.arg(closes_at)::timestamptz,
    version = sqlc.arg(version)::bigint,
    updated_at = CURRENT_TIMESTAMP
  WHERE auctions.id = sqlc.arg(auction_id)::int AND EXISTS (SELECT 1 FROM bidder)
)
INSERT INTO bids (auction_id, user_id, bid_amount, created_at, is_valid)
SELECT
  sqlc.arg(auction_id)::int,
  bidder.id,
  sqlc.arg(amount_cents)::bigint / 100.0,
  clock_timestamp(),
  true
FROM bidder
RETURNING
  id,
  COALESCE((SELECT bidder.alias FROM bidder), '')::text AS alias;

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
