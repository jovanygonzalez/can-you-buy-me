# Frontend Architecture — Astro pages + React islands

> **Decision:** the whole frontend is one project, `web/`. Astro owns routes, layout, and SEO; React handles everything interactive, including the live bid screen. It talks to the Go backend over gRPC-Web and receives live bids from NATS over WebSocket.
>
> This replaces the earlier Astro + Flutter plan. Flutter was dropped in December 2026, before any screen was built. See `CLAUDE.md` → "Prescribed Tech Stack" and "Red Flags" for the governing rules.

---

## 1. Screens

Every screen is an Astro page; what varies is how much React it contains.

| Screen | Route | Astro | React | Phase | Status |
|---|---|---|---|---|---|
| Landing | `/` | Almost everything | Auction bar, rotating pieces | 1 | Mock (no backend) |
| Login | `/login` | Layout | Google sign-in button | 1 | File exists |
| Register | `/register` | Layout | Form | 1 | Pending |
| Account + card | `/account` | Layout | Profile, Stripe card form | 1 | Pending |
| My purchases | `/account/compras` | Layout, title | Purchase status, address form | 2 | Mock (no backend) |
| Terms / privacy | `/terminos`, `/privacidad` | Everything | — | Before public launch | Pending |
| Drop catalog | `/drops`, `/drops/pagina/[page]` | Layout, title | Current auction, search over past lots | 2 | Mock (no backend) |
| Drop detail + live bidding | `/drops/[id]` | Photos, story, spec sheet, link preview | Bid card, turntable | 2 | Mock at `/drops/7` (no backend) |
| Closed lot | `/drops/[id]` | Photos, story, spec sheet, final price | Bid history, link to the current auction | 2 | Mock at `/drops/1` to `/drops/6` (no backend) |
| Brazil catalog | `/br/drops` (`/br` redirects here) | Layout, title | Current auction | 2 | Mock (no backend) |
| Brazil drop | `/br/drops/[id]` | Photo, spec sheet, link preview | Bid card, address form | 2 | Mock at `/br/drops/8` (no backend) |
| How it works / FAQ | `/como-funciona` | Everything | — | Optional | Done; 5 answers pending |

`/health` also exists as a technical page to check the backend connection.

There is no checkout in the MVP: users save a card before bidding, and the winner is charged manually from the Stripe dashboard.

In `/como-funciona`, the questions marked `pending` in `components/how-it-works/faqs.ts` still need a business or legal decision. They are not published until the gap is filled and the flag removed.

---

## 2. Rendering rules

- **Static output.** Pages are generated at build time and served from S3. No Node server.
- **Never bake live data into HTML.** Current price and auction status are fetched in the browser. The final price of a closed lot no longer changes, so it does go in the HTML.
- **Catalog changes require a rebuild.** Acceptable while drops are loaded manually.
- **Bidding happens on `/drops/[id]`**, there is no separate `/live` page. The route is generated through `getStaticPaths()` because each drop needs its own HTML for SEO and link previews, so a new drop needs a rebuild.
- **Hydration:** `client:load` for forms, `client:visible` or `client:idle` for secondary details, `client:only="react"` for the bid card.
- **State across islands:** islands are separate React trees, so React context does not cross them. Session goes through `lib/auth.ts`. Keep the bid card as a single island.

### Countries

There is one auction per country: Mexico (no prefix) and Brazil (`/br`). The country sets the language, currency, and number format together, so there is no separate language or currency picker. Same domain, same account, and no redirect by location.

- `lib/market.ts` holds each country's path, language, currency, and rules. `lib/messages.ts` holds the texts that exist in both languages; a missing translation fails the type check.
- Each island takes a `country` prop and wraps its tree in `MarketProvider`; components inside read `useMarket()`.
- `components/country-switcher.tsx` sits in the header of every page. Its button is in the HTML, but prices and clocks mount only when it opens.
- **To bid in Brazil you need an address in Brazil** (`addressToBid`); watching needs nothing. The backend does not enforce this yet. Mexico still asks for the address after winning.
- Still Spanish only: landing, `/como-funciona`, `/login`, and `/account/compras`. The Brazil header links to the Spanish versions, and winning in Brazil leads back to `/br/drops`.
- The Portuguese texts need a review by a native speaker before launch.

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
        │   ├── country-switcher.tsx  # Header: which country's auction to see
        │   ├── market-context.tsx    # Country of an island: useMarket()
        │   ├── live/             # Bid card, its six styles, turntable, fireworks
        │   ├── landing/          # /: auction bar, hero, category wall, sold lots
        │   ├── how-it-works/     # /como-funciona: costs, rules, closing clock, FAQ
        │   ├── catalog/          # /drops: current auction, search, pagination
        │   ├── piece/            # /drops/[id]: live drop, closed lot and shared sections
        │   └── purchases/        # Purchase cards, progress steps, address form
        ├── lib/
        │   ├── auth.ts           # JWT in localStorage
        │   ├── market.ts         # Countries: path, language, currency (single source)
        │   ├── messages.ts       # Texts in Spanish and Portuguese
        │   ├── grpc/             # gen/, transport, interceptors, clients
        │   ├── mock/             # Simulated drop, auction, closed lots and purchases (remove when the backend is wired)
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
3. `/account` redirects to `/login?next=<path>` when there is no token. `/drops/[id]` is public; placing a bid without a token does the same redirect (not in the mock yet). Validate that `next` is a relative path on this site, to avoid open redirects.

The token is readable from JS by design, so an XSS hole would expose it. Keep the TTL short; refresh tokens are post-MVP.

---

## 7. Live bidding on `/drops/[id]` (Phase 2)

### Current state: mock

`/drops/7` and `/br/drops/8` simulate everything in the browser: no gRPC, NATS, or Stripe. `lib/mock/use-mock-auction.ts` returns a `LiveAuction`; the hook that talks to the backend should return the same shape, so the components don't change.

| URL parameter | Values |
|---|---|
| `momento` | `falta-mucho`, `ultima-hora` (default), `ultimos-2-minutos`, `cerrada`, `ganaste` |
| `estilo` | `filo` (default), `textura`, `simple`, `aura`, `asomada`, `vitrina`. Pieces without `card.art` (the vase) only take `filo`, `simple`, `aura` |
| `direccion` | `falta` (default), `guardada`. Brazil only; the address is kept in memory |

The mock assumes rules the backend does not implement yet: each bid must be at least $100 (R$ 10 in Brazil) above the current one, a bid in the last 2 minutes resets the clock to 2:00, and each drop has a card style and a color palette.

`/drops` is also a mock. `lib/mock/lots.ts` holds the closed lots and `lib/mock/current-auction.ts` the current auction; `subasta` picks its state: `en-vivo` (default), `proxima`, `cerrada`, `sin-subasta`. It only affects the country of the page; the country switcher always shows the other one live. The catalog shows `cerrada` the same as `sin-subasta`. Page 2 onwards is generated only when there are more than `LOTS_PER_PAGE` (24) lots. Search runs in the browser over every lot, not just the visible page.

The landing (`/`) reads the same current auction and `subasta` parameter in its top bar. "Avísame" is simulated: it confirms but saves no email. "Vender mi pieza" and "Contacto" use `PUBLIC_CONTACT_EMAIL`; without it they point to `#vender`. The five hero pieces are illustrative (`lib/landing-pieces.ts`), and picking one sets `data-campo` on the page, which recolors it.

`/account/compras` is also a mock (`lib/mock/purchases.ts`): there is no contract yet for purchases, shipping, or addresses, and it does not require a session. The address is kept in memory only. `etapa` picks the stage: `falta-direccion`, `pago-en-proceso`, `en-camino` (default), `entregada`. It is private data, so it is mounted with `client:only="react"` and never reaches the static HTML.

### Target

```
/drops/123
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
3. `/drops` catalog and closed lots: replace the mock with `ListAuctions` (final prices at build time, current auction in the browser).
4. Live bidding on `/drops/[id]`: replace the mock with snapshot + `placeBid`, then the NATS subscription.
5. Load test with 1000+ concurrent bids, watching the UI as well as the backend.
6. Deploy: S3 + CloudFront, `api.` and `nats.` subdomains, NATS TLS + auth.
