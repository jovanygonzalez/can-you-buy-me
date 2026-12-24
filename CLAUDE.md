# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Can You Buy Me** is a real-time auction platform (drop model) MVP focused on validating market traction in Mexico. It supports massive concurrent traffic bursts where thousands of users simultaneously bid on limited-supply items (collectibles, art, limited sneakers) at scheduled drop times.

**Key Philosophy:** MVP-first development. Prioritize the critical bidding flow and user validation. Manual admin operations and future scaling considerations come later.

## Prescribed Tech Stack (Non-Negotiable)

The following technologies are mandated and must be used:

- **Frontend (pages):** Astro (static output) owns every route, the shared layout, and SEO. Landing, catalog/drop pages, and legal pages are almost pure Astro: near-zero JS, indexable, fast first load.
- **Frontend (interactivity):** React islands inside Astro pages (shadcn/ui + Tailwind) — login (OAuth providers only), Stripe card form, countdowns, and the **live bid card** on `/drops/[id]`, a React island mounted with `client:only="react"` next to the static story of the piece.
- **Frontend contract:** TS stubs are generated from `proto/v1/*.proto` with `protoc-gen-es` (`npm run proto:gen` in `/web`). The `.proto` is the single source of truth; models are never hand-duplicated. Session is a JWT in `localStorage`, accessed only through `/web/src/lib/auth.ts`.
- **Backend:** Go (microservices or modular monolith)
- **Client→Server (Writes):** gRPC-Web (bids sent directly from the browser to the Go backend)
- **Server→Client (Reads/Real-time):** WebSockets connected to NATS Core (browsers can only subscribe, never publish)
- **Primary Database:** PostgreSQL (RDS) — users, payments, audit, and **the only authority on bids**: price, leader and closing time change together in one transaction
- **Live updates:** NATS Core, single node. It only broadcasts; it stores and decides nothing
- **Not used for now:** NATS JetStream and Redis. Add them only when a measurement justifies it (see "Why Postgres decides")
- **Infrastructure:** AWS (ECS/Fargate or EC2, S3 + CloudFront, RDS)

**Why Postgres decides:** A bid in the last 2 minutes resets the clock to 2:00, and the auction closes after 2 minutes without bids. With 2 minutes to respond, microseconds don't matter; correctness does. Price and closing time must change atomically, and Postgres already has to store every bid. Keeping the price in NATS KV (the design until December 2026) meant two sources of truth that could disagree. Each country runs its own auction, so bids in one never wait for another. Consider JetStream if several services need to consume bids, and Redis if catalog reads overload Postgres.

**Why Astro + React:** Landing and drop pages must be indexable, fast on mid-range phones over mobile data, and produce per-drop link previews (WhatsApp/Facebook crawlers generally don't run JS) — Astro gives that with static HTML. Everything interactive is React, so there is one project, one build, one language, and one set of design tokens. Flutter Web was dropped in December 2026, before any screen was built: it added a multi-MB payload, a second toolchain, and duplicated tokens/stubs for a single screen. See `docs/FRONTEND_ARCHITECTURE.md` for the screen list and integration plan. The "no REST intermediaries for real-time" rule still holds: the bid path is gRPC-Web + WebSocket→NATS, never REST.

## Development Phases (In Priority Order)

### Phase 1: Trust & Money (Critical Path)
- Sign-in with OAuth providers only (Google, then Apple), exchanged for our own JWT. No passwords or email sign-in
- Stripe Setup Intents integration (validate payment method without pre-auth)
- PostgreSQL schema for users and payment metadata
- Minimal auth backend endpoints (gRPC)

### Phase 2: Auction Engine (Core Value)
- Auction data in PostgreSQL (manually managed for MVP); text and photos of each piece in the repo, published with a deploy and joined by `id`
- gRPC-Web bid handler in Go backend
- NATS Core broadcast for live bid updates
- WebSocket connection from the React bid screen to NATS for real-time streams
- Automatic close after 2 minutes without bids; manual open, extend and early close via `/admin/*`

### Phase 3: Infrastructure & Deployment
- Docker containerization for Go and NATS
- AWS ECS/Fargate or EC2 deployment
- S3 + CloudFront for the static Astro build
- RDS PostgreSQL setup

### Phase 4: Peripheral (Low Priority)
- Admin dashboard (not required for MVP)
- Automated charge logic (handle manually via Stripe dashboard)
- Contact/support forms (use Google Forms or simple email)

## MVP Constraints & Manual Operations

The MVP deliberately relies on manual/admin operations to reduce scope:

1. **Auction timing:** Opening is manual (`/admin/open-auction` with a closing time). Closing is automatic. `/admin/extend-auction` and `/admin/close-auction` are for emergencies.
2. **Charging:** No automatic payment capture. Closing an auction creates the purchase as `pending`; admin charges via Stripe dashboard the next day and marks it as paid, and later as shipped, with SQL (`api/docs/DATABASE.md`). In development `SIMULATE_PAYMENTS=true` marks it as paid on closing; the server refuses to start with it in production.
3. **Catalog management:** No admin UI. The auction is inserted with SQL using an explicit `id`; the text and photos of the piece live in `web/src/content/pieces/<id>-<name>/` (guide in its `README.md`). Deploy the page before opening the auction. Steps in `api/docs/DATABASE.md`.
4. **No complex fund retention:** Don't implement pre-auth or hold logic during bids. Just verify Stripe has a valid card on file.
5. **Support:** Use external tools (Google Forms, mailto links) rather than custom ticketing.

**Rationale:** Every hour spent on admin tooling delays validation of the core bidding loop.

## Architecture Highlights

### Real-Time Flow
```
React bid screen → gRPC-Web → Go (one queue per auction) → PostgreSQL transaction
                                                             lock auction → check clock and
                                                             amount → save bid → move clock
                                                                  ↓ after commit
                                                             NATS Core: auction.<id>.state
                                                                  ↓ WebSocket
                                                             All connected clients
```

- **The server clock is Postgres**, read after getting the lock. Past `closes_at` no bid gets in, even if the closer hasn't run yet.
- **Winning creates the purchase** in the same transaction that closes the auction (table `purchases`, one per auction).
- **The closer** (`internal/auction/closer.go`) checks every second. After a restart or more than 10 s without reaching the database, it gives 2 full minutes to whatever was about to close.
- **Lost updates heal themselves:** each message carries the full state and a `version`, and is repeated every 5 s.

### Data Flow Patterns
- **Writes (bids, registration):** gRPC-Web → Go handler → PostgreSQL → NATS broadcast (bids only)
- **Reads (price, clock, status):** Browser → Go → PostgreSQL. Text and photos come from the static HTML. `GetAuction`, `ListAuctions`, `ListBids`, `GetProfile` and `ListCollections` are public
- **Real-time (live updates):** NATS Core over WebSocket → React bid screen

## Future Scaling Vision (Post-MVP)

Once the MVP validates the market:

1. **Event Sourcing + CQRS:** Add NATS JetStream as an event log if several services need to consume bids.
2. **Multi-country expansion:** Geographic routing via NATS subject partitioning across regional superclusteres.
3. **Intelligent bidding:** Dynamic hold logic and tie-breaking automation.
4. **Cryptographic audit:** Tamper-evident bid history for dispute resolution and legal compliance.

**Constraint:** Do not over-architect for these goals during MVP. Build foundations (clean event flow, idempotent handlers, audit trail) but avoid premature Event Sourcing framework setup.

## Key Integration Points

### Stripe
- **Setup Intents:** Validate and store payment methods without charging.
- **Manual charging:** For MVP, use Stripe dashboard to process charges. Future: automate.
- **Documentation:** https://stripe.com/docs/payments/setup-intents

### NATS Core
- **Single node for MVP.** If it goes down, bids keep working; only live updates pause.
- **Subject:** `auction.<id>.state`, with the full state of the auction.
- **Permissions:** browsers connect without credentials and can only subscribe. Only the backend publishes.

### gRPC-Web
- **Browser integration:** Use Connect-ES with `createGrpcWebTransport` (never `createConnectTransport`: the backend handler only speaks gRPC-Web); ensure TLS for production.
- **Proto definition:** Define services early (LoginWithProvider, PlaceBid, etc.); regenerate TS and Go stubs from proto.

## Development Guidelines

### Code Organization (Go Backend)
```
/cmd/server/main.go          # Entry point
/internal/apperr/            # Errors the client can see: one code per reason (docs/ERROR_HANDLING.md)
/internal/auth/              # JWT, user validation
/internal/account/           # Alias and delivery address rules (MX, BR)
/internal/auction/           # Bidding engine: rules, per-auction queue, automatic close, purchase of the winner
/internal/profile/           # Public profile: when a bidding habit can be shown
/internal/messaging/         # NATS Core broadcast
/internal/stripe/            # Stripe Setup Intent and charge handlers
/internal/db/                # PostgreSQL migrations and queries
/proto/                       # .proto definitions for gRPC-Web
/migrations/                  # SQL migration files
```

### Code Organization (Monorepo)
```
/api/                         # Go backend (gRPC-Web + NATS + Postgres)
/web/                         # Astro + React — the entire frontend
/proto/v1/                    # Shared .proto contract (Go + TS generated from here)
```

### Code Organization (Frontend — `/web/`)
```
/web/src/pages/              # File-based routes: index, como-funciona, privacidad, login, login/alias, account/index, account/compras, postor, 404, drops/index, drops/pagina/[page], drops/[id], br/drops/index, br/drops/[id]
/web/src/layouts/            # Shared Astro layout (head, SEO, global styles)
/web/src/components/         # React islands (forms, countdowns) and Astro components
/web/src/components/ui/      # shadcn/ui primitives
/web/src/components/site-header.astro # Header of every page; session-menu.tsx is its "Entrar" / account menu
/web/src/components/live/    # Bid card (six styles), turntable, fireworks
/web/src/components/login/   # /login and /login/alias: provider buttons, alias form
/web/src/components/landing/ # Landing (/): auction bar, hero, category wall, sold lots
/web/src/components/how-it-works/ # /como-funciona: costs, rules, closing clock, FAQ
/web/src/components/catalog/ # Catalog (/drops): current auction, search, pagination
/web/src/components/piece/   # /drops/[id]: live drop, closed lot, shared sections
/web/src/components/account/  # /account: card, address, alias, current purchase
/web/src/components/profile/  # Public profile (/postor): shelf, live slot, head to head
/web/src/components/errors/  # Error screens, section and inline errors, ErrorBoundary; previews at /errores/ (dev only)
/web/src/components/purchases/ # Purchase cards, progress steps, address form (/account/compras)
/web/src/lib/grpc/           # Generated TS stubs (gen/), transport, interceptors, typed clients; errors.ts reads every backend error
/web/src/lib/connection.ts   # Offline or backend down; retry when the connection returns
/web/src/content/pieces/     # One folder per piece: pieza.yaml + photos. The number in the folder name is the auction id
/web/src/content.config.ts   # Schema of pieza.yaml; an invalid piece stops the build
/web/src/lib/pieces.ts       # Reads the pieces at build time: getPieces(), getPiece(id), getCurrentPiece(country)
/web/src/lib/closed-lots.ts  # Sold lots and their bids, read from the backend at build time: the build needs the backend running
/web/src/lib/mock/           # Simulated bid card and current auction (`?momento=`, `?subasta=`), purchases and account (`?etapa=`, `?cuenta=`), public profiles (`?perfil=`), all dev only; the card in /account has no backend yet. session.ts: alias, and sign-in for providers without a client ID (dev only)
/web/src/lib/testing/        # Simulated backend, NATS and clock, for tests only
/web/src/lib/auth.ts         # Session in localStorage: JWT, provider, expiry
/web/src/lib/use-session.ts  # Session state for islands: useSession, useUserId, useRequireSession
/web/src/lib/providers/      # Google and Apple sign-in: each returns an id_token
/web/src/lib/next-path.ts    # Return path after login (same-origin only) and pending bid amount
/web/src/lib/market.ts       # Path, currency, number format and language per country (MX, BR) — SINGLE source
/web/src/lib/messages.ts     # Texts in Spanish and Portuguese for pages that exist in both countries
/web/src/lib/nats.ts         # NATS WebSocket subscription
/web/src/lib/live-auction.ts # LiveAuction: what the bid card shows, real or simulated
/web/src/lib/auction-feed.ts # State of an auction (GetAuction + NATS), shared by all islands of a page
/web/src/lib/bid-history.ts  # Bid history: ListBids + new bids from the feed (bid card only)
/web/src/lib/bidder.ts       # Public name of a bidder: alias or number
/web/src/lib/use-live-auction.ts # Bid card: feed + history + PlaceBid
/web/src/lib/use-current-auction.ts # Landing, catalog and country switcher
/web/src/lib/current-auction-ids.ts # Which auction each country has now — edit when publishing a new piece
/web/src/lib/purchases.ts    # What the user won (PurchaseService): usePurchases, stages
/web/src/lib/profile.ts      # Public profile (ProfileService): useProfile, useCrossings, useCollections
/web/src/lib/purchase-pieces.ts # Build only: title and photo of each piece for those pages
/web/src/lib/address.ts      # Delivery address of the account, one per country: useAddress
/web/src/lib/stripe.ts       # Stripe.js Elements + SetupIntent flow — to be created in Phase 1
/web/src/styles/global.css   # Tailwind theme + design tokens — SINGLE source
```

### Error Handling
Read `docs/ERROR_HANDLING.md` before adding or changing an RPC, an HTTP route, or a call from the web. In short:
- **Go:** handlers return `apperr` errors or `fmt.Errorf("...: %w", err)`. No `status.Error`, no logging of request errors, no causes sent to the client.
- **Web:** read errors only with `toAppError` (`lib/grpc/errors.ts`). Never show or compare the backend's `message`.
- **New reason:** add it to `proto/v1/errors.proto` and to the tables in that document.

### Database First
- **PostgreSQL migrations:** Version all schema changes. Start minimal (users, auctions, bids, payments).
- **Audit trail:** Every bid and charge attempt logged with timestamp and user ID.
- **No premature optimization:** Single table for bids is fine; normalization can follow once you understand query patterns.

### Testing
- **Unit tests on Go:** Critical for auction logic (bid validation, tie-breaking, state transitions).
- **Integration tests:** `make test-integration` runs the engine against a real PostgreSQL (`auction_test`): bid races, close races, downtime. Mocks would hide the locking, which is what matters.
- **React:** Focus on bid screen state (outbid, reconnect, auction closed) and UI responsiveness under bid bursts, not gRPC plumbing (mock the services). `npm test` runs Vitest: `*.test.ts` next to the file it tests, with the simulated backend, NATS and clock in `web/src/lib/testing/`. Do not test static pages or styles.

- **CI:** `.github/workflows/ci.yml` runs on every PR and on pushes to `main` and `dev`: stubs up to date, format, types, web tests, and Go tests with PostgreSQL. It does not run `npm run build`, which needs the backend.
- **Prettier and spaces:** in `.astro` files, check that a line break before or after an inline tag (`<a>`, `<strong>`) does not add or remove a visible space.

### Secrets & Deployment
- **Environment variables:** Stripe API keys, JWT secret, database credentials, NATS connection strings.
- **No secrets in code:** Use `.env` or AWS Secrets Manager in production.
- **Docker:** Build single images for Go and NATS; use docker-compose for local dev.

## Common Commands (To Be Implemented)

Once the project structure is in place:

```bash
# Backend (Go)
go mod tidy                    # Update dependencies
go run ./cmd/server/main.go    # Run backend locally
go test ./...                  # Run all tests
make rehearse                  # Reopen a local auction and bid against a rival, to win with your account
go test ./internal/auction -v  # Run auction tests verbosely
go build -o bin/server ./cmd/server/main.go  # Build binary

# Frontend (Astro + React) — run from /web
npm install                    # Install dependencies
npm run dev                    # Dev server on http://localhost:4321
npm run build                  # Static build to /web/dist
npm run proto:gen              # Regenerate TS stubs from /proto (commit the result)
npm run check                  # Type-check, including .astro files
npm test                       # Vitest
npm run format                 # Prettier; run before committing

# Database
psql postgresql://user:pass@localhost/auction_db -f migrations/001_init.sql  # Apply migrations

# Docker & Local Dev
docker-compose up              # Start local NATS and Postgres
docker-compose down            # Tear down local services
```

## Red Flags & Constraints

1. **Don't build admin panels yet.** If you're tempted to add item management UI, resist. Manual SQL inserts are faster.
2. **Don't implement complex payment hold logic.** Stripe Setup Intents + manual charging is sufficient for MVP.
3. **Don't over-engineer NATS clustering.** Single node is fine. Architect for multi-node, but don't deploy it until you need it.
4. **Don't skip audit logging.** Every bid, registration, and payment attempt must be logged with timestamp and user ID (future compliance requirement).
5. **Test under load early.** `make loadtest` (`api/cmd/loadtest`) simulates bursts, sustained bidding on several auctions, and WebSocket viewers. Run it after touching the engine. Results in `api/docs/ARCHITECTURE.md`.
6. **Keep static pages static.** Default to Astro; add a React island only where the page reacts to the user or to live data. Don't turn the landing or catalog into a client-rendered app — that throws away the SEO and fast load Astro is there for.
7. **Never bake live data into HTML.** Pages are generated at build time, so current price and auction status must be fetched in the browser.
8. **One design-token source, one origin.** Colors/typography/spacing live in `/web/src/styles/global.css` — never define them elsewhere. Serve all pages from the **same domain** so the JWT in `localStorage` is available everywhere.

## References

- **README.md:** Business context, user flow, and full technical vision.
- **docs/ERROR_HANDLING.md:** Error standard for backend, contract and screens.
- **Stripe Docs:** https://stripe.com/docs/payments/setup-intents
- **gRPC-Web:** https://grpc.io/docs/platforms/web/
- **NATS Core:** https://docs.nats.io/nats-concepts/core-nats
- **Astro islands:** https://docs.astro.build/en/concepts/islands/
- **React:** https://react.dev

## Future Updates to This File

As the codebase grows:
- Document actual repository structure and entry points.
- Add specific build/test/deployment commands.
- Record architectural decisions and rationale (ADRs).
- Update as the MVP validates and new phases begin.
