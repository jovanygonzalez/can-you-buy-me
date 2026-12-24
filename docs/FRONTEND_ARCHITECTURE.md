# Frontend Architecture — Astro pages + React islands

> **Decision:** the whole frontend is one project, `web/`. Astro owns routes, layout, and SEO; React handles everything interactive, including the live bid screen. It talks to the Go backend over gRPC-Web and receives live bids from NATS over WebSocket.
>
> This replaces the earlier Astro + Flutter plan. Flutter was dropped in December 2026, before any screen was built. See `CLAUDE.md` → "Prescribed Tech Stack" and "Red Flags" for the governing rules.

---

## 1. Screens

Every screen is an Astro page; what varies is how much React it contains.

| Screen | Route | Astro | React | Phase | Status |
|---|---|---|---|---|---|
| Landing | `/` | Almost everything | Auction bar, rotating pieces | 1 | Auction bar is live, sold lots are read at build time; "Avísame" is a mock |
| Login | `/login` | Layout | Google and Apple buttons | 1 | Mock (no backend) |
| Choose alias | `/login/alias` | Layout | Alias form, bid history preview | 1 | Mock (no backend) |
| Account + card | `/account` | Layout, title | Current purchase, card, delivery address, alias, sign out | 1 | Live, except the card (no Stripe) |
| My purchases | `/account/compras` | Layout, title | Purchase status, address form | 2 | Live; payment is simulated in development, shipping is filled in with SQL |
| Public profile | `/postor?id=<bidder>` | Layout, piece photos | Shelf of won pieces, live auction, head to head with the visitor | 2 | Live |
| Terms | `/terminos` | Everything | — | Before public launch | Pending |
| Privacy notice | `/privacidad` | Everything | — | Before public launch | Draft: data in brackets and legal review pending (`DRAFT` in the page) |
| Drop catalog | `/drops`, `/drops/pagina/[page]` | Layout, title | Current auction, search over past lots | 2 | Current auction is live; past lots are read at build time |
| Drop detail + live bidding | `/drops/[id]` | Photos, story, spec sheet, link preview | Bid card, turntable | 2 | Price, clock, bids and bid history are live |
| Closed lot | `/drops/[id]` | Photos, story, spec sheet, final price | Bid history, link to the current auction | 2 | Mock at `/drops/1` to `/drops/6` (no backend) |
| Brazil catalog | `/br/drops` (`/br` redirects here) | Layout, title | Current auction | 2 | Live |
| Brazil drop | `/br/drops/[id]` | Photo, spec sheet, link preview | Bid card, address form | 2 | Price, clock, bids and address are live |
| Not found | `/404.html` | Layout | Switches to Portuguese under `/br` | 2 | Done; CloudFront setup pending |
| How it works / FAQ | `/como-funciona` | Everything | — | Optional | Done; 5 answers pending |

`/health` also exists as a technical page to check the backend connection.

There is no checkout in the MVP: users save a card before bidding, and the winner is charged manually from the Stripe dashboard.

In `/como-funciona`, the questions marked `pending` in `components/how-it-works/faqs.ts` still need a business or legal decision. They are not published until the gap is filled and the flag removed.

---

## 2. Rendering rules

- **Static output.** Pages are generated at build time and served from S3. No Node server.
- **Never bake live data into HTML.** Current price and auction status are fetched in the browser. The final price of a closed lot no longer changes, so it does go in the HTML.
- **Catalog changes require a rebuild.** Acceptable while drops are loaded manually. Text and photos live in `src/content/pieces/<id>-<name>/`; the folder number is the auction id in Postgres. The schema (`src/content.config.ts`) stops the build if a piece is invalid. The same file serves the piece before and after closing.
- **Bidding happens on `/drops/[id]`**, there is no separate `/live` page. The route is generated through `getStaticPaths()` because each drop needs its own HTML for SEO and link previews, so a new drop needs a rebuild.
- **Hydration:** `client:load` for forms, `client:visible` or `client:idle` for secondary details, `client:only="react"` for the bid card.
- **State across islands:** islands are separate React trees, so React context does not cross them. Session goes through `lib/auth.ts`. Keep the bid card as a single island.

### Countries

There is one auction per country: Mexico (no prefix) and Brazil (`/br`). The country sets the language, currency, and number format together, so there is no separate language or currency picker. Same domain, same account, and no redirect by location.

- `lib/market.ts` holds each country's path, language, currency, and rules. `lib/messages.ts` holds the texts that exist in both languages; a missing translation fails the type check.
- Each island takes a `country` prop and wraps its tree in `MarketProvider`; components inside read `useMarket()`.
- `components/country-switcher.tsx` sits in the header of every page. Its button is in the HTML, but prices and clocks mount only when it opens.
- **To bid in Brazil you need an address in Brazil** (`addressToBid`); watching needs nothing. It is asked for once signed in, and saved to the account. The backend does not enforce this yet. Mexico asks for it after winning, and only if the account has none.
- Still Spanish only: landing, `/como-funciona`, `/login`, `/account`, and `/account/compras`. The Brazil header links to the Spanish versions, and winning in Brazil leads back to `/br/drops`.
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
        │   ├── login/            # /login and /login/alias: providers, alias form
        │   ├── landing/          # /: auction bar, hero, category wall, sold lots
        │   ├── how-it-works/     # /como-funciona: costs, rules, closing clock, FAQ
        │   ├── catalog/          # /drops: current auction, search, pagination
        │   ├── piece/            # /drops/[id]: live drop, closed lot and shared sections
        │   ├── account/          # /account: card, address, alias, current purchase
        │   └── purchases/        # Purchase cards, progress steps, address form
        ├── content.config.ts     # Schema of a piece
        ├── content/pieces/       # One folder per piece: pieza.yaml + photos (see its README)
        ├── lib/
        │   ├── pieces.ts         # Reads the pieces at build time
        │   ├── closed-lots.ts    # Sold lots and their bids, read from the backend at build time
        │   ├── auth.ts           # JWT in localStorage
        │   ├── next-path.ts      # Return path after login, pending bid amount
        │   ├── market.ts         # Countries: path, language, currency (single source)
        │   ├── messages.ts       # Texts in Spanish and Portuguese
        │   ├── grpc/             # gen/, transport, interceptors, clients
        │   ├── mock/             # Simulated auction and purchases (remove when the backend is wired)
        │   ├── stripe.ts         # Phase 1, to be created
        │   ├── nats.ts           # NATS subscription
        │   ├── live-auction.ts   # LiveAuction: what the bid card shows
        │   ├── auction-feed.ts   # GetAuction + NATS, shared by all islands of a page
        │   ├── bid-history.ts    # ListBids + new bids from the feed; bid card only
        │   ├── bidder.ts         # Public name of a bidder: alias or number
        │   ├── use-live-auction.ts     # Bid card: feed + history + PlaceBid
        │   ├── use-current-auction.ts  # Landing, catalog and country switcher
        │   └── current-auction-ids.ts  # Which auction each country has now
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
| NATS, Postgres | `cd api && make docker-up` | NATS WS at `ws://localhost:8443` |
| Backend | `cd api && make run` | `http://localhost:8070` |
| Frontend | `cd web && npm run dev` | `http://localhost:4321` |

The backend and NATS URLs are configured with `PUBLIC_GRPC_BASE_URL` and `PUBLIC_NATS_WS_URL` (see `web/.env.example`).

---

## 5. gRPC-Web contract

```bash
cd web && npm run proto:gen    # proto/ → web/src/lib/grpc/gen
```

- Clients live in `lib/grpc/clients.ts`, one line per service, all sharing the transport and JWT interceptor. `healthClient`, `authClient` and `auctionClient` exist; `paymentClient` and `accountClient` are pending.
- Always use `createGrpcWebTransport`. See `GRPC_WEB_COMPATIBILITY.md`.
- Generated TS stubs are committed. After changing a `.proto`, run `npm run proto:gen` and commit the result in the same commit.
- Never edit generated files.

---

## 6. Session

1. Login obtains a JWT from `AuthService`; `lib/auth.ts` stores it in `localStorage` (`cybm_jwt`).
2. The auth interceptor adds `Authorization: Bearer <jwt>` to every call. If the backend rejects the token, it ends the session and remembers why (`getSessionEnd()`). See `ERROR_HANDLING.md`.
3. `/account` and `/account/compras` redirect to `/login?next=<path>` when there is no token. If the session expired or the account was removed, they show an error screen instead, with a link to sign in. `/drops/[id]` is public; placing a bid without a token does the same redirect. `lib/next-path.ts` builds these URLs and only accepts a `next` on this same origin, to avoid open redirects.
4. The first time, login goes through `/login/alias` before returning to `next`. The alias is the public name in the bid history; people can also keep a bidder number.
5. Returning to a piece adds `pujar=<amount>`: the amount is preselected, but **the bid is never sent automatically**.
6. Islands read the session with `lib/use-session.ts`, which follows changes from other islands and other tabs. `useSession()` is `"unknown"` in the static HTML, so never treat that as signed out. Private pages use `useRequireSession()`.
7. The header (`components/site-header.astro`) is the same on every page. `components/session-menu.tsx` shows "Entrar", which returns to the current page, or the account menu.
8. Someone already signed in never sees `/login`: it goes straight to `next`.

### Current state: mock

Each button gets an `id_token` from its provider (`lib/providers/`) and exchanges it with `LoginWithProvider`. Google draws its own button. A provider without a client ID in `web/.env` signs in with a fake token in development (`lib/mock/session.ts`) and is hidden in production. Google blocks sign-in inside the Instagram, Facebook and TikTok browsers, so there the page offers a link to copy instead. The alias is kept in `localStorage` until the page is connected to `AccountService`. In development, `/login?sesion=cerrada` clears the session and the alias, to repeat the first visit. Without `next`, login leads to `/account`, which has a sign-out button, as does the header menu; signing out keeps the alias. Public pages stay open after signing out; private ones go to `/`.

The token is readable from JS by design, so an XSS hole would expose it. Keep the TTL short; refresh tokens are post-MVP.

---

## 7. Live bidding on `/drops/[id]` (Phase 2)

### Current state

`/drops/7` and `/br/drops/8` show the real auction (`lib/auction-feed.ts` and `lib/use-live-auction.ts`), so they need the backend and NATS running. In development, `momento` replaces it with a simulated one (`lib/mock/use-mock-auction.ts`) to review the card at each point of the auction; production ignores it. Both hooks return a `LiveAuction`. Bidding needs a real session: the backend rejects the simulated sign-in.

| URL parameter | Values |
|---|---|
| `momento` | Development only. `falta-mucho`, `ultima-hora`, `ultimos-2-minutos`, `cerrada`, `ganaste`. Without a price: `sin-precio`, `falla`, `no-existe` |
| `estilo` | `filo` (default), `textura`, `simple`, `aura`, `asomada`, `vitrina`. Pieces without `card.art` (the vase) only take `filo`, `simple`, `aura` |
| `direccion` | Only with `momento`, Brazil only. `falta` (default), `guardada`; the address is kept in memory |
| `pujar` | Amount to preselect after login, e.g. `4300` |

The mock follows the same rules as the backend (`api/internal/auction/rules.go`): each bid must be at least $100 (R$ 10 in Brazil) above the current one, a bid in the last 2 minutes resets the clock to 2:00. The card style and color palette of each piece are in its `pieza.yaml`.

The landing, the catalog and the country switcher read the same auction (`lib/use-current-auction.ts`). `lib/current-auction-ids.ts` says which one each country has now; it is edited by hand when a new piece is published. Sold lots come from `ListAuctions` and `ListBids` at build time (`lib/closed-lots.ts`), so a lot that closes reaches the catalog with the next deploy. `npm run build` fails if the backend is down or a sold auction has no folder in `src/content/pieces`; `npm run dev` only warns. An auction that closed without bids is not listed. The page of the current auction stays live after it closes, until `current-auction-ids.ts` changes. In Brazil every piece keeps the live page: the sold-lot page exists only in Spanish. In development, `subasta` simulates the state of the current auction (`lib/mock/current-auction.ts`): `en-vivo`, `proxima`, `cerrada`, `sin-subasta`. It only affects the country of the page; the country switcher shows the other one live. The catalog shows `cerrada` the same as `sin-subasta`. Page 2 onwards is generated only when there are more than `LOTS_PER_PAGE` (24) lots. Search runs in the browser over every lot, not just the visible page.

The landing (`/`) reads the same current auction and `subasta` parameter in its top bar. "Avísame" is simulated: it confirms but saves no email. "Vender mi pieza" and "Contacto" use `PUBLIC_CONTACT_EMAIL`; without it they point to `#vender`. The five hero pieces are illustrative (`lib/landing-pieces.ts`), and picking one sets `data-campo` on the page, which recolors it.

`/account/compras` shows what the signed-in user won (`lib/purchases.ts`, `PurchaseService` in `proto/v1/purchase.proto`). The backend creates the purchase when the auction closes and works out its stage. It is private data, so it is mounted with `client:only="react"` and never reaches the static HTML; only the title and photo of every piece do (`lib/purchase-pieces.ts`), and they are joined by auction id. A piece without a published page shows as "Lote 09". Saving an address changes that purchase only; if the account had none in that country, it is saved there too. What the backend does not know yet (card, tracking link, payment link, certificate) is left out, never made up. Changing an address is possible until the piece ships.

`/account` shows the current purchase, the address in Mexico (`lib/address.ts`), the alias and who can see the profile (`lib/profile-visibility.ts`), all real. **The card is still a sample**: the Stripe Payment Element goes there, and card numbers must never be typed into our own inputs.

In development, these parameters replace the real data with samples (`lib/mock/`); production ignores them:

| URL parameter | Page | Values |
|---|---|---|
| `etapa` | `/account`, `/account/compras` | `falta-direccion`, `pago-en-proceso`, `pago-rechazado`, `preparando-envio`, `en-camino`, `entregada` |
| `cuenta` | `/account` | `lista`, `nueva`, `tarjeta-rechazada`, `tarjeta-vencida`, `tarjeta-por-confirmar`, `tarjeta-sin-confirmar`, `pagos-no-disponibles` |

To go through a real win with your own account, use `make rehearse` (see `api/docs/SETUP.md`).

`/postor` shows one user what another has won (`lib/profile.ts`, from `ProfileService`). It is a single page that reads `id` in the browser, because static output cannot generate a page per user; without `id` it shows your own. Only Mexico for now: pieces won in Brazil do not appear. It is linked from the bid history (live and closed), the winner of a closed auction, the auction bar on the landing, and `/account` (your own). The Brazilian bid card does not link to it. Names and titles in lists and cards are underlined only on hover; links inside a single sentence are always underlined.

- `margin` has no value when nobody else bid: the page hides "Ganó por…".
- `first_bid_at_unix_ms` decides between "Llegó en" and "Puja desde". Someone whose only bids are in the live auction has a value there and empty lists.
- Habits come as numbers, and only the ones that hold. The reply time is a median, so the text must not say "en promedio".
- `GetHeadToHead` needs a session and is a separate call: if it fails, the rest of the profile still shows.
- A private profile sends everyone else only the bidder and `is_private`: `visibility` is `hidden`. Its owner gets everything (`onlyYou`), so the page is read again when the session changes. Bids and winners stay visible on each auction.
- When the live auction closes, the profile is read again so the piece moves to the winner's shelf.
- Every piece should have a page, but a page built or opened before the last deploy does not know the newest one. Without it, the profile shows an icon and "Lote 09", with no link.

In development, `?perfil=` shows sample profiles (`lib/mock/profiles.ts`). Links inside them go to real profiles.

| `perfil` | Profile |
|---|---|
| `con-piezas` | Won pieces (one without rivals), crossings with you, bidding habits |
| `sin-ganar` | Has bid, has not won |
| `sin-pujas` | Has never bid |
| `una-pieza` | One won piece |
| `en-vivo` | Has only bid in the live auction |
| `sin-pagina` | Won a piece with no published page |
| `propio` | Your own, public |
| `propio-privado` | Your own, private |
| `privado` | Someone else's, private |

- With `subasta=en-vivo`, `con-piezas`, `sin-ganar` and `privado` lead the simulated auction. Without a live auction, the shelf takes the full width.
- Anything that compares with the visitor ("Tú contra…", "Te ganó por…") needs a session.
- The copy describes what people do, never what they have not achieved. Do not show a win rate or how much someone else fell short.
- It leaves out the real name, city and total spent: together they would point to who keeps valuable items at home. People can also make their profile private in `/account`.

**Winning is a commitment: there is no confirmation step.** Saving the card is the permission to charge the bid plus shipping.

- With an address on the account, the purchase starts at `pago-en-proceso`. Without one, it asks only for the address.
- Each purchase keeps its own copy of the address. It can be corrected until the piece ships, without touching the account.
- If the bank declines the charge, the winner pays through a Stripe Payment Link. Pending: how long the piece is held.
- Since nobody confirms the total, the shipping cost must be visible before bidding. Pending on `/drops/[id]`.

### How it works

```
/drops/123
  ├─ connect:  NATS WebSocket → subscribe to auction.123.state (no credentials)
  ├─ load:     auctionClient.getAuction() → price, status, closes_at and version (public)
  ├─ history:  auctionClient.listBids() → last 500 bids, newest first (public)
  └─ write:    auctionClient.placeBid() → ack or rejection
```

- **Subscribe first, then load the snapshot**, and never let the displayed price go down. The reverse order can miss bids that arrive between the two steps. The snapshot is repeated after 7–10 s without messages and when the tab becomes visible again; after 15 s without news from either source the card says it is reconnecting.
- **Every message is the full state**, repeated every 5 s. Keep the one with the highest `version` and ignore the rest; the format is `StateEvent` in `api/internal/messaging/nats.go`.
- **Use the server's clock.** Count down with `closes_at - server_now`, not the phone's time.
- **Batch updates.** Keep incoming bids outside React state and commit at most once per animation frame, so a burst doesn't trigger a render per message.
- **The server decides.** `placeBid` can be rejected even if the UI looked valid: show `rejection` and offer `min_next_bid`. Repeating a bid you are already winning with returns success, so retrying after a lost connection is safe.
- **Closing** is automatic. At 0:00 the card waits for the server instead of declaring a winner. The closed state arrives on the same subject with `status: "closed"`; `highest_bidder_id` is the winner (0 if nobody bid).
- **Bid history:** `ListBids` is requested once; each new bid then comes from the live state, with no extra request. If a `version` was skipped or the price was lowered by hand, the list is requested again after a random 0–3 s wait. The history also tells the card that you were outbid after a reload.
- **Names:** bidders appear with their alias, or their number if they have none. Phones (up to 900 px) hide the history (`bid-card.css`).
- **Before production:** NATS needs TLS and a real backend password. Browsers are already limited to subscribing.

---

## 8. Implementation order

1. Finish auth end to end: connect the login mock to `LoginWithProvider` and add Apple. `/login/alias` and the alias on `/account` already use `AccountService`.
2. `/account`: replace the sample card fields with the Stripe Payment Element (SetupIntent), and connect the address to `AccountService`. Pending: copy the address to the Stripe Customer.
3. `/drops` catalog and closed lots: done, read at build time. Pending: sold lots for Brazil.
4. Live bidding on `/drops/[id]`: done, including the bid history.
5. Load test the bid screen with a burst of updates. The backend already has one (`make loadtest`).
6. Deploy: S3 + CloudFront, `api.` and `nats.` subdomains, NATS TLS + auth.
