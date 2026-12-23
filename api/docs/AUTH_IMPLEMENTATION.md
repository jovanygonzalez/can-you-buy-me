# Autenticación

El acceso es **solo con proveedores OAuth**. No hay registro aparte, contraseñas ni acceso por correo.

| Proveedor | Estado |
|---|---|
| Google | Implementado. Falta crear el Client ID y probarlo con una cuenta real |
| Apple | Implementado y con pruebas automáticas. Falta probarlo con una cuenta real: requiere Apple Developer Program y un dominio con HTTPS |

Un proveedor sin Client ID en `web/.env` usa una sesión simulada en desarrollo y no aparece en producción.

## Flujo

```
Navegador ──(1) entra ─────────────▶ Google o Apple
          ◀─(2) id_token───────────
          ──(3) LoginWithProvider(provider, id_token)──▶ Backend
                                    valida el id_token con el proveedor
                                    busca, vincula o crea al usuario
          ◀─(4) JWT propio (24 h)──
          ──(5) demás llamadas con "authorization: Bearer <jwt>"──▶
```

```protobuf
service AuthService {
  rpc LoginWithProvider(LoginWithProviderRequest) returns (LoginResponse);
}
```

- **Entrada:** `provider` (`"google"` o `"apple"`) e `id_token`.
- **Salida:** `jwt_token`, `user_id`, `email` e `is_new_user`, que es `true` si la cuenta se creó en ese momento.

## Qué cuenta se usa

Todo ocurre en una transacción (`resolveUser` en `internal/handlers/auth.go`):

1. Si ya conocemos esa cuenta del proveedor, entra a su usuario.
2. Si no, pero hay un usuario con el mismo correo, se vincula a él. Así, una persona que entra con otro proveedor no termina con dos cuentas.
3. Si tampoco existe, se crea el usuario.

El correo se guarda en minúsculas. Una cuenta con `is_active = false` no puede entrar.

Con "Ocultar mi correo", Apple da una dirección distinta. Si la persona ya había entrado con Google, tendrá dos cuentas; por ahora se resuelve por soporte.

El correo debe venir **verificado por el proveedor**; si no, se rechaza. Sin esa regla, alguien podría quedarse con la cuenta de otra persona usando su correo.

### Tablas

- **`users`**: la persona. Un usuario, un cliente de Stripe.
- **`user_identities`**: sus formas de entrar. La clave es (`provider`, `provider_user_id`), que no cambia aunque la persona cambie de correo.

## Errores

| Código | Motivo |
|---|---|
| `InvalidArgument` | Falta `provider` o `id_token` |
| `Unimplemented` | Proveedor no soportado, o sin su Client ID en `api/.env` |
| `Unauthenticated` | `id_token` inválido o vencido |
| `PermissionDenied` | El proveedor no dio un correo, no está verificado, o la cuenta está desactivada |

## JWT propio

- HS256, válido 24 horas, emisor `auction-api`. Contiene `user_id` y `email`.
- `internal/middleware/auth.go` lo valida en todas las llamadas, salvo las públicas: `LoginWithProvider`, `GetAuction`, `ListAuctions`, `Ping` y `Check`.
- Los handlers obtienen al usuario con `middleware.GetUserIDFromContext(ctx)`. Nunca se recibe el `user_id` del cliente.
- No hay refresh tokens: al vencer, se vuelve a entrar con el proveedor. La web trata un JWT vencido como sesión cerrada.

## Configuración

En `api/.env`:

```bash
JWT_SECRET=          # openssl rand -base64 32; obligatorio en producción
GOOGLE_CLIENT_ID=
APPLE_CLIENT_ID=
```

En `web/.env`, `PUBLIC_GOOGLE_CLIENT_ID` y `PUBLIC_APPLE_CLIENT_ID` deben ser **los mismos valores**. Ninguno es secreto. Sin ellos el servidor arranca, pero nadie puede entrar con ese proveedor.

### Google

1. En Google Cloud Console, configurar la pantalla de consentimiento.
2. Crear un Client ID de tipo "Web application".
3. En "Authorized JavaScript origins", agregar `http://localhost`, `http://localhost:4321` y el dominio de producción.
4. Antes de lanzar, pasar la app de "Testing" a producción. Pide la URL del aviso de privacidad.

Google no permite entrar desde el navegador interno de Instagram, Facebook o TikTok. Ahí `/login` pide copiar el enlace y abrirlo en Safari o Chrome.

### Apple

1. Inscribirse en Apple Developer Program (de pago, anual).
2. Crear un App ID con "Sign in with Apple".
3. Crear un Services ID ligado a ese App ID. Ese es el Client ID.
4. En el Services ID, registrar el dominio y la URL de retorno `https://<dominio>/login`, tal cual.
5. Registrar el dominio desde el que se envían correos; si no, no llegan a quien ocultó el suyo.

Apple no acepta `localhost`: se prueba en un dominio con HTTPS (por confirmar al darse de alta).

## Probarlo

El `id_token` solo lo puede emitir el proveedor para tu Client ID, y vence pronto (el de Google, en una hora). Con uno en mano:

```bash
grpcurl -plaintext \
  -d '{"provider": "google", "id_token": "<id_token de Google>"}' \
  localhost:50051 auth.v1.AuthService/LoginWithProvider
```

Usar el JWT que responde:

```bash
grpcurl -plaintext -H "authorization: Bearer <jwt>" \
  -d '{"auction_id": 1, "bid_amount": 21000}' \
  localhost:50051 auction.v1.AuctionService/PlaceBid
```

## Archivos

- `proto/v1/auth.proto`: contrato
- `internal/auth/verifier.go`: validación del `id_token`. Un proveedor nuevo implementa `ProviderVerifier` y se registra en `cmd/server/main.go`
- `internal/handlers/auth.go`: `LoginWithProvider`
- `web/src/lib/providers/`: obtiene el `id_token` de cada proveedor
- `web/src/lib/auth.ts`: guarda la sesión en el navegador
- `internal/security/jwt.go`: emisión y validación del JWT
- `internal/middleware/auth.go`: llamadas públicas y protegidas
- `db/queries/users.sql`: usuarios e identidades
