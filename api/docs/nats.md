# NATS

NATS Core lleva el estado de cada subasta a los navegadores. No guarda nada ni decide nada: la autoridad es Postgres (ver "Motor de pujas" en `ARCHITECTURE.md`).

## Mensaje

Tema: `auction.<id>.state`

```json
{
  "auction_id": 7,
  "status": "active",
  "highest_bid": 4300,
  "highest_bidder_id": 118,
  "min_next_bid": 4400,
  "currency": "MXN",
  "closes_at": 1798045430406,
  "server_now": 1798045310406,
  "version": 42
}
```

- Se envía con cada puja, extensión o cierre, y se repite cada 5 s mientras la subasta está activa.
- Quien escucha se queda con la `version` más alta e ignora las demás.
- El reloj se calcula con `closes_at - server_now`: la hora del teléfono puede estar mal.

## Permisos

Definidos en `containers/nats-server.conf`:

| Usuario | Conexión | Puede |
|---|---|---|
| `backend` | TCP `:4222`, con contraseña | Publicar el estado |
| `viewer` | WebSocket `:8443`, sin credenciales | Solo suscribirse |

En producción faltan TLS y otra contraseña para `backend`.

## Por qué no JetStream

JetStream guarda los mensajes. Aquí cada puja ya queda en Postgres antes de aceptarse, así que sería una segunda copia que mantener sincronizada. Conviene agregarlo si:

- varios servicios necesitan leer las mismas pujas (cobros, correos, antifraude), o
- una medición muestra que Postgres no alcanza a guardar las pujas al ritmo en que llegan.

Aun así, los navegadores deben seguir con NATS Core: un consumidor de JetStream por persona obligaría al servidor a llevar la cuenta de cada teléfono.
