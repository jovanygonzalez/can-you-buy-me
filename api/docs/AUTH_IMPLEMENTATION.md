# Autenticación

El acceso es **solo con proveedores OAuth**. No hay registro aparte, contraseñas ni acceso por correo.

| Proveedor | Estado |
|---|---|
| Google | Implementado en el backend. Requiere `GOOGLE_CLIENT_ID` |
| Apple | Pendiente: falta su verificador en `internal/auth` |

> La pantalla `/login` todavía usa una sesión simulada. El botón real de Google está en `web/src/components/google-login-button.tsx`, sin conectar.

## Flujo

```
Navegador ──(1) entra con Google──▶ Google
          ◀─(2) id_token───────────
          ──(3) LoginWithProvider("google", id_token)──▶ Backend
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

- **Entrada:** `provider` (`"google"`) e `id_token`.
- **Salida:** `jwt_token`, `user_id`, `email` e `is_new_user`, que es `true` si la cuenta se creó en ese momento.

## Qué cuenta se usa

Todo ocurre en una transacción (`resolveUser` en `internal/handlers/auth.go`):

1. Si ya conocemos esa cuenta del proveedor, entra a su usuario.
2. Si no, pero hay un usuario con el mismo correo, se vincula a él. Así, una persona que entra con otro proveedor no termina con dos cuentas.
3. Si tampoco existe, se crea el usuario.

El correo debe venir **verificado por el proveedor**; si no, se rechaza. Sin esa regla, alguien podría quedarse con la cuenta de otra persona usando su correo.

### Tablas

- **`users`**: la persona. Un usuario, un cliente de Stripe.
- **`user_identities`**: sus formas de entrar. La clave es (`provider`, `provider_user_id`), que no cambia aunque la persona cambie de correo.

## Errores

| Código | Motivo |
|---|---|
| `InvalidArgument` | Falta `provider` o `id_token` |
| `Unimplemented` | Proveedor no soportado, o Google sin `GOOGLE_CLIENT_ID` |
| `Unauthenticated` | `id_token` inválido o vencido |
| `PermissionDenied` | El proveedor no dio un correo, o no está verificado |

## JWT propio

- HS256, válido 24 horas, emisor `auction-api`. Contiene `user_id` y `email`.
- `internal/middleware/auth.go` lo valida en todas las llamadas, salvo las públicas: `LoginWithProvider`, `GetAuction`, `ListAuctions`, `Ping` y `Check`.
- Los handlers obtienen al usuario con `middleware.GetUserIDFromContext(ctx)`. Nunca se recibe el `user_id` del cliente.
- No hay refresh tokens: al vencer, se vuelve a entrar con el proveedor.

## Configuración

En `api/.env`:

```bash
JWT_SECRET=          # openssl rand -base64 32; obligatorio en producción
GOOGLE_CLIENT_ID=    # tipo "Web application" en Google Cloud Console
```

En `web/.env`, `PUBLIC_GOOGLE_CLIENT_ID` debe ser **el mismo Client ID**. En Google Cloud Console, "Authorized JavaScript origins" debe incluir `http://localhost:4321`.

Sin `GOOGLE_CLIENT_ID` el servidor arranca, pero nadie puede entrar con Google.

## Probarlo

El `id_token` solo lo puede emitir Google para tu Client ID, y vence en una hora. Con uno en mano:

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
- `internal/security/jwt.go`: emisión y validación del JWT
- `internal/middleware/auth.go`: llamadas públicas y protegidas
- `db/queries/users.sql`: usuarios e identidades
