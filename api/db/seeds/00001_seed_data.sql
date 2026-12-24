-- +goose Up
-- +goose StatementBegin
-- =====================================================
-- Can You Buy Me - Seed Data (datos de ejemplo para desarrollo)
-- =====================================================
-- Se corre con goose -no-versioning (no cuenta como migración de schema).
-- Es re-ejecutable: limpia y recarga.

TRUNCATE purchases, payments, bids, audit_log, auctions, user_identities, users RESTART IDENTITY CASCADE;

-- USERS (sin contraseña: autenticación SOLO vía proveedores OAuth)
INSERT INTO users (email, name, stripe_customer_id, has_active_payment_method, is_active)
VALUES
    ('maria.gonzalez@example.com', 'María González', 'cus_example_maria', TRUE,  TRUE),
    ('juan.perez@example.com',     'Juan Pérez',     'cus_example_juan',  TRUE,  TRUE),
    ('ana.martinez@example.com',   'Ana Martínez',   'cus_example_ana',   TRUE,  TRUE),
    ('carlos.lopez@example.com',   'Carlos López',   NULL,                FALSE, TRUE),
    ('laura.sanchez@example.com',  'Laura Sánchez',  NULL,                FALSE, TRUE);

-- Más postores, para ver historiales completos. El id es su número de postor:
-- va escrito a mano para que haya de una, dos y tres cifras.
INSERT INTO users (id, email, name, alias, has_active_payment_method, is_active)
SELECT id, 'postor' || id || '@example.com', 'Postor de ejemplo ' || id, alias, TRUE, TRUE
FROM (VALUES
    (7,   'Jade_y_obsidiana_mex'), -- 20 caracteres, el máximo
    (12,  NULL),
    (19,  'azul_do_mar'),
    (31,  NULL),
    (45,  'talavera_fan'),
    (52,  NULL),
    (64,  NULL),
    (71,  'Pinata_mx'),
    (88,  'cobre88'),
    (97,  NULL),
    (112, NULL),
    (118, 'nopal_87'),
    (140, 'luna_de_barro'),
    (176, NULL),
    (203, NULL)
) AS bidder (id, alias);
-- Los usuarios que entren después siguen de aquí.
SELECT setval('users_id_seq', (SELECT MAX(id) FROM users));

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

-- BIDS. Cada historial se calcula hacia atrás desde la última puja (back = 0) y
-- siempre sale igual: termina en `final`, empieza en base_price y sube al menos
-- min_raise. `bidders` empieza con quien va ganando; nadie se supera a sí mismo.
-- Son más seguidas al final, y la última es 2 minutos antes del cierre o de ahora.
INSERT INTO bids (auction_id, user_id, bid_amount, created_at, is_valid)
SELECT a.id,
       lot.bidders[1 + turn.steps % cardinality(lot.bidders)],
       lot.final - a.min_raise * back
           - COALESCE(FLOOR(extra.amount * back / NULLIF(lot.total - 1, 0) / (a.min_raise / 2)) * (a.min_raise / 2), 0),
       COALESCE(a.ended_at, NOW()) - INTERVAL '2 minutes'
           - lot.spread * COALESCE(POWER(back::float / NULLIF(lot.total - 1, 0), 2.5), 0),
       TRUE
FROM (VALUES
    (1, 12, 2800.00, INTERVAL '46 hours',   ARRAY[31, 1, 45, 12, 2]),
    (2,  1, 1900.00, INTERVAL '46 hours',   ARRAY[2]),
    (3, 30, 6700.00, INTERVAL '46 hours',   ARRAY[3, 203, 71, 1, 64, 140, 97, 7, 52]),
    (4, 15, 3850.00, INTERVAL '46 hours',   ARRAY[140, 88, 1, 176, 31, 3]),
    (5, 40, 9400.00, INTERVAL '46 hours',   ARRAY[7, 112, 2, 118, 203, 19, 64, 88, 31, 1, 176, 45]),
    (6, 12, 2150.00, INTERVAL '46 hours',   ARRAY[118, 31, 64, 7, 52]),
    (7, 25, 5600.00, INTERVAL '50 minutes', ARRAY[52, 118, 7, 1, 203, 45, 64, 31, 88, 2, 140, 12, 97, 176]),
    (8, 15,  860.00, INTERVAL '50 minutes', ARRAY[19, 64, 31, 3, 112, 2, 71])
) AS lot (auction_id, total, final, spread, bidders)
JOIN auctions a ON a.id = lot.auction_id
CROSS JOIN LATERAL (SELECT lot.final - a.base_price - a.min_raise * (lot.total - 1) AS amount) AS extra
CROSS JOIN LATERAL generate_series(lot.total - 1, 0, -1) AS back
-- Cada paso avanza entre 1 y (postores - 1) lugares: nunca cae en el mismo.
CROSS JOIN LATERAL (
    SELECT COALESCE(SUM(1 + k * k % (cardinality(lot.bidders) - 1)), 0)::int AS steps
    FROM generate_series(1, back) AS k
) AS turn
ORDER BY a.id, back DESC;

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

-- PURCHASES: una por subasta ganada, en distintas etapas. 1 a 4 entregadas, 5 en
-- camino y 6 con el pago pendiente. A la 6 le falta la dirección.
INSERT INTO purchases (auction_id, user_id, country_code, amount, currency, won_at, payment_status, paid_at,
                       address, shipping_cost, tracking_number, shipped_at, estimated_delivery_at, delivered_at)
SELECT a.id, a.winner_id, a.country_code, a.final_price, a.currency, a.closes_at,
       CASE WHEN a.id = 6 THEN 'pending' ELSE 'paid' END,
       CASE WHEN a.id < 6 THEN a.closes_at + INTERVAL '1 day' END,
       CASE WHEN a.id < 6 THEN jsonb_build_object(
           'recipient', u.name, 'phone', '5500000000', 'street', 'Calle Durango 100, interior 4',
           'neighborhood', 'Roma Norte', 'postal_code', '06700', 'city', 'Cuauhtémoc',
           'state', 'Ciudad de México', 'references', '') END,
       CASE WHEN a.id < 6 THEN 220 END,
       CASE WHEN a.id < 6 THEN 'EJEMPLO-' || a.id END,
       CASE WHEN a.id < 6 THEN a.closes_at + INTERVAL '4 days' END,
       CASE WHEN a.id < 6 THEN a.closes_at + INTERVAL '9 days' END,
       CASE WHEN a.id < 5 THEN a.closes_at + INTERVAL '9 days' END
FROM auctions a
JOIN users u ON u.id = a.winner_id;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
TRUNCATE purchases, payments, bids, audit_log, auctions, user_identities, users RESTART IDENTITY CASCADE;
-- +goose StatementEnd
