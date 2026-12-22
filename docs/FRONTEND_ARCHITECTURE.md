# Frontend Architecture — Astro pages + React islands

> **Decision:** the whole frontend is one project, `web/`. Astro owns routes, layout, and SEO; React handles everything interactive, including the live bid screen. It talks to the Go backend over gRPC-Web and receives live bids from NATS over WebSocket.
>
> This replaces the earlier Astro + Flutter plan. Flutter was dropped in December 2026, before any screen was built. See `CLAUDE.md` → "Prescribed Tech Stack" and "Red Flags" for the governing rules.

---

## 1. Screens

Every screen is an Astro page; what varies is how much React it contains.

| Screen | Route | Astro | React | Phase | Status |
|---|---|---|---|---|---|
| Landing | `/` | Almost everything | Session menu | 1 | File exists |
| Login | `/login` | Layout | Google sign-in button | 1 | File exists |
| Register | `/register` | Layout | Form | 1 | Pending |
| Account + card | `/account` | Layout | Profile, Stripe card form | 1 | Pending |
| Terms / privacy | `/terminos`, `/privacidad` | Everything | — | Before public launch | Pending |
| Drop catalog | `/drops` | Almost everything | Countdown | 2 | Pending |
| Drop detail | `/drops/[id]` | Photos, copy, link preview | Countdown, "Enter" button | 2 | Pending |
| Live bidding | `/live?id=123` | Host page only | Entire screen | 2 | Pending |
| How it works / FAQ | `/como-funciona` | Everything | — | Optional | Pending |

`/health` also exists as a technical page to check the backend connection.

There is no checkout in the MVP: users save a card before bidding, and the winner is charged manually from the Stripe dashboard.

---

## 2. Rendering rules

- **Static output.** Pages are generated at build time and served from S3. No Node server.
- **Never bake live data into HTML.** Current price and auction status are fetched in the browser.
- **Catalog changes require a rebuild.** Acceptable while drops are loaded manually.
- **`/live` uses a query parameter**, not `/live/[id]`: a dynamic route in static output needs every ID at build time. `/drops/[id]` does use one, through `getStaticPaths()`, because it needs its own HTML for SEO and link previews.
- **Hydration:** `client:load` for forms, `client:visible` or `client:idle` for secondary details, `client:only="react"` for the bid screen.
- **State across islands:** islands are separate React trees, so React context does not cross them. Session goes through `lib/auth.ts`. Keep the bid screen as a single island.

---

## 3. Project structure

```
can-you-buy-me/
├── api/                          # Go backend
├── proto/v1/                     # Shared contract — Go + TS generate from here
└── web/                          # Astro + React — the entire frontend
    ├── buf.yaml / buf.gen.yaml   # TS codegen config
    └── src/
        ├── pages/                # Routes (see table above)
        ├── layouts/              # Shared layout
        ├── components/           # React islands and Astro components
        │   ├── ui/               # shadcn/ui primitives
        │   └── live/             # Live bid screen (Phase 2, to be created)
        ├── lib/
        │   ├── auth.ts           # JWT in localStorage
        │   ├── grpc/             # gen/, transport, interceptors, clients
        │   ├── stripe.ts         # Phase 1, to be created
        │   └── nats.ts           # Phase 2, to be created
        └── styles/global.css     # Tailwind theme + design tokens (single source)
```

---

## 4. Runtime topology

### Production (AWS)

| Host | Behind it | Serves |
|---|---|---|
| `canyoubuyme.com` | CloudFront → S3 | Static Astro build |
| `api.canyoubuyme.com` | ALB → Fargate (Go, `HTTP_PORT`, default `8070`) | gRPC-Web, `/health`, `/webhooks/stripe` |
| `nats.canyoubuyme.com` | NLB → NATS (`8443`) | `wss://` bid stream |

- `/_astro/*` holds hashed assets: cache for one year, `immutable`. HTML: short TTL or invalidate on deploy.
- With a private S3 origin, clean URLs such as `/login` need a small CloudFront Function that maps them to `/login/index.html`.
- The backend lives on a subdomain because gRPC-Web paths are `/<package>.<Service>/<Method>` and don't share a clean prefix. The JWT travels in the `Authorization` header, so this only needs CORS: allow-list the frontend origin in `grpcweb.WithOriginFunc(...)`.

### Local dev

| Process | Command | URL |
|---|---|---|
| NATS, Redis, Postgres | `cd api && make docker-up` | NATS WS at `ws://localhost:8443` |
| Backend | `cd api && make run` | `http://localhost:8070` |
| Frontend | `cd web && npm run dev` | `http://localhost:4321` |

The backend URL is configured with `PUBLIC_GRPC_BASE_URL` (see `web/.env.example`).

---

## 5. gRPC-Web contract

```bash
cd web && npm run proto:gen    # proto/ → web/src/lib/grpc/gen
```

- Clients live in `lib/grpc/clients.ts`, one line per service, all sharing the transport and JWT interceptor. `healthClient` and `authClient` exist; `paymentClient` and `auctionClient` are pending.
- Always use `createGrpcWebTransport`. See `GRPC_WEB_COMPATIBILITY.md`.
- Never edit generated files.

---

## 6. Session

1. Login obtains a JWT from `AuthService`; `lib/auth.ts` stores it in `localStorage` (`cybm_jwt`).
2. The auth interceptor adds `Authorization: Bearer <jwt>` to every call.
3. Protected screens (`/account`, `/live`) redirect to `/login?next=<path>` when there is no token. Validate that `next` is a relative path on this site, to avoid open redirects.

The token is readable from JS by design, so an XSS hole would expose it. Keep the TTL short; refresh tokens are post-MVP.

---

## 7. Live bid screen (Phase 2)

```
/live?id=123
  ├─ connect:  NATS WebSocket → subscribe to auction.123.bids and auction.123.control
  ├─ load:     auctionClient.getAuction() → initial price and status
  └─ write:    auctionClient.placeBid() → ack or rejection
```

- **Subscribe first, then load the snapshot**, and never let the displayed price go down. The reverse order can miss bids that arrive between the two steps. Repeat the snapshot after every reconnect.
- **NATS Core only.** Browsers must not create JetStream consumers (see `api/docs/nats.md`).
- **Batch updates.** Keep incoming bids outside React state and commit at most once per animation frame, so a burst doesn't trigger a render per message.
- **The server decides.** `placeBid` can be rejected even if the UI looked valid; show the reason and the new price.
- **Closing:** `/admin/close-auction` and its control event are not implemented in the backend yet.
- **Before production:** the dev NATS config has no TLS or authentication, so any client could publish fake bids. Browsers must be limited to subscribing to the auction subjects.

---

## 8. Implementation order

1. Finish auth end to end (login exists; register pending).
2. `/account` with the Stripe SetupIntent form.
3. `/drops` and `/drops/[id]`.
4. `/live`: snapshot + `placeBid`, then the NATS subscription.
5. Load test with 1000+ concurrent bids, watching the UI as well as the backend.
6. Deploy: S3 + CloudFront, `api.` and `nats.` subdomains, NATS TLS + auth.
