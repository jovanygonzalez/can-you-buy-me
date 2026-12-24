-- Perfil público de un postor. Solo su número y su alias, nunca su nombre ni su
-- correo. Montos en centavos. bids.created_at no guarda zona horaria; está en la
-- de la sesión.

-- name: GetPublicBidder :one
-- first_bid_at es NULL si nunca ha pujado en ese país.
SELECT
  u.id,
  COALESCE(u.alias, '')::text AS alias,
  u.is_profile_private,
  u.created_at::timestamptz AS joined_at,
  (
    SELECT MIN(b.created_at)
    FROM bids b
    JOIN auctions a ON a.id = b.auction_id
    WHERE b.user_id = u.id AND b.is_valid IS NOT FALSE
      AND COALESCE(a.country_code, 'MX') = @country_code::text
  )::timestamptz AS first_bid_at
FROM users u
WHERE u.id = @bidder_id::int AND u.is_active IS NOT FALSE;

-- name: ListWins :many
-- Quién ganó sale de auctions y no de purchases: si la pieza desapareciera al
-- fallar un cobro, revelaría un dato privado. runner_up_cents 0 = nadie más pujó.
SELECT
  a.id AS auction_id,
  COALESCE(a.closes_at, a.ended_at AT TIME ZONE 'UTC')::timestamptz AS closed_at,
  COALESCE(a.final_price * 100, 0)::bigint AS amount_cents,
  COALESCE((
    SELECT MAX(b.bid_amount) * 100
    FROM bids b
    WHERE b.auction_id = a.id AND b.user_id <> a.winner_id AND b.is_valid IS NOT FALSE
  ), 0)::bigint AS runner_up_cents
FROM auctions a
WHERE a.winner_id = @bidder_id::int AND a.status = 'closed'
  AND COALESCE(a.country_code, 'MX') = @country_code::text
ORDER BY closed_at DESC, a.id DESC;

-- name: ListLostBids :many
WITH mine AS (
  SELECT auction_id, MAX(bid_amount) AS amount
  FROM bids
  WHERE user_id = @bidder_id::int AND is_valid IS NOT FALSE
  GROUP BY auction_id
)
SELECT
  a.id AS auction_id,
  COALESCE(a.closes_at, a.ended_at AT TIME ZONE 'UTC')::timestamptz AS closed_at,
  (mine.amount * 100)::bigint AS last_bid_cents,
  COALESCE(a.final_price * 100, 0)::bigint AS final_price_cents,
  w.id AS winner_id,
  COALESCE(w.alias, '')::text AS winner_alias
FROM mine
JOIN auctions a ON a.id = mine.auction_id
JOIN users w ON w.id = a.winner_id
WHERE a.status = 'closed' AND a.winner_id <> @bidder_id::int
  AND COALESCE(a.country_code, 'MX') = @country_code::text
ORDER BY closed_at DESC, a.id DESC;

-- name: GetBiddingStats :one
-- Cuenta cómo puja en subastas cerradas. Las reglas para llamarlo hábito están
-- en internal/profile. Parte de sus pujas y busca solo la anterior y la
-- siguiente de cada una: leer las subastas completas es mucho más lento.
WITH mine AS (
  SELECT
    b.id, b.auction_id, b.user_id, b.bid_amount, b.created_at,
    a.base_price, a.min_raise, a.winner_id,
    COALESCE(a.closes_at, a.ended_at AT TIME ZONE 'UTC') AS closed_at,
    LEAD(b.created_at) OVER (PARTITION BY b.auction_id ORDER BY b.id) AS own_next_at
  FROM bids b
  JOIN auctions a ON a.id = b.auction_id
  WHERE b.user_id = @bidder_id::int AND b.is_valid IS NOT FALSE
    AND a.status = 'closed' AND COALESCE(a.country_code, 'MX') = @country_code::text
), turns AS (
  SELECT
    mine.*,
    before.bid_amount AS previous_amount,
    mine.winner_id = mine.user_id AND after.user_id IS NULL AS won,
    -- NULL si nadie lo superó o si ya no volvió a pujar.
    CASE WHEN after.user_id <> mine.user_id
      THEN EXTRACT(EPOCH FROM mine.own_next_at - after.created_at) END AS reply_seconds
  FROM mine
  LEFT JOIN LATERAL (
    SELECT p.bid_amount FROM bids p
    WHERE p.auction_id = mine.auction_id AND p.id < mine.id AND p.is_valid IS NOT FALSE
    ORDER BY p.id DESC LIMIT 1
  ) before ON true
  LEFT JOIN LATERAL (
    SELECT n.user_id, n.created_at FROM bids n
    WHERE n.auction_id = mine.auction_id AND n.id > mine.id AND n.is_valid IS NOT FALSE
    ORDER BY n.id LIMIT 1
  ) after ON true
)
SELECT
  COUNT(*)::int AS bids,
  (COUNT(*) FILTER (WHERE bid_amount = COALESCE(previous_amount + min_raise, base_price)))::int AS minimum_bids,
  (COUNT(*) FILTER (WHERE won))::int AS wins,
  (COUNT(*) FILTER (WHERE won AND closed_at - created_at::timestamptz <= make_interval(secs => @final_window_seconds::float8)))::int AS late_wins,
  COUNT(reply_seconds)::int AS replies,
  COALESCE(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY reply_seconds::float8), 0)::float8 AS median_reply_seconds
FROM turns;

-- name: ListCrossings :many
WITH best AS (
  SELECT auction_id, user_id, MAX(bid_amount) AS amount
  FROM bids
  WHERE user_id IN (@viewer_id::int, @bidder_id::int) AND is_valid IS NOT FALSE
  GROUP BY auction_id, user_id
)
SELECT
  a.id AS auction_id,
  COALESCE(a.closes_at, a.ended_at AT TIME ZONE 'UTC')::timestamptz AS closed_at,
  (yours.amount * 100)::bigint AS your_bid_cents,
  (theirs.amount * 100)::bigint AS their_bid_cents
FROM auctions a
JOIN best yours ON yours.auction_id = a.id AND yours.user_id = @viewer_id::int
JOIN best theirs ON theirs.auction_id = a.id AND theirs.user_id = @bidder_id::int
WHERE a.status = 'closed' AND a.winner_id IN (@viewer_id::int, @bidder_id::int)
  AND COALESCE(a.country_code, 'MX') = @country_code::text
ORDER BY closed_at DESC, a.id DESC;

-- name: ListCollections :many
WITH won AS (
  SELECT a.id, a.winner_id, COALESCE(a.closes_at, a.ended_at AT TIME ZONE 'UTC') AS closed_at
  FROM auctions a
  WHERE a.status = 'closed' AND a.winner_id IS NOT NULL
    AND COALESCE(a.country_code, 'MX') = @country_code::text
)
SELECT
  u.id AS bidder_id,
  COALESCE(u.alias, '')::text AS alias,
  ARRAY_AGG(won.id ORDER BY won.closed_at DESC, won.id DESC)::int[] AS auction_ids
FROM won
JOIN users u ON u.id = won.winner_id
WHERE u.is_active IS NOT FALSE AND NOT u.is_profile_private
GROUP BY u.id
ORDER BY MAX(won.closed_at) DESC, u.id
LIMIT @max_rows::int;
