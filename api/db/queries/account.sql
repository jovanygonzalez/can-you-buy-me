-- name: GetActiveUser :one
SELECT * FROM users
WHERE id = $1 AND is_active IS NOT FALSE;

-- name: SetUserAlias :execrows
UPDATE users
SET alias = $1, updated_at = CURRENT_TIMESTAMP
WHERE id = $2 AND is_active IS NOT FALSE;

-- name: SetProfileVisibility :execrows
UPDATE users
SET is_profile_private = @is_private, updated_at = CURRENT_TIMESTAMP
WHERE id = @id AND is_active IS NOT FALSE;

-- name: TakenAliases :many
-- De los candidatos (en minúsculas), los que ya usa alguien.
SELECT LOWER(alias)::text FROM users
WHERE LOWER(alias) = ANY(@aliases::text[]);

-- name: ListAddresses :many
SELECT * FROM addresses
WHERE user_id = $1
ORDER BY country_code;

-- name: SaveAddress :execrows
-- Sin filas = el usuario no existe o está desactivado.
INSERT INTO addresses (
  user_id, country_code, recipient, phone, street, neighborhood,
  postal_code, city, state, delivery_notes
)
SELECT u.id, @country_code, @recipient, @phone, @street, @neighborhood,
       @postal_code, @city, @state, @delivery_notes
FROM users u
WHERE u.id = @user_id AND u.is_active IS NOT FALSE
ON CONFLICT (user_id, country_code) DO UPDATE SET
  recipient = EXCLUDED.recipient,
  phone = EXCLUDED.phone,
  street = EXCLUDED.street,
  neighborhood = EXCLUDED.neighborhood,
  postal_code = EXCLUDED.postal_code,
  city = EXCLUDED.city,
  state = EXCLUDED.state,
  delivery_notes = EXCLUDED.delivery_notes,
  updated_at = CURRENT_TIMESTAMP;
