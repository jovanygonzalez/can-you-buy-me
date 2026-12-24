# Error handling

> Read this before adding or changing an RPC, an HTTP route, or a call from the web. It covers the backend, the contract and the screens.

**In one sentence:** the backend says *what* failed with a typed `reason`; the web decides *what to show*. Nobody compares or displays error messages.

---

## 1. Contract

Every RPC error carries a gRPC code plus an `ErrorDetail` (`proto/v1/errors.proto`):

| Field | Use |
|---|---|
| `reason` | What failed. The web decides with this |
| `fields` | Only with `INVALID_FIELDS` and `ALIAS_TAKEN`: which fields, as a path in the request (`address.postal_code`) |
| `request_id` | The same id as in the server log |

Each reason has exactly one gRPC code (`codeOf` in `api/internal/apperr/apperr.go`):

| gRPC code | Reasons | HTTP | What the web does |
|---|---|---|---|
| `UNAUTHENTICATED` | `SESSION_INVALID`, `ACCOUNT_REMOVED` | 401 | Ends the session and says why |
| `UNAUTHENTICATED` | `LOGIN_REJECTED` | 401 | Text in `/login`; the session is not touched |
| `PERMISSION_DENIED` | `EMAIL_NOT_VERIFIED`, `ACCOUNT_DISABLED` | 403 | Text in `/login` |
| `INVALID_ARGUMENT` | `INVALID_FIELDS` | 400 | Marks the fields |
| `NOT_FOUND` | `AUCTION_NOT_FOUND`, `BIDDER_NOT_FOUND`, `PURCHASE_NOT_FOUND` | 404 | The section's own empty state |
| `ALREADY_EXISTS` | `ALIAS_TAKEN` | 409 | Marks the field |
| `FAILED_PRECONDITION` | `PURCHASE_SHIPPED`, `AUCTION_NOT_ACTIVE`, `AUCTION_ALREADY_OPENED` | 409 | Explains it |
| `UNIMPLEMENTED` | `PROVIDER_DISABLED` | 500 | Text in `/login` |
| `UNAVAILABLE` | `DATABASE_UNAVAILABLE`, `PROVIDER_UNAVAILABLE`, `PAYMENTS_UNAVAILABLE` | 503 | "Our fault", with retry |
| `DEADLINE_EXCEEDED`, `CANCELED` | none | 503 | Retry |
| `INTERNAL` | `INTERNAL` | 500 | "Our fault", with retry |

Rules:

- **An expected outcome is not an error.** `PlaceBid` answers `success=false` with a `BidRejection` when the bid is too low or the auction is not open, because it also returns the new state.
- **`message` is for developers**, in English. The web never shows or compares it.
- **The cause never leaves the server.** It goes to the log with the `request_id`.
- **No personal data in errors or logs.** `PgError.Error()` leaves out the row; do not log its `Detail`.
- An error without `ErrorDetail` (a proxy, an unknown method) is read by its code alone.
- Add `CARD_REQUIRED` and `ADDRESS_REQUIRED` when the backend starts requiring them to bid, not before.

## 2. Reasons per RPC

Any RPC can also return `DATABASE_UNAVAILABLE`, `INTERNAL`, `DEADLINE_EXCEEDED` and `CANCELED`. Any RPC that needs a session can return `SESSION_INVALID`.

| RPC | Session | Own reasons |
|---|---|---|
| `LoginWithProvider` | No | `INVALID_FIELDS`, `PROVIDER_DISABLED`, `PROVIDER_UNAVAILABLE`, `LOGIN_REJECTED`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_DISABLED` |
| `GetAccount` | Yes | `ACCOUNT_REMOVED` |
| `SetAlias` | Yes | `ACCOUNT_REMOVED`, `INVALID_FIELDS`, `ALIAS_TAKEN` (also for reserved ones) |
| `SetProfileVisibility` | Yes | `ACCOUNT_REMOVED` |
| `SuggestAliases` | Yes | None |
| `SaveAddress` | Yes | `ACCOUNT_REMOVED`, `INVALID_FIELDS` |
| `GetAuction`, `ListBids` | No | `AUCTION_NOT_FOUND` |
| `ListAuctions` | No | `INVALID_FIELDS` (`status`) |
| `PlaceBid` | Yes | `ACCOUNT_REMOVED`, `INVALID_FIELDS` (`bid_amount`), `AUCTION_NOT_FOUND`. Otherwise `BidRejection` |
| `ListMyPurchases` | Yes | `ACCOUNT_REMOVED` |
| `SetPurchaseAddress` | Yes | `ACCOUNT_REMOVED`, `INVALID_FIELDS`, `PURCHASE_NOT_FOUND`, `PURCHASE_SHIPPED` |
| `GetProfile` | Optional: an expired one counts as none | `INVALID_FIELDS` (`country_code`), `BIDDER_NOT_FOUND` |
| `GetHeadToHead` | Yes | `ACCOUNT_REMOVED`, `INVALID_FIELDS` (`country_code`), `BIDDER_NOT_FOUND` |
| `ListCollections` | No | `INVALID_FIELDS` (`country_code`) |
| `InitializeStripePayment` | Yes | `ACCOUNT_REMOVED`, `PAYMENTS_UNAVAILABLE` |
| `Ping`, `Check` | No | None |

`PlaceBid` checks the account inside `ApplyBid`, not in the interceptor: under a burst, most bids are rejected in memory without touching the database.

## 3. HTTP routes

| Route | Errors |
|---|---|
| `/admin/*` | `{"error": {"reason", "message", "request_id"}}` with the HTTP code from the table above. Use `writeError` |
| `/webhooks/stripe` | 400: bad signature or body. 500: a temporary failure, so Stripe retries. 200 and a log entry: an event that can never be processed |
| `/health` | 200 while the process is alive |

## 4. Backend

`middleware.ErrorInterceptor` is always the outermost interceptor. It recovers panics (grpc-go does not, and one would stop the whole server), adds the `request_id`, hides causes and logs each error once: `Error` for our failures, `Warn` for timeouts, `Info` for client mistakes.

A handler only returns errors. It does not log them or build a `status`:

```go
user, err := activeUser(ctx, h.queries) // SESSION_INVALID or ACCOUNT_REMOVED
if err != nil {
	return nil, err
}
row, err := h.queries.GetThing(ctx, req.Id)
if errors.Is(err, pgx.ErrNoRows) {
	return nil, apperr.New(apperr.ThingNotFound, "thing not found")
}
if err != nil {
	return nil, fmt.Errorf("get thing %d: %w", req.Id, err) // INTERNAL or DATABASE_UNAVAILABLE
}
```

- `apperr.InvalidField("field", apperr.Required, "...")` for one field; `.WithField` adds more. Report every invalid field at once.
- `apperr.Wrap(reason, message, cause)` when the cause matters in the log.
- Classify errors from other services yourself (Stripe, Google, Apple). Otherwise a network error looks like the database is down.

**To add a reason:** add it to `errors.proto`, run `make proto` and `npm run proto:gen`, add it to the constants and `codeOf` in `apperr.go` (a test fails if you forget), and update the tables above.

## 5. Web

`lib/grpc/errors.ts` is the only place that reads gRPC codes:

```ts
const { kind, reason, fields } = toAppError(error);
```

| `kind` | Meaning |
|---|---|
| `session`, `removed` | The auth interceptor already ended the session |
| `notFound`, `invalid`, `conflict`, `denied` | See the reason |
| `offline` | No internet. If `fetch` gets no answer, the network interceptor checks whether our static site responds |
| `timeout` | More than 8 s (set in `transport.ts`; do not repeat it per call) |
| `server` | Our fault, including when the backend is off |

### Where to show it

Use the first row that applies:

| Situation | Show |
|---|---|
| The user is typing or saving | Text next to the field or button. Keep what they typed |
| Bid not accepted | Notice in the bid card (`RejectionReason`). Read the auction again; never resend the bid by itself |
| Session ended by itself on a private page | `SessionEnded`, through `useRequireSession()` |
| The whole page depends on the data that failed | `ErrorScreen` with `offline` or `serverError` |
| One section failed | `SectionError` |
| The bid card has no price to show | `BidUnavailable`: `connection` or `server` keep retrying, `missing` links to the catalog |
| One value inside a section failed | `InlineError` |
| Secondary data (`GetHeadToHead`, `ListCollections`, `SuggestAliases`) | Nothing. Hide it and call `logError` |

| `ErrorScreen` kind | Used in |
|---|---|
| `notFound` | `404.astro` |
| `sessionExpired`, `accountRemoved` | `/account`, `/account/compras`, `/login/alias` |
| `offline`, `serverError` | `/postor` |

- `ErrorScreen` brings its own `<main>`. An island that can show it must own the page's `<main>` too (see `AccountMain`).
- Preview them in development at `/errores/` plus `no-encontrada`, `cuenta-eliminada`, `sesion-vencida`, `sin-conexion`, `falla`, `seccion` or `fila`. The bid card without a price is at `/drops/[id]?momento=` (`sin-precio`, `falla`, `no-existe`).
- `InlineError` says what failed and what happened to the saved data ("Tu dirección guardada no cambió."). While retrying, keep it on screen with `retrying`; do not go back to "Cargando…".
- Other texts: say what failed, then `failureText(kind, country)`. Never blame the user's connection for our failure.
- Texts for pages that exist in Brazil go in `lib/messages.ts`, in both languages.
- Call `useRetryOnReconnect(kind === "offline", retry)` wherever the offline screen appears: it promises to reload by itself.
- Wrap each island that loads data in `ErrorBoundary`.
- The build (`closed-lots.ts`) must fail on any error rather than publish an incomplete catalog.

## 6. Do not

- Use `status.Error` or `slog.Error` for a request error in a handler.
- Return `err.Error()` to the client. Only `/admin` does, to tell the operator what is wrong in the JSON they sent.
- Import `ConnectError` or `Code` outside `lib/grpc/` (tests can).
- Show or compare `message`.
- Use `UNAUTHENTICATED` for "you may not do this": it ends the session.

`components/HealthCheck.tsx` shows the raw error on purpose: `/health` is a technical page.

## 7. Pending

| Item | Waiting for |
|---|---|
| Connect the card errors in `/account` (built with sample data, see `CardState`) and `CARD_REQUIRED` in `PlaceBid` | Stripe |
| CloudFront: serve `/404.html` with status 404 when S3 answers 403 or 404 | Deploy |
| Review of the Portuguese texts by a native speaker | Before launch |
