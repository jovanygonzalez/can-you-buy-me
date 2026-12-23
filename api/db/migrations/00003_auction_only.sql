-- +goose Up
-- +goose StatementBegin
-- El texto y las fotos de cada pieza viven en el repositorio y se publican con
-- un despliegue. Aquí queda solo la subasta; el id une ambas partes.
ALTER TABLE auctions RENAME COLUMN title TO internal_name;
COMMENT ON COLUMN auctions.internal_name IS 'Para reconocer la pieza al operar; no se muestra al público';

ALTER TABLE auctions
  DROP COLUMN subtitle,
  DROP COLUMN description,
  DROP COLUMN category,
  DROP COLUMN image_urls,
  DROP COLUMN thumbnail_url,
  DROP COLUMN sku,
  DROP COLUMN condition,
  DROP COLUMN authentication_status,
  DROP COLUMN is_featured,
  -- El id se escribe a mano: es el de /drops/<id>. Olvidarlo debe dar error.
  ALTER COLUMN id DROP DEFAULT;

DROP SEQUENCE auctions_id_seq;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
-- Los textos borrados no se recuperan.
CREATE SEQUENCE auctions_id_seq AS integer OWNED BY auctions.id;
SELECT setval('auctions_id_seq', COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM auctions;

ALTER TABLE auctions
  ALTER COLUMN id SET DEFAULT nextval('auctions_id_seq'),
  ADD COLUMN subtitle VARCHAR(255),
  ADD COLUMN description TEXT,
  ADD COLUMN category VARCHAR(100),
  ADD COLUMN image_urls TEXT,
  ADD COLUMN thumbnail_url VARCHAR(500),
  ADD COLUMN sku VARCHAR(100) UNIQUE,
  ADD COLUMN condition VARCHAR(50),
  ADD COLUMN authentication_status VARCHAR(100),
  ADD COLUMN is_featured BOOLEAN DEFAULT FALSE;
CREATE INDEX idx_auctions_category ON auctions(category);

COMMENT ON COLUMN auctions.internal_name IS NULL;
ALTER TABLE auctions RENAME COLUMN internal_name TO title;
-- +goose StatementEnd
