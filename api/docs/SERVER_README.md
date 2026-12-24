# Can You Buy Me - Go Server

Servidor gRPC-Web para la plataforma de subastas en tiempo real.

## Requisitos

- **Go 1.22+**
- **protoc** (protobuf compiler)
- **sqlc** (SQL code generator)
- **Docker** (para PostgreSQL y NATS locales)

## Instalación

### 1. Instalar herramientas

#### Protobuf
```bash
# En Windows (usando Go)
go install google.golang.org/protobuf/cmd/protoc-gen-go@latest
go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@latest

# O descargarlo desde: https://github.com/protocolbuffers/protobuf/releases
```

#### SQLC (SQL Code Generator)
```bash
go install github.com/sqlc-dev/sqlc/cmd/sqlc@latest
sqlc version
```

### 2. Descargar dependencias

```bash
go mod download
go mod tidy
```

## Compilación

### Generar código desde protos

```bash
make proto
# O manualmente:
# protoc --go_out=. --go-grpc_out=. proto/v1/*.proto
```

### Compilar el servidor

```bash
make build
# Genera: bin/server
```

## Ejecución

### Opción 1: Ejecutar localmente (con Docker)

```bash
# Terminal 1: Iniciar servicios Docker
make docker-up

# Terminal 2: Aplicar migraciones de BD
make db-up

# Terminal 3: Cargar datos de ejemplo (opcional)
make db-seed

# Terminal 4: Ejecutar el servidor
make run
```

El servidor estará disponible en:
- **gRPC:** `localhost:50051`
- **gRPC-Web (HTTP):** `localhost:8070`
- **Health Check:** `curl http://localhost:8070/health`

### Opción 2: Ejecutar el binario compilado

```bash
make build
./bin/server
```

## Estructura del Proyecto

```
/cmd/server/
  └── main.go              # Punto de entrada del servidor

/internal/
  ├── grpc/
  │   └── server.go        # Servidor gRPC + gRPC-Web (sin Envoy)
  ├── handlers/
  │   ├── health.go        # HealthService
  │   ├── auth.go          # AuthService (LoginWithProvider)
  │   ├── account.go       # AccountService (alias y direcciones)
  │   └── payment.go       # PaymentService (InitializeStripePayment)
  ├── middleware/
  │   └── auth.go          # Interceptor JWT
  ├── security/
  │   └── jwt.go           # JWTManager (HS256, 24h)
  ├── database/
  │   └── database.go      # pgxpool + ping al arranque
  ├── payment/
  │   └── stripe.go        # Cliente Stripe (Customer, SetupIntent)
  └── webhook/
      └── stripe.go        # Handler HTTP /webhooks/stripe

/db/
  ├── migrations/          # Migraciones goose (versionadas)
  ├── seeds/               # Datos de ejemplo (goose -no-versioning)
  ├── queries/             # *.sql fuente para sqlc
  └── sqlc/                # (generado por sqlc)

/proto/v1/
  ├── health.proto
  ├── auth.proto           # Auth (proveedores OAuth)
  ├── auction.proto        # Auction (pujas) ✓
  ├── account.proto        # Account (alias y direcciones)
  └── payment.proto        # Payment (Stripe Setup Intent)

/pkg/gen/
  └── (generado automáticamente desde los .proto)

/api/
  └── containers/          # Dockerfile y docker-compose
```

## Servicios gRPC

### HealthService
- `Ping(PingRequest) -> PingResponse` - Verificar que el servidor está vivo
- `Check(HealthCheckRequest) -> HealthCheckResponse` - Verificar salud del servidor

### AuthService ✓
- `LoginWithProvider(LoginWithProviderRequest) -> LoginResponse` — cambia el `id_token` de Google por un JWT propio (ver `AUTH_IMPLEMENTATION.md`)

### PaymentService ✓
- `InitializeStripePayment(InitializeStripePaymentRequest) -> InitializeStripePaymentResponse`
- Webhook HTTP: `POST /webhooks/stripe` (setup_intent.succeeded)

### AuctionService ✓
- `GetAuction(GetAuctionRequest) -> Auction` — estado actual; no requiere sesión
- `ListAuctions(ListAuctionsRequest) -> ListAuctionsResponse` — no requiere sesión
- `PlaceBid(PlaceBidRequest) -> PlaceBidResponse` — valida y guarda en una transacción de Postgres
- Reglas, reloj y cierre automático: `internal/auction` (ver `ARCHITECTURE.md`)
- Tiempo real: los navegadores se suscriben a `auction.<id>.state` por WebSocket (`:8443`)

### AccountService ✓
Requiere sesión. Salvo `SuggestAliases`, todos devuelven la cuenta completa.
- `GetAccount(GetAccountRequest) -> Account` — número de postor, alias, direcciones y si el perfil es privado
- `SetAlias(SetAliasRequest) -> Account` — nombre público en las pujas; vacío vuelve al número
- `SetProfileVisibility(SetProfileVisibilityRequest) -> Account` — perfil público o privado, en todos los países
- `SuggestAliases(SuggestAliasesRequest) -> SuggestAliasesResponse` — 4 alias al azar que nadie usa
- `SaveAddress(SaveAddressRequest) -> Account` — crea o reemplaza la dirección de un país (MX o BR)

### ProfileService ✓
Perfil público de un postor (`/postor`). Cada petición es de un país (`MX` o `BR`) y solo usa subastas cerradas. Nunca devuelve nombre real, correo, ciudad ni total gastado.
- `GetProfile(GetProfileRequest) -> Profile` — piezas ganadas, pujas perdidas y hábitos; no requiere sesión. Si es privado, solo su dueño (por el JWT) lo recibe completo
- `GetHeadToHead(GetHeadToHeadRequest) -> GetHeadToHeadResponse` — piezas por las que pujaron tú y esa persona; requiere sesión. Vacío si su perfil es privado
- `ListCollections(ListCollectionsRequest) -> ListCollectionsResponse` — quienes han ganado piezas, sin los perfiles privados; no requiere sesión
- Cuándo se muestra un hábito: `internal/profile/habits.go`

### Operación manual (HTTP)
Requiere `ADMIN_TOKEN` en `.env`; sin él, los endpoints no existen.

```bash
curl -X POST localhost:8070/admin/open-auction -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{"auction_id": 3, "closes_at": "2026-12-24T21:00:00-06:00"}'
curl -X POST localhost:8070/admin/extend-auction -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{"auction_id": 3, "minutes": 10}'
curl -X POST localhost:8070/admin/close-auction -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{"auction_id": 3}'
```

## Probar el servidor

### Con HTTP/Health Check
```bash
curl http://localhost:8070/health
```

### Con grpcurl (herramienta gRPC)
```bash
# Instalar grpcurl
go install github.com/fullstorydev/grpcurl/cmd/grpcurl@latest

# Listar servicios disponibles
grpcurl -plaintext localhost:50051 list

# Probar Ping
grpcurl -plaintext localhost:50051 health.v1.HealthService/Ping
```

### Con el frontend web (Astro + React)
El frontend (`web/`) se conecta vía gRPC-Web a `http://localhost:8070`.

## Variables de Entorno

Ver `.env.example` para la lista completa. Configurar antes de ejecutar:

```bash
cp .env.example .env
# Editar .env con tus valores
```

### Principales para desarrollo:
- `GRPC_PORT=50051` - Puerto del servidor gRPC
- `HTTP_PORT=8070` - Puerto del servidor HTTP (gRPC-Web)
- `DB_HOST=localhost`
- `DB_PORT=5435`
- `NATS_URL=nats://backend:dev@localhost:4222`
- `GOOGLE_CLIENT_ID=` - Sin él nadie puede entrar con Google
- `APPLE_CLIENT_ID=` - Sin él nadie puede entrar con Apple
- `ADMIN_TOKEN=` - Activa `/admin/*`

## Tecnología Usada

### Sin Envoy
Este servidor usa `github.com/improbable-eng/grpc-web` que envuelve directamente el servidor gRPC estándar de Go. **No requiere Envoy proxy**.

```
Web Client (React)
        ↓ (HTTP/1.1 + gRPC-Web headers)
    gRPC-Web Handler (improbable-eng/grpc-web)
        ↓
    gRPC Server (google.golang.org/grpc)
        ↓
    Handlers (Auth, Auction, Health, etc)
```

### Stack
- **gRPC:** Comunicación eficiente en bajo latency
- **gRPC-Web:** Acceso desde navegador (HTTP/1.1)
- **PostgreSQL:** Base de datos principal
- **NATS Core:** Avisos en vivo a los navegadores

## Próximos Pasos (MVP)

1. ✅ Estructura básica con Health Check
2. ✅ Conectar a PostgreSQL (pgx/v5 + sqlc, ping al arranque)
3. ✅ AuthService con Google (OAuth) + JWT
4. ✅ Integración con Stripe Setup Intents (PaymentService + webhook)
5. ✅ Motor de pujas en Postgres, con cierre automático de 2 minutos
6. ✅ Endpoints admin para abrir, extender y cerrar
7. ✅ Avisos en vivo por NATS Core; los navegadores solo pueden escuchar
8. ⏳ Cliente NATS en React sobre WebSocket (suscripción a pujas)
9. ⏳ Exigir tarjeta para pujar (el webhook de Stripe aún no actualiza la base)
10. ⏳ Entrar con Apple y conectar `/login` al backend
11. ⏳ NATS en producción: TLS y contraseña propia

## Notas de Desarrollo

- **Logging:** Usa `log/slog` (logger estándar de Go 1.21+)
- **Graceful Shutdown:** El servidor detiene los servicios en orden al recibir SIGINT/SIGTERM
- **Reflection:** Habilitada para `grpcurl` y herramientas similares
- **Máximo tamaño de mensaje:** 10 MiB (para soportar payloads grandes en futuro)

## Troubleshooting

### Error: "protoc not found"
```bash
# Instalar protoc globalmente desde:
# https://github.com/protocolbuffers/protobuf/releases

# O en Windows con Chocolatey:
choco install protoc
```

### Error: "Failed to connect to database"
```bash
# Verificar que Docker está corriendo
make docker-up

# Ver logs de PostgreSQL
make docker-logs
```

### Error: "Address already in use"
```bash
# Cambiar puertos en .env
# O matar el proceso en el puerto:
# Windows: netstat -ano | findstr :8070
# Linux: lsof -i :8070
```
