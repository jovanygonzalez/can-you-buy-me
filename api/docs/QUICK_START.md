# Quick Start

Guía rápida para arrancar el servidor y entrar con Google.

## En Orden

### 1. Instalar herramientas (si no lo hiciste)
```bash
# Protoc
go install google.golang.org/protobuf/cmd/protoc-gen-go@latest
go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@latest

# SQLC
go install github.com/sqlc-dev/sqlc/cmd/sqlc@latest
```

### 2. Descargar dependencias
```bash
go mod download
go mod tidy
```

### 3. Generar código
```bash
# Generar protos
make proto

# Generar sqlc
make sqlc

# Verificar que existendos archivos
ls pkg/gen/auth/v1/          # Debe tener auth.pb.go y auth_grpc.pb.go
ls db/sqlc/                  # Debe tener users.sql.go, models.go, db.go
```

### 4. Configurar
```bash
cp .env.example .env
```

Llenar `JWT_SECRET`, `GOOGLE_CLIENT_ID` y, si ya existe, `APPLE_CLIENT_ID`. Cómo obtenerlos: `AUTH_IMPLEMENTATION.md`.

### 5. Compilar
```bash
make build

# Si hay errores, revisar que db/sqlc/ tiene archivos generados
ls db/sqlc/*.go
```

### 6. Ejecutar
```bash
# Terminal 1: Docker
make docker-up
make db-up

# Terminal 2: Servidor
make run

# Deberías ver:
# INFO Starting Can You Buy Me API Server...
# INFO Database connection established
# INFO gRPC server listening port=50051
# INFO HTTP/gRPC-Web server listening port=8070
```

### 7. Probar

Ver una subasta no requiere sesión:
```bash
grpcurl -plaintext -d '{"auction_id": 1}' \
  localhost:50051 auction.v1.AuctionService/GetAuction
```

Entrar, con un `id_token` de Google:
```bash
grpcurl -plaintext \
  -d '{"provider": "google", "id_token": "<id_token de Google>"}' \
  localhost:50051 auth.v1.AuthService/LoginWithProvider
```

Respuesta esperada:
```json
{
  "jwtToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "userId": 1,
  "email": "test@example.com",
  "isNewUser": true
}
```

## Troubleshooting

### "db.New undefined"
Necesitas generar sqlc:
```bash
make sqlc
ls db/sqlc/db.go
```

### "code = Unavailable"
El servidor no compiló o no arrancó. Revisa la salida de `make run`.

### `provider "google" is not supported`
Falta `GOOGLE_CLIENT_ID` en `.env`. Agrégalo y reinicia el servidor.

### "invalid id_token"
Venció (dura una hora) o se emitió para otro Client ID. Debe ser el mismo en `api/.env` y `web/.env`.

### `relation "user_identities" does not exist`
La base se creó antes de cambiar a OAuth. Recréala; **borra los datos que tenga**:
```bash
make db-reset
make db-up
make db-seed
```

### Error compilando
```bash
# Limpia y regenera todo
rm -rf db/sqlc pkg/gen
make proto
make sqlc
make build
```

## Verificación Final

✅ `db/sqlc/db.go` existe
✅ `db/sqlc/users.sql.go` existe
✅ `pkg/gen/auth/v1/auth_grpc.pb.go` existe
✅ `cmd/server/main.go` tiene `RegisterAuthServiceServer`
✅ Servidor compila sin errores
✅ Servidor conecta a PostgreSQL
✅ `GetAuction` responde
✅ `LoginWithProvider` devuelve un JWT

## Próximos Pasos

1. **Frontend** - Conectar `/drops/[id]` a `AuctionService` y a NATS
2. **Tarjeta obligatoria** - Marcar `has_active_payment_method` desde el webhook de Stripe y exigirla en `PlaceBid`

Ver `AUTH_IMPLEMENTATION.md` para detalles.
