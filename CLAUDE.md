# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Can You Buy Me** is a real-time auction platform (drop model) MVP focused on validating market traction in Mexico. It supports massive concurrent traffic bursts where thousands of users simultaneously bid on limited-supply items (collectibles, art, limited sneakers) at scheduled drop times.

**Key Philosophy:** MVP-first development. Prioritize the critical bidding flow and user validation. Manual admin operations and future scaling considerations come later.

## Prescribed Tech Stack (Non-Negotiable)

The following technologies are mandated and must be used:

- **Frontend (pages):** Astro (static output) owns every route, the shared layout, and SEO. Landing, catalog/drop pages, and legal pages are almost pure Astro: near-zero JS, indexable, fast first load.
- **Frontend (interactivity):** React islands inside Astro pages (shadcn/ui + Tailwind) — login/register forms, Stripe card form, countdowns, and the **live bid card** on `/drops/[id]`, a React island mounted with `client:only="react"` next to the static story of the piece.
- **Frontend contract:** TS stubs are generated from `proto/v1/*.proto` with `protoc-gen-es` (`npm run proto:gen` in `/web`). The `.proto` is the single source of truth; models are never hand-duplicated. Session is a JWT in `localStorage`, accessed only through `/web/src/lib/auth.ts`.
- **Backend:** Go (microservices or modular monolith)
- **Client→Server (Writes):** gRPC-Web (bids sent directly from the browser to the Go backend)
- **Server→Client (Reads/Real-time):** WebSockets connected to NATS (browsers subscribe with NATS Core; JetStream persists the stream server-side)
- **Read Cache:** Redis (ElastiCache) for static catalog, prevents thundering herd
- **Primary Database:** PostgreSQL (RDS) for users, payment tracking, audit
- **Message Bus:** NATS JetStream (single node for MVP, scales to 3+ nodes later)
- **Infrastructure:** AWS (ECS/Fargate or EC2, S3 + CloudFront, RDS, ElastiCache)

**Why this stack:** Designed to handle microsecond-latency pub/sub to thousands of concurrent clients during drop events. NATS JetStream is the single source of truth for auction events and enables future Event Sourcing + CQRS evolution.

**Why Astro + React:** Landing and drop pages must be indexable, fast on mid-range phones over mobile data, and produce per-drop link previews (WhatsApp/Facebook crawlers generally don't run JS) — Astro gives that with static HTML. Everything interactive is React, so there is one project, one build, one language, and one set of design tokens. Flutter Web was dropped in December 2026, before any screen was built: it added a multi-MB payload, a second toolchain, and duplicated tokens/stubs for a single screen. See `docs/FRONTEND_ARCHITECTURE.md` for the screen list and integration plan. The "no REST intermediaries for real-time" rule still holds: the bid path is gRPC-Web + WebSocket→NATS, never REST.

## Development Phases (In Priority Order)

### Phase 1: Trust & Money (Critical Path)
- User registration and authentication (JWT-based)
- Stripe Setup Intents integration (validate payment method without pre-auth)
- PostgreSQL schema for users and payment metadata
- Minimal auth backend endpoints (gRPC)

### Phase 2: Auction Engine (Core Value)
- Static catalog loaded into Redis (manually managed for MVP)
- gRPC-Web bid handler in Go backend
- NATS JetStream pub/sub for live bid updates
- WebSocket connection from the React bid screen to NATS for real-time streams
- Manual auction open/close via admin endpoint (e.g., `/admin/close-auction`)

### Phase 3: Infrastructure & Deployment
- Docker containerization for Go and NATS
- AWS ECS/Fargate or EC2 deployment
- S3 + CloudFront for the static Astro build
- RDS PostgreSQL and ElastiCache Redis setup

### Phase 4: Peripheral (Low Priority)
- Admin dashboard (not required for MVP)
- Automated charge logic (handle manually via Stripe dashboard)
- Contact/support forms (use Google Forms or simple email)

## MVP Constraints & Manual Operations

The MVP deliberately relies on manual/admin operations to reduce scope:

1. **Auction timing:** No auto-start/stop. Use manual endpoint to open and close auctions.
2. **Charging:** No automatic payment capture. Admin manually processes charges via Stripe dashboard the next day.
3. **Catalog management:** Items loaded via SQL scripts or direct Redis insertion, not an admin UI.
4. **No complex fund retention:** Don't implement pre-auth or hold logic during bids. Just verify Stripe has a valid card on file.
5. **Support:** Use external tools (Google Forms, mailto links) rather than custom ticketing.

**Rationale:** Every hour spent on admin tooling delays validation of the core bidding loop.

## Architecture Highlights

### Real-Time Flow
```
React bid screen → gRPC-Web → Go Backend → Validates & Publishes to NATS JetStream
                                              ↓
                                         Redis (Catalog Cache)
                                              ↓
                                         PostgreSQL (Audit/History)
                                              ↓
                                         NATS broadcast to all WebSocket connections
                                              ↓
                                         All connected clients see bid update (milliseconds)
```

### Data Flow Patterns
- **Writes (bids, registration):** gRPC-Web → Go handler → NATS publish → PostgreSQL audit
- **Reads (catalog, current bid):** Browser → Go → Redis cache (fast) + PostgreSQL fallback
- **Real-time (live updates):** NATS JetStream → NATS Core over WebSocket → React bid screen

## Future Scaling Vision (Post-MVP)

Once the MVP validates the market:

1. **Event Sourcing + CQRS:** Use NATS JetStream as the immutable log; separate read and write models.
2. **Multi-country expansion:** Geographic routing via NATS subject partitioning across regional superclusteres.
3. **Intelligent bidding:** Dynamic hold logic and tie-breaking automation.
4. **Cryptographic audit:** Leverage NATS JetStream as source of truth for dispute resolution and legal compliance.

**Constraint:** Do not over-architect for these goals during MVP. Build foundations (clean event flow, idempotent handlers, audit trail) but avoid premature Event Sourcing framework setup.

## Key Integration Points

### Stripe
- **Setup Intents:** Validate and store payment methods without charging.
- **Manual charging:** For MVP, use Stripe dashboard to process charges. Future: automate.
- **Documentation:** https://stripe.com/docs/payments/setup-intents

### NATS JetStream
- **Single node for MVP:** Sufficient for thousands of concurrent clients on one drop event.
- **Subject naming:** Design subjects hierarchically (e.g., `auctions.{auctionID}.bids`) for future multi-country expansion.
- **Persistence:** Enable JetStream durability; all bid events are audit-critical.

### gRPC-Web
- **Browser integration:** Use Connect-ES with `createGrpcWebTransport` (never `createConnectTransport`: the backend handler only speaks gRPC-Web); ensure TLS for production.
- **Proto definition:** Define services early (Register, Login, PlaceBid, etc.); regenerate TS and Go stubs from proto.

## Development Guidelines

### Code Organization (Go Backend)
```
/cmd/server/main.go          # Entry point
/internal/auth/              # JWT, user validation
/internal/auction/           # Bidding logic, NATS publishing
/internal/stripe/            # Stripe Setup Intent and charge handlers
/internal/cache/             # Redis client and catalog ops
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
/web/src/pages/              # File-based routes: index, como-funciona, login, login/alias, register, account/index, account/compras, drops/index, drops/pagina/[page], drops/[id], br/drops/index, br/drops/[id]
/web/src/layouts/            # Shared Astro layout (head, SEO, global styles)
/web/src/components/         # React islands (forms, countdowns) and Astro components
/web/src/components/ui/      # shadcn/ui primitives
/web/src/components/live/    # Bid card (six styles), turntable, fireworks
/web/src/components/login/   # /login and /login/alias: provider buttons, alias form
/web/src/components/landing/ # Landing (/): auction bar, hero, category wall, sold lots
/web/src/components/how-it-works/ # /como-funciona: costs, rules, closing clock, FAQ
/web/src/components/catalog/ # Catalog (/drops): current auction, search, pagination
/web/src/components/piece/   # /drops/[id]: live drop, closed lot, shared sections
/web/src/components/account/  # /account: card, address, alias, current purchase
/web/src/components/purchases/ # Purchase cards, progress steps, address form (/account/compras)
/web/src/lib/grpc/           # Generated TS stubs (gen/), transport, interceptors, typed clients
/web/src/lib/mock/           # Simulated drop + auction (/drops/7, /br/drops/8), closed lots (/drops), purchases (/account/compras), account (/account) and session (/login); no backend yet
/web/src/lib/auth.ts         # JWT read/write in localStorage
/web/src/lib/next-path.ts    # Return path after login (same-origin only) and pending bid amount
/web/src/lib/market.ts       # Path, currency, number format and language per country (MX, BR) — SINGLE source
/web/src/lib/messages.ts     # Texts in Spanish and Portuguese for pages that exist in both countries
/web/src/lib/nats.ts         # NATS WebSocket subscription — to be created in Phase 2
/web/src/lib/stripe.ts       # Stripe.js Elements + SetupIntent flow — to be created in Phase 1
/web/src/styles/global.css   # Tailwind theme + design tokens — SINGLE source
```

### Database First
- **PostgreSQL migrations:** Version all schema changes. Start minimal (users, auctions, bids, payments).
- **Audit trail:** Every bid and charge attempt logged with timestamp and user ID.
- **No premature optimization:** Single table for bids is fine; normalization can follow once you understand query patterns.

### Testing
- **Unit tests on Go:** Critical for auction logic (bid validation, tie-breaking, state transitions).
- **Integration tests:** gRPC server + mock NATS, Redis, PostgreSQL. Simulate bid races.
- **React:** Focus on bid screen state (outbid, reconnect, auction closed) and UI responsiveness under bid bursts, not gRPC plumbing (mock the services).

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
go test ./internal/auction -v  # Run auction tests verbosely
go build -o bin/server ./cmd/server/main.go  # Build binary

# Frontend (Astro + React) — run from /web
npm install                    # Install dependencies
npm run dev                    # Dev server on http://localhost:4321
npm run build                  # Static build to /web/dist
npm run proto:gen              # Regenerate TS stubs from /proto

# Database
psql postgresql://user:pass@localhost/auction_db -f migrations/001_init.sql  # Apply migrations

# Docker & Local Dev
docker-compose up              # Start local NATS, Redis, Postgres
docker-compose down            # Tear down local services
```

## Red Flags & Constraints

1. **Don't build admin panels yet.** If you're tempted to add item management UI, resist. Manual SQL inserts are faster.
2. **Don't implement complex payment hold logic.** Stripe Setup Intents + manual charging is sufficient for MVP.
3. **Don't over-engineer NATS clustering.** Single node is fine. Architect for multi-node, but don't deploy it until you need it.
4. **Don't skip audit logging.** Every bid, registration, and payment attempt must be logged with timestamp and user ID (future compliance requirement).
5. **Test under load early.** Build a load test harness (locust, k6, or ghz) that simulates 1000+ concurrent bids. This is not "nice to have"—it's the core validation.
6. **Keep static pages static.** Default to Astro; add a React island only where the page reacts to the user or to live data. Don't turn the landing or catalog into a client-rendered app — that throws away the SEO and fast load Astro is there for.
7. **Never bake live data into HTML.** Pages are generated at build time, so current price and auction status must be fetched in the browser.
8. **One design-token source, one origin.** Colors/typography/spacing live in `/web/src/styles/global.css` — never define them elsewhere. Serve all pages from the **same domain** so the JWT in `localStorage` is available everywhere.

## References

- **README.md:** Business context, user flow, and full technical vision.
- **Stripe Docs:** https://stripe.com/docs/payments/setup-intents
- **gRPC-Web:** https://grpc.io/docs/platforms/web/
- **NATS JetStream:** https://docs.nats.io/nats-concepts/jetstream
- **Astro islands:** https://docs.astro.build/en/concepts/islands/
- **React:** https://react.dev

## Future Updates to This File

As the codebase grows:
- Document actual repository structure and entry points.
- Add specific build/test/deployment commands.
- Record architectural decisions and rationale (ADRs).
- Update as the MVP validates and new phases begin.
