# Arquitectura del Servidor Go

## Diagrama General

```
┌─────────────────────────────────────────────────────────────┐
│                   FRONTEND (Astro + React)                  │
│                    http://localhost:4321                    │
└────────────────────────────┬────────────────────────────────┘
                             │
                  gRPC-Web (HTTP/1.1)
                 (improbable-eng/grpc-web)
                             │
                             ▼
        ┌────────────────────────────────────────┐
        │    HTTP Server (go/net http)           │
        │    localhost:8070                      │
        ├────────────────────────────────────────┤
        │ /health                    (HTTP GET)  │
        │ /webhooks/stripe           (HTTP POST) │
        │ /                          (gRPC-Web)  │
        └────────────────────────────┬───────────┘
                                     │
                         ┌───────────┴───────────┐
                         │                       │
                         ▼                       ▼
            ┌─────────────────────┐  ┌──────────────────────┐
            │  gRPC Server        │  │  HTTP Handlers       │
            │  localhost:50051    │  │  /health             │
            ├─────────────────────┤  │  /webhooks/stripe    │
            │ HealthService    ✓  │  └──────────────────────┘
            │ AuthService      ✓  │
            │ PaymentService   ✓  │
            │ AuctionService   ✓  │
            │ AccountService   ✓  │
            └─────────┬───────────┘
                      │
         ┌────────────┴────────────┐
         │                         │
         ▼                         ▼
    ┌──────────┐             ┌───────────┐
    │ Postgres │             │ NATS Core │
    │ (decide) │             │  (avisa)  │
    │  :5435   │             │   :4222   │
    └──────────┘             └───────────┘
```

## Motor de pujas

**Regla:** una puja en los últimos 2 minutos regresa el reloj a 2:00. La subasta cierra cuando pasan 2 minutos sin pujas.

```
PlaceBid (gRPC-Web)
  │
  ├─ Fila por subasta en Go: una conexión por subasta como máximo.
  │  Rechaza sin tocar la base los montos ya superados.
  │
  ├─ Transacción en Postgres
  │    1. Bloquea la fila de la subasta (FOR UPDATE)
  │    2. Lee la hora DESPUÉS del bloqueo (clock_timestamp)
  │    3. Valida que siga abierta y que alcance el mínimo
  │    4. Guarda la puja, el nuevo precio, closes_at y version
  │
  └─ Después del commit: publica auction.<id>.state en NATS
```

- **Postgres es la única autoridad.** El precio en memoria solo sirve para rechazar.
- **Mínimo:** `base_price` para la primera puja; después, precio actual + `min_raise`.
- **Reintentos:** repetir la puja con la que ya vas ganando responde éxito sin duplicarla.
- **Cierre** (`internal/auction/closer.go`): revisa cada segundo, declara al ganador y lo registra en `audit_log`. Pasada `closes_at` ninguna puja entra, aunque el cierre tarde en correr.
- **Caídas:** al arrancar, o tras 10 s sin alcanzar la base, lo que estaba por cerrar recibe 2 minutos completos.
- **Varios países:** cada subasta tiene su fila, su moneda y su `country_code`. Una muy peleada no frena a las demás.

**Límite conocido:** está pensado para una instancia de Go. Con varias, las pujas siguen siendo correctas, pero cada arranque puede dar 2 minutos extra a una subasta por cerrar.

### Resultados de carga

Medidos el 2026-12-23 en una laptop (Ryzen 7 7435HS, Windows, Docker Desktop), con el generador de carga en la misma máquina:

| Escenario | p50 | p95 | Máx. |
|---|---|---|---|
| 1,000 pujas iguales a la vez | 56 ms | 72 ms | 76 ms |
| 200 intentos/s en una subasta, 60 s | 5.8 ms | 8.5 ms | 69 ms |
| 200 intentos/s en cada una de 4 subastas, 20 s | 4.9 ms | 7.9 ms | 14 ms |
| Lo anterior con 2,000 espectadores, 15 s | 9 ms | 21 ms | 88 ms |

En el último, desde que alguien puja hasta que lo ve un espectador: p50 78 ms, p95 134 ms. Sin errores ni inconsistencias. Cerca de la mitad de los intentos se rechazó porque otra persona ya había ofrecido ese monto; así que una subasta aceptó unas 100 pujas por segundo.

Con 2,000 personas pidiendo a la vez un historial de 500 pujas: p50 764 ms, p95 1.2 s, máx. 1.3 s.

Falta medir en AWS, sobre todo con decenas de miles de espectadores. Cómo repetirlo: `SETUP.md`.

## Componentes Principales

### 1. HTTP Server (go/net/http)
- **Puerto:** 8070
- **Responsabilidades:**
  - Servir gRPC-Web (sin Envoy)
  - Health check endpoint (/health)
- **Dependencias:** `github.com/improbable-eng/grpc-web`

```go
// Envuelve el gRPC server
grpcWebHandler := grpcweb.WrapServer(grpcServer)
httpMux.Handle("/", grpcWebHandler)
```

### 2. gRPC Server
- **Puerto:** 50051
- **Responsabilidades:**
  - Servir RPCs para gRPC-Web y gRPC nativo
  - Reflection (grpcurl, debugging)
- **Máximo tamaño de mensaje:** 10 MiB

### 3. Handlers (RPCs)

#### HealthService
```protobuf
service HealthService {
  rpc Ping(PingRequest) returns (PingResponse);
  rpc Check(HealthCheckRequest) returns (HealthCheckResponse);
}
```

Implementado en: `internal/handlers/health.go`

#### AuthService ✓ (implementado)
```protobuf
service AuthService {
  rpc LoginWithProvider(LoginWithProviderRequest) returns (LoginResponse);
}
```

Implementado en: `internal/handlers/auth.go`
- Solo proveedores OAuth, sin contraseñas. Google y Apple
- Valida el `id_token` (`internal/auth/verifier.go`) y busca, vincula o crea al usuario
- JWT HS256, 24h, issuer `auction-api` (`internal/security/jwt.go`)
- Detalle en `AUTH_IMPLEMENTATION.md`

#### PaymentService ✓ (implementado)
```protobuf
service PaymentService {
  rpc InitializeStripePayment(InitializeStripePaymentRequest) returns (InitializeStripePaymentResponse);
}
```

Implementado en: `internal/handlers/payment.go`
- Crea (idempotente) un Stripe Customer y un Setup Intent
- Retorna `client_secret` para que el frontend confirme la tarjeta con Stripe.js
- Solo se registra si `STRIPE_API_KEY` está configurada (degradación elegante)

#### Webhook de Stripe ✓ (implementado, HTTP no gRPC)
`POST /webhooks/stripe` — `internal/webhook/stripe.go`
- Verifica firma `Stripe-Signature` con `webhook.ConstructEvent()`
- Maneja `setup_intent.succeeded` / `setup_intent.setup_failed`
- MVP Fase 1: solo loggea. Fase 2: actualizará `has_active_payment_method` en BD.

#### Middleware de autenticación ✓
`internal/middleware/auth.go` — `UnaryServerInterceptor` que valida el JWT
en todos los RPC salvo los públicos (LoginWithProvider, GetAuction, ListAuctions, ListBids, ListCollections, Health Ping/Check) e
inyecta `user_id`/`email` en el `context`. En `GetProfile` la sesión es opcional: sin un token válido responde como a un visitante.

#### AuctionService ✓ (implementado)
```protobuf
service AuctionService {
  rpc GetAuction(GetAuctionRequest) returns (Auction);
  rpc ListAuctions(ListAuctionsRequest) returns (ListAuctionsResponse);
  rpc ListBids(ListBidsRequest) returns (ListBidsResponse);
  rpc PlaceBid(PlaceBidRequest) returns (PlaceBidResponse);
}
```

Implementado en: `internal/handlers/auction.go`
- **PlaceBid**: traduce entre gRPC y `internal/auction` (ver "Motor de pujas").
- **GetAuction** y **ListAuctions**: estado desde Postgres, públicos. Incluyen
  `closes_at`, la hora del servidor y `version`.
- **ListBids**: las últimas 500 pujas, de la más reciente a la primera. Público: solo
  número y alias, nunca nombre ni correo. Omite las invalidadas (`is_valid = false`). Al
  corregir un precio a mano, invalida también la puja equivocada.

#### AccountService ✓ (implementado)
```protobuf
service AccountService {
  rpc GetAccount(GetAccountRequest) returns (Account);
  rpc SetAlias(SetAliasRequest) returns (Account);
  rpc SetProfileVisibility(SetProfileVisibilityRequest) returns (Account);
  rpc SuggestAliases(SuggestAliasesRequest) returns (SuggestAliasesResponse);
  rpc SaveAddress(SaveAddressRequest) returns (Account);
}
```

Implementado en: `internal/handlers/account.go`; reglas en `internal/account/rules.go`
- Todos exigen sesión. Salvo `SuggestAliases`, devuelven la cuenta completa.
- **Alias**: único sin distinguir mayúsculas; lo decide un índice de Postgres. Vacío =
  puja con su número (`bidder_number`, el id del usuario). En uso o reservado:
  `ALREADY_EXISTS`.
- **Perfil privado** (`users.is_profile_private`, público por defecto): `GetProfile` solo
  entrega el perfil completo a su dueño. No oculta sus pujas ni lo que ganó en cada subasta.
- **Sugerencias**: palabras en español combinadas al azar (`jade_verde`, `obsidiana_7`; listas
  en `internal/account/suggest.go`). Se devuelven 4 libres, sin apartarlas.
- **Dirección**: una por país (MX y BR). Guardar reemplaza la de ese país. Un campo
  inválido da `INVALID_ARGUMENT` y el mensaje lo nombra.
- **Pendiente**: `PlaceBid` todavía no exige dirección en Brasil.

## Integración con Servicios Externos

### PostgreSQL ✓ (implementado)
```go
// internal/database/database.go — pgxpool + ping de conectividad al arranque
dbConn, err := database.New()   // lee DB_* de env, hace pool.Ping()
queries := db.New(dbConn)       // queries type-safe generadas por sqlc (pgx/v5)
```
Driver: `github.com/jackc/pgx/v5` (NO `lib/pq`). Queries generadas por sqlc en `db/sqlc/`.

### NATS Core ✓ (implementado — avisos en vivo)
- Solo transmite: si se cae, las pujas siguen y la conexión se reintenta sola.
- Tema `auction.<id>.state` con el estado completo (`StateEvent` en
  `internal/messaging/nats.go`), incluido el alias de quien va ganando. Se repite cada 5 s para recuperar avisos perdidos.
- Los navegadores se conectan por WebSocket (`:8443`) sin credenciales y solo
  pueden suscribirse. El backend usa el usuario `backend`.
- **Pendiente para producción**: TLS y otra contraseña.

### Stripe ✓ (implementado — Setup Intents)
```go
// internal/payment/stripe.go — verifica la API key al arranque (account.Get)
// PaymentService.InitializeStripePayment → Customer + SetupIntent (off_session)
// internal/webhook/stripe.go → recibe setup_intent.succeeded vía webhook
```
Charging manual desde el dashboard de Stripe en el MVP (no se automatiza).

## Estructura de Archivos

```
cmd/server/
  └── main.go                    # Entry point + setup

internal/
  ├── auth/
  │   └── verifier.go            # Valida el id_token de cada proveedor OAuth
  ├── grpc/
  │   └── server.go              # gRPC server factory + gRPC-Web (sin Envoy)
  ├── handlers/
  │   ├── health.go              # HealthService ✓
  │   ├── auth.go                # AuthService ✓ (LoginWithProvider)
  │   ├── payment.go             # PaymentService ✓ (InitializeStripePayment)
  │   ├── auction.go             # AuctionService ✓ (traduce a internal/auction)
  │   ├── account.go             # AccountService ✓ (alias y direcciones)
  │   └── admin.go               # /admin/* ✓ (abrir, extender, cerrar)
  ├── account/
  │   └── rules.go               # Formato del alias y de la dirección por país
  ├── auction/
  │   ├── rules.go               # Mínimos, reloj de 2 minutos, dinero en centavos
  │   ├── gate.go                # Fila por subasta
  │   ├── service.go             # Transacciones del motor
  │   └── closer.go              # Cierre automático y protección ante caídas
  ├── messaging/
  │   └── nats.go                # Avisos por NATS Core
  ├── middleware/
  │   └── auth.go                # Interceptor JWT (rutas públicas + context)
  ├── security/
  │   └── jwt.go                 # JWTManager (HS256, 24h)
  ├── database/
  │   └── database.go            # pgxpool + ping al arranque
  ├── payment/
  │   └── stripe.go              # Cliente Stripe (Customer, SetupIntent)
  └── webhook/
      └── stripe.go              # Handler HTTP /webhooks/stripe

db/                               # sqlc
  ├── queries/                   # *.sql (fuente de queries)
  │   ├── users.sql
  │   ├── account.sql
  │   ├── auctions.sql
  │   └── bids.sql
  └── sqlc/                      # (Generado: New(), Queries, structs)

proto/v1/
  ├── health.proto
  ├── auth.proto
  ├── auction.proto
  ├── account.proto
  └── payment.proto

pkg/gen/                          # (Generado automáticamente por protoc)
  ├── health/v1/
  ├── auth/v1/
  ├── auction/v1/
  └── payment/v1/

db/
  ├── migrations/                # Migraciones goose (fuente del schema — sqlc las lee)
  ├── seeds/                     # Datos de ejemplo (goose -no-versioning)
  ├── queries/                   # queries fuente para sqlc
  └── sqlc/                      # (generado)

api/
  └── containers/
      ├── Dockerfile             # PostgreSQL
      ├── docker-compose.yml     # Todos los servicios
      └── nats-server.conf       # NATS: WebSocket (:8443) y permisos
```

## Stack de Dependencias

```
main.go
├── github.com/joho/godotenv             (Config desde .env)
├── log/slog                              (Logging)
├── google.golang.org/grpc                (gRPC server)
├── google.golang.org/grpc/reflection
├── github.com/improbable-eng/grpc-web    (gRPC-Web sin Envoy)
├── github.com/jackc/pgx/v5 (+pgxpool)    (PostgreSQL driver — NO lib/pq)
├── github.com/golang-jwt/jwt/v5          (JWT HS256)
├── google.golang.org/api/idtoken         (Valida el id_token de Google)
├── github.com/stripe/stripe-go/v76       (Stripe Customer + SetupIntent + webhook)
├── github.com/nats-io/nats.go            (NATS Core: avisos en vivo)
└── (generado) db/sqlc                    (sqlc) + pkg/gen (protoc)

```

## Graceful Shutdown

```
SIGINT/SIGTERM
    │
    ├─→ Parar HTTP server (timeout 10s)
    ├─→ Parar gRPC server (cerrar conexiones)
    └─→ Cerrar recursos (DB, NATS)
```

## Monitoreo & Debugging

### gRPC Reflection
```bash
grpcurl -plaintext localhost:50051 list
grpcurl -plaintext -d '{}' localhost:50051 health.v1.HealthService/Ping
```

### Health Endpoint HTTP
```bash
curl http://localhost:8070/health
```

### Logs
```
INFO Starting Can You Buy Me API Server...
INFO Server configuration grpc_port=50051 http_port=8070
INFO gRPC server listening port=50051
INFO HTTP/gRPC-Web server listening port=8070
INFO Health check successful
```

## Escalabilidad (Post-MVP)

1. **Load Balancer:** Múltiples instancias de Go (antes, dejar un solo cierre activo)
2. **JetStream:** Si varios servicios necesitan consumir las pujas
3. **Database:** PostgreSQL replication
4. **Redis:** Si leer el catálogo carga demasiado a Postgres
5. **Observabilidad:** OpenTelemetry, Prometheus, Jaeger
