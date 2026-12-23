-- +goose Up
-- +goose StatementBegin
-- =====================================================
-- Can You Buy Me - Seed Data (datos de ejemplo para desarrollo)
-- =====================================================
-- Se corre con goose -no-versioning (no cuenta como migración de schema).
-- Es re-ejecutable: limpia y recarga.

TRUNCATE payments, bids, audit_log, auctions, user_identities, users RESTART IDENTITY CASCADE;

-- USERS (sin contraseña: autenticación SOLO vía proveedores OAuth)
INSERT INTO users (email, name, stripe_customer_id, has_active_payment_method, is_active)
VALUES
    ('maria.gonzalez@example.com', 'María González', 'cus_example_maria', TRUE,  TRUE),
    ('juan.perez@example.com',     'Juan Pérez',     'cus_example_juan',  TRUE,  TRUE),
    ('ana.martinez@example.com',   'Ana Martínez',   'cus_example_ana',   TRUE,  TRUE),
    ('carlos.lopez@example.com',   'Carlos López',   NULL,                FALSE, TRUE),
    ('laura.sanchez@example.com',  'Laura Sánchez',  NULL,                FALSE, TRUE);

-- USER_IDENTITIES (cómo inicia sesión cada usuario; provider_user_id = 'sub' de ejemplo)
-- Ana tiene DOS identidades vinculadas (Google + Apple) al mismo usuario.
INSERT INTO user_identities (user_id, provider, provider_user_id, email_at_provider)
SELECT u.id, 'google', 'google-sub-maria', u.email FROM users u WHERE u.email = 'maria.gonzalez@example.com';
INSERT INTO user_identities (user_id, provider, provider_user_id, email_at_provider)
SELECT u.id, 'google', 'google-sub-juan',  u.email FROM users u WHERE u.email = 'juan.perez@example.com';
INSERT INTO user_identities (user_id, provider, provider_user_id, email_at_provider)
SELECT u.id, 'google', 'google-sub-ana',   u.email FROM users u WHERE u.email = 'ana.martinez@example.com';
INSERT INTO user_identities (user_id, provider, provider_user_id, email_at_provider)
SELECT u.id, 'apple',  'apple-sub-ana',    'relay-ana@privaterelay.appleid.com' FROM users u WHERE u.email = 'ana.martinez@example.com';
INSERT INTO user_identities (user_id, provider, provider_user_id, email_at_provider)
SELECT u.id, 'apple',  'apple-sub-carlos', u.email FROM users u WHERE u.email = 'carlos.lopez@example.com';
INSERT INTO user_identities (user_id, provider, provider_user_id, email_at_provider)
SELECT u.id, 'google', 'google-sub-laura', u.email FROM users u WHERE u.email = 'laura.sanchez@example.com';

-- AUCTIONS: las mismas piezas que muestra /web, con el mismo id. El texto y las
-- fotos no van aquí. closes_at NULL = no se ha abierto.
INSERT INTO auctions (id, internal_name, base_price, min_raise, currency, country_code, status, scheduled_at, started_at, closes_at, ended_at)
SELECT id, name, base_price, 100, 'MXN', 'MX', 'closed',
       closed_at - INTERVAL '2 days', closed_at - INTERVAL '2 days', closed_at, closed_at
FROM (VALUES
    (1, 'Casco abierto para moto',   1500.00, TIMESTAMPTZ '2026-11-02 21:00-06'),
    (2, 'Máscara de luchador',       1000.00, TIMESTAMPTZ '2026-11-09 21:00-06'),
    (3, 'Tapete de lana con grecas', 3000.00, TIMESTAMPTZ '2026-11-16 21:00-06'),
    (4, 'Jarrón de barro negro',     2000.00, TIMESTAMPTZ '2026-11-23 21:00-06'),
    (5, 'Volcán al atardecer',       4000.00, TIMESTAMPTZ '2026-11-30 21:00-06'),
    (6, 'Plato de talavera azul',    1000.00, TIMESTAMPTZ '2026-12-07 21:04-06')
) AS lot (id, name, base_price, closed_at);

INSERT INTO auctions (id, internal_name, base_price, min_raise, currency, country_code, status, scheduled_at, started_at, closes_at)
VALUES
    (7, 'Máscara de estilo maya', 3000.00, 100.00, 'MXN', 'MX', 'active', NOW() - INTERVAL '1 hour', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '2 hours'),
    (8, 'Vaso de barro preto',     640.00,  10.00, 'BRL', 'BR', 'active', NOW() - INTERVAL '1 hour', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '3 hours'),
    -- Para probar /admin/open-auction; todavía no tiene página.
    (9, 'Pieza de prueba',        1000.00, 100.00, 'MXN', 'MX', 'draft',  NOW() + INTERVAL '1 day',  NULL,                      NULL);

-- BIDS, en orden de llegada. `ago` cuenta desde el cierre o, si sigue abierta, desde ahora.
INSERT INTO bids (auction_id, user_id, bid_amount, created_at, is_valid)
SELECT a.id, u.id, b.amount, COALESCE(a.ended_at, NOW()) - b.ago, TRUE
FROM (VALUES
    (1, 'juan.perez',     1500.00, INTERVAL '40 minutes'),
    (1, 'maria.gonzalez', 2800.00, INTERVAL '2 minutes'),
    (2, 'ana.martinez',   1000.00, INTERVAL '40 minutes'),
    (2, 'juan.perez',     1900.00, INTERVAL '2 minutes'),
    (3, 'maria.gonzalez', 3000.00, INTERVAL '40 minutes'),
    (3, 'ana.martinez',   6700.00, INTERVAL '2 minutes'),
    (4, 'ana.martinez',   2000.00, INTERVAL '40 minutes'),
    (4, 'maria.gonzalez', 3850.00, INTERVAL '2 minutes'),
    (5, 'maria.gonzalez', 4000.00, INTERVAL '40 minutes'),
    (5, 'juan.perez',     9400.00, INTERVAL '2 minutes'),
    (6, 'juan.perez',     1000.00, INTERVAL '40 minutes'),
    (6, 'ana.martinez',   2150.00, INTERVAL '2 minutes'),
    (7, 'maria.gonzalez', 3000.00, INTERVAL '50 minutes'),
    (7, 'juan.perez',     3200.00, INTERVAL '30 minutes'),
    (7, 'maria.gonzalez', 3700.00, INTERVAL '10 minutes'),
    (8, 'ana.martinez',    640.00, INTERVAL '45 minutes'),
    (8, 'juan.perez',      700.00, INTERVAL '15 minutes')
) AS b (auction_id, bidder, amount, ago)
JOIN auctions a ON a.id = b.auction_id
JOIN users u ON u.email = b.bidder || '@example.com'
ORDER BY a.id, b.amount;

-- Precio, líder y ganador salen de las pujas. version: apertura + pujas + cierre.
UPDATE auctions a
SET current_highest_bid = top.bid_amount,
    highest_bidder_id = top.user_id,
    final_price = CASE WHEN a.status = 'closed' THEN top.bid_amount END,
    winner_id = CASE WHEN a.status = 'closed' THEN top.user_id END,
    version = top.bid_count + CASE WHEN a.status = 'closed' THEN 2 ELSE 1 END
FROM (
    SELECT DISTINCT ON (auction_id) auction_id, user_id, bid_amount,
           COUNT(*) OVER (PARTITION BY auction_id) AS bid_count
    FROM bids
    ORDER BY auction_id, bid_amount DESC, id
) AS top
WHERE top.auction_id = a.id;

-- PAYMENTS: solo se cobra lo ya ganado. El último sigue pendiente.
INSERT INTO payments (user_id, auction_id, stripe_payment_intent_id, amount, currency, status, is_manual, created_at)
SELECT winner_id, id, 'pi_example_' || id, final_price, currency,
       CASE WHEN id = 6 THEN 'pending' ELSE 'succeeded' END, TRUE, ended_at + INTERVAL '1 day'
FROM auctions
WHERE winner_id IS NOT NULL;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
TRUNCATE payments, bids, audit_log, auctions, user_identities, users RESTART IDENTITY CASCADE;
-- +goose StatementEnd
