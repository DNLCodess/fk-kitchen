# Phase 2: Checkout and Paystack Payments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A customer can check out (pickup), pay through Paystack, and track the order. Every paid order is reliably marked paid, by webhook, on return to the site, or by reconciliation. Unpaid orders expire.

**Architecture:**
- **Server services own all of the logic.** Under `src/server/`: `checkout/`, `payments/`, `jobs/`, `tracking/` and `security/`. Route handlers and server actions are thin wrappers over them.
- **Multi-row writes are atomic Postgres functions** called by RPC (supabase-js has no transactions). These are `create_order`, `claim_jobs` and `hit_rate_limit`. The Paystack confirmation path reuses phase 1's `transition_order`.
- **Paystack sits behind a `PaystackClient` interface.** It has an HTTP implementation and a fake. The fake is used in tests and in local development when no key is set.
- **Side effects go through the `jobs` outbox.** A runner drains it, kicked by `after()` and by a cron tick.

**Tech Stack:** Next.js 16.4 (App Router, Cache Components, `after()`), Supabase Postgres (RPC functions, pg_cron + pg_net at deploy), Zod 4, Vitest, Node `crypto` (HMAC-SHA512, SHA-256, randomBytes).

**Spec:** `docs/superpowers/specs/2026-11-29-fk-kitchen-ordering-design.md`. Phase 2 covers FR-5 to FR-14a, FR-34 to FR-37, §8.1–8.2, §9.1–9.2, §10, §12, E1–E21 and E44–E53. Also read the phase 1 plan `docs/superpowers/plans/2026-11-29-01-foundation.md` and its progress log for existing conventions.

## Scope decisions (owner to confirm when reviewing this plan)

- **D1. Pickup only, until phase 4.** Delivery quotes, the map pin and rider booking are phase 4.
  - Phase 2's checkout service already accepts `fulfillment: 'delivery'` with a `quoteId` and validates it against `delivery_quotes` (expiry, single use, fee). So phase 4 only adds the quote endpoint, the map and booking.
  - Until then the UI honours `store_settings.delivery_enabled`. Task 11 sets it to `false` in the live database, which shows pickup only.
- **D2. Fake Paystack for local development.** When `PAYSTACK_SECRET_KEY` is empty and `APP_ENV !== 'production'`, a `FakePaystackClient` is used.
  - Its authorization URL is a dev-only page, `/dev/paystack/[reference]`, with "Pay successfully", "Leave pending" and "Fail" buttons. That page returns 404 in production.
  - Real Paystack test keys are only needed for the final sandbox check in Task 13.
- **D3. The cron trigger is switched on at deploy.**
  - pg_cron + pg_net need the deployed URL. Task 7 ships the `schedule_job_runner(url, secret)` SQL function but does not call it.
  - Locally, `pnpm jobs:tick` calls the runner every 30 seconds.
  - Until deploy, the paths to `paid` are the webhook (once deployed), verify-on-return, and `after()`-kicked jobs.
- **D4. Single database.** FK-Kitchen is both dev and production (owner decision). Every integration test:
  - creates rows marked `customer_phone = TEST_PHONE` (`+2348000000000`)
  - deletes them in `afterAll`
  - never asserts live business values.

## Global Constraints

- Money is integer kobo everywhere. Totals come from `computeTotals(subtotalKobo, deliveryFeeKobo)` (phase 1, `src/lib/paystack-fee.ts`). The client never sends prices, only `{id, qty}` and `expectedTotalKobo`.
- Order expiry: `expires_at = min(created_at + 30 min, quote.expires_at)`. **Pending grace:** while Paystack reports the payment as ongoing, the order is not expired until `created_at + 90 min` (FR-14).
- Order status changes only through `transitionOrder()` (phase 1, `src/server/orders/transition.ts`). Nothing else writes `orders.status`.
- **Paystack:**
  - Amounts are in kobo, the currency is `NGN`, and timeouts are 10s.
  - `paid` only when the verified `status === 'success'`, `amount === payments.amount_kobo` and `currency === 'NGN'` (FR-13).
  - The webhook signature is HMAC-SHA512 of the **raw** body with the secret key, in the `x-paystack-signature` header (NFR-S1).
- **Tracking token:** 32 random bytes (≥128-bit, E39), base64url. Only its SHA-256 hex is stored, in `orders.tracking_token_hash`.
- **Order ref:** `FK-` plus 4 characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (no 0, 1, I, L or O), matching the mockups' `FK-4M8D`. Retry on a unique violation, up to 5 times.
- Phone numbers are validated and stored as +234 through `normalizeNigerianPhone` (phase 1). Non-Nigerian numbers are rejected (E6).
- **Rate limits** (NFR-S3), each a fixed window via `hit_rate_limit`:
  - checkout: 10/min per IP and 5/min per phone
  - track lookup: 5/10 min per IP
  - verify ("Check payment" / "I've sent the money"): 6/min per order.
- **Job retry schedules** (§12):
  - `process_paystack_event`: 5 attempts, waiting 1, 2, 5, 10 and 30 minutes, then `dead`.
  - Generic default: 3 attempts, waiting 1, 5 and 15 minutes.
- **Reconciliation** (§10.2) verifies each `pending_payment` order once it is at least 2 minutes old, again at 5, 10 and 30 minutes, once more at expiry, and then every minute while Paystack reports the payment as pending, until the 90-minute grace runs out.
- Customer pages are `noindex`: `/checkout`, `/track/*` and `/dev/*` (FR-41).
- **UI follows `docs/design/mockups/screens-1-ordering.html` and `screens-2-after.html`, and the owner's UI rules:**
  - Buttons never wrap (`whitespace-nowrap`), and pairs stack when tight.
  - Leave at least 16px between a photo and its text.
  - Text contrast is AA. Tap targets are at least 44px.
- Copy is sentence case, written the way the mockups write it. Errors never blame the customer and always offer a next step (usually WhatsApp).
- **Next.js 16:**
  - Read `node_modules/next/dist/docs/` before using any API: `after`, route handlers, server actions, `cookies`, `connection`.
  - Cache Components is on, so no `export const dynamic` or `revalidate`.
  - Anything reading the request goes inside `<Suspense>`, or is a route handler.

## Review Focus

1. **The customer pays, then closes the browser, and the webhook is delayed.** The order must still become `paid` through reconciliation, and must not expire while Paystack says "ongoing". Task 9 test: `reconcile marks paid an order whose customer never returned`.
2. **Pay is tapped twice, or the page is refreshed mid-redirect.** Exactly one order and one Paystack reference, and the same `authorizationUrl` returned. Task 5 test: `same idempotencyKey returns the same order and URL`, run with two concurrent calls.
3. **A webhook and verify-on-return arrive at the same moment.** One `paid` transition, one `order_events` row, no error shown to the customer. Task 6 test: `concurrent confirmations produce one paid event`.
4. **The tracking page is opened in a different browser** (a bank app's in-app browser) with no device storage. It must work from the URL token alone. Task 12 test: `track page renders from token with empty storage`.
5. **The kitchen closes while the customer is on Paystack.** A payment for an order created while open is honoured (FR-37), with no `STORE_CLOSED` after payment. Task 6 test: `confirmation ignores store hours`.

---

## File Structure

```
supabase/migrations/<ts>_*.sql                    hit_rate_limit (T2); create_order + payments columns (T3);
                                                  claim_jobs/complete_job/fail_job/schedule_job_runner (T7)
src/lib/env.ts                                    zod-validated env + key/environment assertion (E21)
src/config/payments.ts                            (modify) expiry/grace/reconcile/retry constants
src/server/security/tokens.ts                     tracking token + hash, order ref generator
src/server/security/rate-limit.ts                 rateLimit(key, limit, windowSec)
src/server/security/request.ts                    clientIp(headers)
src/server/payments/paystack/types.ts             PaystackClient interface + zod schemas
src/server/payments/paystack/http.ts              HttpPaystackClient
src/server/payments/paystack/fake.ts              FakePaystackClient (in-memory + DB-backed for dev page)
src/server/payments/paystack/signature.ts         verifyPaystackSignature
src/server/payments/paystack/index.ts             getPaystackClient()
src/server/checkout/schema.ts                     CheckoutInput zod schema
src/server/checkout/checkout.ts                   previewCheckout(), checkout()
src/server/payments/confirm.ts                    applyVerification()
src/server/payments/verify-order.ts               verifyOrderPayment(orderId, via)
src/server/jobs/{queue.ts,runner.ts,handlers.ts}  enqueue, runDueJobs, handler registry
src/server/payments/reconcile.ts                  reconcilePayments(), expireOrders()
src/server/tracking/tracking.ts                   getTrackingView(token), lookupOrder(phone, ref)
src/app/api/checkout/route.ts                     POST checkout
src/app/api/webhooks/paystack/route.ts            POST webhook
src/app/api/jobs/run/route.ts                     POST runner (secret header)
src/app/(public)/checkout/...                     checkout UI (details → review → states)
src/app/(public)/track/[token]/...                tracking UI
src/app/(public)/track/page.tsx                   lookup UI
src/app/dev/paystack/[reference]/page.tsx         fake checkout (non-production only)
src/components/payment/payment-in-progress.tsx    banner + device storage helpers
scripts/jobs-tick.ts                              local cron substitute
```

---

### Task 1: Environment validation and payment constants

**Files:**
- Create: `src/lib/env.ts`
- Modify: `src/config/payments.ts`, `.env.example`
- Test: `tests/unit/env.test.ts`

**Interfaces:**
- Produces:
  - `serverEnv(): ServerEnv`, memoised. `ServerEnv = { appEnv: 'local'|'preview'|'production'; supabaseUrl: string; supabaseSecretKey: string; paystackSecretKey: string | null; jobsSecret: string; siteUrl: string }`
  - `parseServerEnv(raw: Record<string,string|undefined>): ServerEnv`, which is pure and is what the tests call.
  - In `config/payments.ts`: `ORDER_TTL_MIN = 30`, `PENDING_GRACE_MIN = 90`, `RECONCILE_STEPS_MIN = [2, 5, 10, 30]`, `PAYSTACK_TIMEOUT_MS = 10_000`, `CURRENCY = 'NGN'`.

- [ ] **Step 1: Write the failing tests:**
  - `rejects a live key outside production`: `parseServerEnv({...base, APP_ENV:'local', PAYSTACK_SECRET_KEY:'sk_live_x'})` throws `/live Paystack key/`.
  - `rejects a test key in production`: `APP_ENV:'production', PAYSTACK_SECRET_KEY:'sk_test_x'` throws.
  - `requires a key in production`: production with an empty key throws.
  - `allows an empty key locally (fake Paystack)`: `paystackSecretKey === null`.
  - `requires JOBS_SECRET of at least 32 chars`.
  - `SITE_URL defaults to http://localhost:3000 locally and is required in production`.
- [ ] **Step 2: Run** `pnpm test env`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** with a zod object over `process.env`. Add `JOBS_SECRET=` and `SITE_URL=` to `.env.example` with comments. Generate a local `JOBS_SECRET` into `.env` (git-ignored) with `openssl rand -hex 32`, never printing it.
- [ ] **Step 4: Run** `pnpm test env`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(config): validated server env and payment constants`.

### Task 2: Tokens, order refs, rate limiting

**Files:**
- Create: `src/server/security/{tokens.ts,rate-limit.ts,request.ts}`, and a migration with `hit_rate_limit`
- Test: `tests/unit/tokens.test.ts`, `tests/integration/rate-limit.test.ts`

**Interfaces:**
- Produces:
  - `newTrackingToken(): { token: string; hash: string }` (43-char base64url token, 64-char hex hash)
  - `hashTrackingToken(token: string): string`
  - `newOrderRef(rand?: (n: number) => Uint8Array): string`
  - `rateLimit(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfterSec: number }>`
  - `clientIp(h: Headers): string`, taking the first `x-forwarded-for` entry, else `'unknown'`.
  - SQL `hit_rate_limit(p_key text, p_window_sec int, p_limit int) returns table(allowed boolean, retry_after_sec int)`. It does an atomic upsert on `rate_limits(key, window_start)`, with `window_start = to_timestamp(floor(extract(epoch from now()) / p_window_sec) * p_window_sec)`. Execute is revoked from anon and authenticated.

- [ ] **Step 1: Failing unit tests:**
  - The token is 43 characters of `[A-Za-z0-9_-]`, and two calls differ.
  - `hashTrackingToken(t) === newTrackingToken().hash` for the same token.
  - `newOrderRef` matches `/^FK-[2-9A-HJKMNP-Z]{4}$/`.
  - Passing a fixed `rand` gives a deterministic ref.
  - The alphabet never yields `0`, `1`, `I`, `L` or `O` over 10,000 samples.
- [ ] **Step 2: Failing integration test** (unique key per run, `rl-test-<uuid>`, deleted in `afterAll`): limit 3 in a 60s window. Calls 1–3 are allowed, call 4 is denied with `retryAfterSec` between 1 and 60, and 5 concurrent calls with limit 3 give exactly 3 allowed.
- [ ] **Step 3: Implement** the TypeScript, then write the SQL and apply it with the Supabase MCP `apply_migration`. Save the local file under the version the MCP returns, then update `database.types.ts` with `Functions.hit_rate_limit`.
- [ ] **Step 4: Run** `pnpm test tokens && pnpm test:int rate-limit`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(security): tracking tokens, order refs, atomic rate limits`.

### Task 3: `create_order` and payment columns

**Files:**
- Create: a new migration (one file per MCP `apply_migration`, named by the version it returns)
- Modify: `src/lib/supabase/database.types.ts`
- Test: `tests/integration/create-order.test.ts`, and update `tests/integration/clients.ts` so `deleteTestOrders()` also deletes `customer_phone = TEST_PHONE`.

**Interfaces:**
- Produces:
  - Columns on `payments`: `authorization_url text`, `access_code text`, `last_verified_at timestamptz`, `verify_count int not null default 0`.
  - SQL `create_order(p_order jsonb, p_items jsonb, p_payment jsonb) returns table(order_id uuid, public_ref text, created boolean, authorization_url text)`, `security invoker`, execute revoked from anon and authenticated. In **one transaction** it:
    1. If an order with `p_order->>'idempotency_key'` exists, returns it with `created = false` and its payment's `authorization_url`.
    2. Otherwise inserts the order (`status pending_payment`, `version 0`), its `order_items`, one `payments` row (`kind 'order'`, `status 'initialized'`) and an `order_events` row (`from null → pending_payment`, `actor 'customer'`).
    3. If `p_order->>'quote_id'` is set, does the order insert under the partial unique index `orders_quote_once`, so a reused quote raises `23505`.
    4. A concurrent duplicate idempotency key (`23505` on `orders_idempotency_key_key`) is caught, and it returns the winner with `created = false`.

- [ ] **Step 1: Failing integration tests** (all orders use `TEST_PHONE`):
  - `creates order, items, payment and event atomically`: assert one row in each table, `status = 'pending_payment'` and `version = 0`.
  - `same idempotency key returns the existing order`, sequentially and with `Promise.all` of 3 calls: exactly 1 `created: true`, all the same `order_id`.
  - `a bad item rolls back everything`: `unit_price_kobo: 0` raises, and no order with that ref exists.
  - `a quote cannot be used by two orders`: insert a `delivery_quotes` row directly. The second order raises `23505`. Delete the quote in `finally`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Write the SQL and apply it** through the MCP, then save the file and update types.
- [ ] **Step 4: Run** `pnpm test:int create-order`. Expected: PASS. Then check by SQL that no `TEST_PHONE` orders remain.
- [ ] **Step 5: Commit** `feat(db): atomic, idempotent create_order`.

### Task 4: Paystack client (interface, HTTP, fake, signature)

**Files:**
- Create: `src/server/payments/paystack/{types.ts,http.ts,fake.ts,signature.ts,index.ts}`
- Test: `tests/unit/paystack.test.ts`

**Interfaces:**
- Produces:
  - `interface PaystackClient`:
    - `initialize(i: { reference: string; amountKobo: number; email: string; callbackUrl: string; metadata: Record<string, unknown> }): Promise<{ authorizationUrl: string; accessCode: string }>`
    - `verify(reference: string): Promise<VerifiedTransaction>`
  - `type VerifiedTransaction = { reference: string; status: 'success'|'failed'|'abandoned'|'ongoing'|'pending'|'processing'|'queued'|'reversed'; amountKobo: number; currency: string; paidAt: string | null; channel: string | null; feesKobo: number | null; raw: unknown }`
  - `class PaystackUnavailableError extends AppError` (code `PAYMENT_PROVIDER_DOWN`), for timeouts, 5xx and network failures.
  - `class HttpPaystackClient implements PaystackClient`, constructed with `(secretKey, fetchImpl = fetch)`. It uses base `https://api.paystack.co`, `Authorization: Bearer`, and an `AbortSignal.timeout(PAYSTACK_TIMEOUT_MS)`. Responses are Zod-parsed (`data.status`, `data.amount`, `data.currency`, `data.paid_at`, `data.channel`, `data.fees`).
  - `class FakePaystackClient implements PaystackClient`:
    - `initialize` returns `${siteUrl}/dev/paystack/<reference>`.
    - `verify` reads the outcome the dev page stored in `payments.raw->'fake_outcome'`. The default is `ongoing`. Outcomes: `success`, which uses the payment's exact `amount_kobo`; `pending`; `failed`.
  - `verifyPaystackSignature(rawBody: string, signature: string | null, secret: string): boolean`, which compares with `timingSafeEqual` and is false on a length mismatch or null.
  - `getPaystackClient(): PaystackClient`, choosing HTTP or fake per D2.
  - Customer email: Paystack requires one, so when the customer gives none, use `orders+<public_ref>@fkkitchen.ng`. That's a placeholder, and the receipt goes nowhere.

- [ ] **Step 1: Failing unit tests** (the HTTP client gets a stub `fetchImpl`):
  - `initialize posts kobo amount, reference and callback, returns url`: assert the request body JSON has `amount: 91371`, `currency: 'NGN'` and `reference`, and the `Authorization` header.
  - `verify maps a success response`, using the fixture JSON at `tests/fixtures/paystack/verify-success.json` (taken from the Paystack docs' verify response shape).
  - `timeout or 5xx throws PaystackUnavailableError`.
  - `malformed response throws PaystackUnavailableError`, not a raw Zod error.
  - `signature: valid passes, tampered body fails, missing header fails`. Compute the expected value in the test with `createHmac('sha512', secret)`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Check the current request and response fields against Paystack's API docs, `https://paystack.com/docs/api/transaction/`, before writing the Zod schemas, and record the doc URL in a comment.
- [ ] **Step 4: Run** `pnpm test paystack`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(payments): Paystack client, fake and webhook signature`.

### Task 5: Checkout service and API

**Files:**
- Create: `src/server/checkout/{schema.ts,checkout.ts}`, `src/app/api/checkout/route.ts`
- Test: `tests/unit/checkout-schema.test.ts`, `tests/integration/checkout.test.ts`

**Interfaces:**
- Consumes: `priceCart` (phase 1), `computeTotals`, `getStoreState`, `getMenu`/`getStoreSettings` (uncached reads here, see below), `create_order`, `getPaystackClient`, `newTrackingToken`, `newOrderRef`, `rateLimit`.
- Produces:
  - `CheckoutInput` (zod): `{ idempotencyKey: uuid; items: {id: uuid; qty: int ≥1}[] (1..50); customer: { name: 2..80 chars trimmed; phone: string; email?: email }; fulfillment: 'pickup'|'delivery'; quoteId?: uuid; deliveryNotes?: ≤200; expectedTotalKobo: int ≥0 }`
  - `type Breakdown = Totals & { lines: PricedLine[] }`
  - `previewCheckout(input: Omit<CheckoutInput,'idempotencyKey'|'expectedTotalKobo'|'customer'>): Promise<{ ok: true; breakdown: Breakdown } | CheckoutError>`
  - `checkout(input: CheckoutInput, ctx: { ip: string }): Promise<{ ok: true; orderRef: string; trackingToken: string; authorizationUrl: string } | CheckoutError>`
  - `type CheckoutError = { ok: false; error: 'STORE_CLOSED'; nextOpenAt: string | null } | { ok: false; error: 'ITEM_UNAVAILABLE'; itemIds: string[] } | { ok: false; error: 'PRICE_CHANGED'; breakdown: Breakdown } | { ok: false; error: 'QUOTE_EXPIRED' } | { ok: false; error: 'DELIVERY_UNAVAILABLE' } | { ok: false; error: 'LIMIT_EXCEEDED'; limit: 'per_item'|'per_order' } | { ok: false; error: 'INVALID_INPUT'; fields: string[] } | { ok: false; error: 'RATE_LIMITED'; retryAfterSec: number } | { ok: false; error: 'PAYMENT_PROVIDER_DOWN' }`
  - `POST /api/checkout`: JSON in, JSON out. 200 on ok, 409 for `PRICE_CHANGED`, `QUOTE_EXPIRED` and `ITEM_UNAVAILABLE`, 422 for `INVALID_INPUT` and `LIMIT_EXCEEDED`, 423 for `STORE_CLOSED`, 429 and 503 as named.
- **Rules:**
  - Read the menu and settings **uncached** at Pay. Add `getMenuFresh()` and `getStoreSettingsFresh()` to `src/server/catalog/menu.ts`, without `'use cache'`, so a sold-out or price change is never missed (E1, E2).
  - Order of checks: rate limit (IP then phone), schema, phone normalisation, store open, `priceCart`, fulfillment, totals, expected total, then create.
  - Delivery: if `deliveryEnabled` is false or no `quoteId` is given, return `DELIVERY_UNAVAILABLE`. Otherwise load the quote: it must exist, `expires_at > now()` (else `QUOTE_EXPIRED`), and its fee becomes `deliveryFeeKobo`.
  - Pickup when `pickupEnabled` is false returns `INVALID_INPUT` with `fields ['fulfillment']`.
  - `expectedTotalKobo !== totals.totalKobo` returns `PRICE_CHANGED` with the new breakdown, and nothing is created (E2, E10).
  - The tracking token is created here. Its hash goes into the order. The token itself is returned once and never stored.
  - The payment reference is `${public_ref}-${6 random base32 chars}`, created once per order and reused for resume (E50).
  - `callbackUrl` is `${siteUrl}/track/${token}`.
  - After `create_order`: if `created` or `authorization_url` is null, call `initialize` and store `authorization_url` and `access_code`.
  - On `PaystackUnavailableError`, return `PAYMENT_PROVIDER_DOWN`. The order stays pending and expires normally (E18).
  - A replay (`created: false`) returns the stored URL with `trackingToken: null`, because only the hash is stored. So the success type is `trackingToken: string | null`.
    - The client saved the token from the first response (Task 12).
    - If that first response was lost, the customer still lands on `/track/<token>`, because Paystack's callback URL carries it.

- [ ] **Step 1: Failing schema unit tests:** rejects 0 items, 51 items, qty 0, a non-uuid id, a 1-character name, and a bad email; trims the name.
- [ ] **Step 2: Failing integration tests** (fake Paystack, `TEST_PHONE`, real menu read at test time):
  - `happy path pickup`: build the input from the live menu (the first available item, qty 2, total computed with `computeTotals`). Assert `ok`, `orderRef` matching the ref pattern, an `authorizationUrl` containing `/dev/paystack/`, the DB order's total equal to the expected total, and `expires_at` roughly created plus 30 minutes (±5s).
  - `same idempotencyKey returns the same order and URL`, sequentially and with 2 concurrent calls (Review Focus 2).
  - `tampered expectedTotalKobo → PRICE_CHANGED with server breakdown, no order created` (E10).
  - `sold-out item → ITEM_UNAVAILABLE`: use an id that isn't on the menu (a random uuid). This must not toggle live availability.
  - `store closed → STORE_CLOSED`: inject a clock through `checkout(input, { ip, now })` with `now` at 20:00 Lagos.
  - `delivery without quote → DELIVERY_UNAVAILABLE`.
  - `expired quote → QUOTE_EXPIRED`, using a directly inserted quote with `expires_at` in the past, deleted in `finally`.
  - `foreign phone → INVALID_INPUT ['customer.phone']` (E6).
  - `Paystack down → PAYMENT_PROVIDER_DOWN`: pass a stub client that throws through `ctx.paystack`.
- [ ] **Step 3: Run.** Expected: FAIL.
- [ ] **Step 4: Implement.** `ctx` is `{ ip: string; now?: Date; paystack?: PaystackClient }`, with injection for tests only. Read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` before writing the route.
- [ ] **Step 5: Run** `pnpm test checkout-schema && pnpm test:int checkout`. Expected: PASS, and no `TEST_PHONE` rows left.
- [ ] **Step 6: Commit** `feat(checkout): server-validated, idempotent checkout API`.

### Task 6: Applying a verified payment

**Files:**
- Create: `src/server/payments/{confirm.ts,verify-order.ts}`
- Test: `tests/integration/confirm.test.ts`

**Interfaces:**
- Consumes: `transitionOrder`, `getPaystackClient`, `VerifiedTransaction`.
- Produces:
  - `applyVerification(tx: VerifiedTransaction, via: 'webhook'|'verify'|'reconcile', db?): Promise<{ outcome: 'paid'|'late_paid'|'already_paid'|'mismatch'|'pending'|'failed'|'unknown_reference' }>`
  - `verifyOrderPayment(orderId: string, via: 'verify'|'reconcile'): Promise<ApplyOutcome>`. It verifies the order's `kind='order'` payment through Paystack, then applies it. It also updates `last_verified_at` and `verify_count`.
- **Rules:**
  - Find the payment by reference. If there is none, return `unknown_reference`.
  - `success` with matching amount and currency:
    - `pending_payment → paid` (actor `paystack:<via>`), or `expired → paid` plus `attention = 'late_payment'` (E16).
    - Set `payments.status='success'`, `paid_at`, `channel`, `fee_kobo`, `verified_via` and `raw`.
    - On `ConflictError`, re-read. If the order is now `paid` or later, return `already_paid`, so there's no error (Review Focus 3).
    - **Possible duplicate (E50):** after marking paid, if another order with the same `customer_phone`, the same set of `(menu_item_id, quantity)`, status not in (`pending_payment`, `expired`, `cancelled`) and `paid_at` within 60 minutes exists, set `attention = 'possible_duplicate'` on this one.
  - `success` with a mismatch: `attention = 'amount_mismatch'` and `attention_note` with both amounts. Status unchanged, payment `status='failed'` (E15).
  - `ongoing`, `pending`, `processing` or `queued`: payment `status='pending'`, return `pending`.
  - `failed`, `abandoned` or `reversed`: payment status set to match, return `failed`. The order is untouched and expires normally.
  - **Store hours are never consulted** (FR-37, Review Focus 5).

- [ ] **Step 1: Failing integration tests** (seed with `create_order` through the Task 5 service, or directly):
  - `success marks paid with one event and payment success`
  - `success after expiry marks paid with late_payment`
  - `amount mismatch flags attention and stays pending`
  - `ongoing sets payment pending, order unchanged`
  - `concurrent confirmations produce one paid event`: `Promise.all` of 3 `applyVerification` calls, giving exactly 1 `paid` outcome, the rest `already_paid`, and 1 `→paid` event.
  - `confirmation ignores store hours`: run with the store marked closed. This uses only the order and payment, so the test asserts `applyVerification` never reads `store_settings`, by spying on `db.from`.
  - `second paid order with same phone and cart within 60 min gets possible_duplicate`
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(payments): idempotent payment confirmation with late, mismatch and duplicate flags`.

### Task 7: Job queue and runner

**Files:**
- Create: `src/server/jobs/{queue.ts,runner.ts,handlers.ts}`, `src/app/api/jobs/run/route.ts`, `scripts/jobs-tick.ts`; a migration with `claim_jobs`, `complete_job`, `fail_job` and `schedule_job_runner`
- Test: `tests/unit/backoff.test.ts`, `tests/integration/jobs.test.ts`

**Interfaces:**
- Produces:
  - `type JobType = 'process_paystack_event' | 'reconcile_payments' | 'expire_orders'`
  - `enqueueJob(type: JobType, payload: object, opts?: { dedupeKey?: string; runAt?: Date; maxAttempts?: number }): Promise<void>`. On a dedupe conflict it does nothing.
  - `runDueJobs(opts?: { budgetMs?: number; limit?: number }): Promise<{ done: number; retried: number; dead: number }>`, with a default budget of 8000ms and a limit of 20.
  - `nextRunDelaySec(type: JobType, attempts: number): number | null` (null means dead), using the Global Constraints schedules.
  - `registerHandlers()`: a map from `JobType` to `(payload) => Promise<void>`.
  - `kickJobs()`: calls `after(() => runDueJobs())`, used by routes after enqueueing.
  - **SQL:**
    - `claim_jobs(p_limit int, p_lock_sec int) returns setof jobs`. It sets `status='running'`, `locked_until = now() + lock` and `attempts = attempts + 1` on due jobs (`status='queued' and run_at <= now()`, or `status='running' and locked_until < now()`), using `FOR UPDATE SKIP LOCKED`.
    - `complete_job(p_id bigint)` and `fail_job(p_id bigint, p_error text, p_retry_at timestamptz)`, where a null retry means `dead`.
    - `schedule_job_runner(p_url text, p_secret text)`: creates or replaces a pg_cron job `fk-jobs-runner`, `* * * * *`, `net.http_post` to `p_url` with header `x-jobs-secret`. Defined, **not called** (D3).
    - Enabling `pg_cron` and `pg_net` (`create extension if not exists`) is part of the deploy-time step. The migration documents it in a comment but doesn't enable them.
  - **Periodic work:** each `POST /api/jobs/run` first enqueues `reconcile_payments` and `expire_orders` with dedupe keys `reconcile:<minute>` and `expire:<minute>`, so they run at most once per minute.
  - `POST /api/jobs/run` returns 401 unless `x-jobs-secret` equals `serverEnv().jobsSecret` (timing-safe), then responds `{done, retried, dead}`.
  - `scripts/jobs-tick.ts` (`pnpm jobs:tick`) posts to `${SITE_URL}/api/jobs/run` every 30s, for local use.

- [ ] **Step 1: Failing unit tests:** the `nextRunDelaySec('process_paystack_event', n)` values are `[60,120,300,600,1800]` for n = 1..5, and `null` at 6. The default for an unlisted type is `[60,300,900]`, then `null`.
- [ ] **Step 2: Failing integration tests.** Use a test-only job type `test_noop` (allowed by the SQL, since `type` is text; the TypeScript union adds `'test_noop'` only under `NODE_ENV==='test'` via the handler registry override). Payloads are tagged `{test:true}`, and the tests delete their jobs in `afterAll`:
  - `claim is exclusive under concurrency`: insert 5 due jobs, make 3 parallel `claim_jobs(5,60)` calls, and every job is claimed exactly once.
  - `failing handler retries then goes dead`: with `maxAttempts 2`, the first run gives `retried 1` and `run_at` in the future. Force `run_at` to now, run again, and the job is `dead` with `last_error` set.
  - `dedupe key prevents double enqueue`.
  - `runner rejects a wrong secret with 401`: call the route handler function directly with a `Request`.
- [ ] **Step 3: Run.** Expected: FAIL. **Step 4: Implement.** Read the `after` docs (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`) first. **Step 5: Run.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(jobs): outbox queue, exclusive claiming, retries and runner endpoint`.

### Task 8: Paystack webhook

**Files:**
- Create: `src/app/api/webhooks/paystack/route.ts`, `src/server/payments/webhook.ts`
- Test: `tests/integration/webhook.test.ts`

**Interfaces:**
- Consumes: `verifyPaystackSignature`, `enqueueJob`, `kickJobs`, `applyVerification`.
- Produces:
  - `receivePaystackWebhook(rawBody: string, signature: string | null): Promise<{ status: 200 | 401 }>`. On an invalid signature it returns 401 and stores nothing. Otherwise it inserts into `webhook_events` (`source 'paystack'`, `event_key = <event>:<data.id ?? data.reference>`, `signature_ok true`), ignoring `23505` (E13), and enqueues `process_paystack_event {webhookEventId}` with `dedupeKey 'pse:<id>'`.
  - Handler `process_paystack_event`:
    - `charge.success`: **re-verify through `verify(reference)`** rather than trusting the payload, then `applyVerification(tx, 'webhook')`.
    - `charge.dispute.create`: `attention='dispute'` on the order found by reference (E19).
    - `refund.processed` / `refund.failed`: update the matching `refunds.status` by `provider_ref`. If none matches, log and finish, since refunds are built in phase 3.
    - Unknown events are marked processed.
    - It sets `webhook_events.processed_at` or `error`.
  - The route reads the raw body with `await request.text()` and always responds quickly. The work happens in the job, kicked with `after()`.
- [ ] **Step 1: Failing integration tests:**
  - `invalid signature → 401, nothing stored`
  - `valid charge.success → event stored once even if posted twice, one job`
  - `processing the job marks the order paid` (fake Paystack outcome `success`)
  - `dispute sets attention`
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(payments): signed Paystack webhook with dedupe and async processing`.

### Task 9: Reconciliation and expiry

**Files:**
- Create: `src/server/payments/reconcile.ts`; register the handlers in `handlers.ts`
- Test: `tests/unit/reconcile-schedule.test.ts`, `tests/integration/reconcile.test.ts`

**Interfaces:**
- Produces:
  - `isVerifyDue(order: { createdAt: Date; expiresAt: Date }, payment: { status: string; verifyCount: number; lastVerifiedAt: Date | null }, now: Date): boolean`, pure:
    - If the payment is `pending`, it's due when `lastVerifiedAt` is null or at least 60 seconds ago.
    - Otherwise it's due when age ≥ `RECONCILE_STEPS_MIN[verifyCount]` (for `verifyCount` < 4).
    - Or when `now ≥ expiresAt` and the payment hasn't been verified since `expiresAt`.
  - `reconcilePayments(now?: Date): Promise<{ checked: number; paid: number }>`: loads `pending_payment` orders created within the last 90 minutes plus a 5-minute margin (at most 50, oldest first), and verifies the due ones.
  - `expireOrders(now?: Date): Promise<number>` transitions `pending_payment → expired` (actor `system:expire`) when either:
    - `now ≥ expires_at` and the payment status isn't `pending`, or
    - `now ≥ created_at + PENDING_GRACE_MIN`.

    Expired orders are never shown on the board (E11).
- [ ] **Step 1: Failing unit tests for `isVerifyDue`:**
  - 1 minute old → false; 2 minutes old → true.
  - After 1 verify at 3 minutes → false; at 5 minutes → true.
  - Pending verified 30s ago → false; 61s ago → true.
  - Past expiry, last verified before expiry → true.
- [ ] **Step 2: Failing integration tests:**
  - `reconcile marks paid an order whose customer never returned` (Review Focus 1): an order created about 3 minutes ago (backdate `created_at` through the admin client), fake outcome `success`.
  - `pending payment is not expired before 90 min`: backdate `created_at` by 40 minutes, `expires_at` in the past, payment `pending`. `expireOrders` leaves it alone.
  - `unpaid order expires after expires_at`
  - `pending order expires after grace`: backdate by 91 minutes.
- [ ] **Step 3: Run.** Expected: FAIL. **Step 4: Implement.** **Step 5: Run.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(payments): reconciliation schedule and expiry with pending grace`.

### Task 10: Tracking page, verify-on-return and lookup

**Files:**
- Create: `src/server/tracking/tracking.ts`, `src/app/(public)/track/[token]/page.tsx` (+ `track-status.tsx` client component), `src/app/(public)/track/page.tsx` (lookup), `src/app/(public)/track/actions.ts`
- Test: `tests/unit/tracking-view.test.ts`, `tests/integration/tracking.test.ts`, `tests/unit/track-status.test.tsx`

**Interfaces:**
- Produces:
  - `getTrackingView(token: string): Promise<TrackingView | null>`, by hash lookup. `TrackingView = { ref; status; paymentState: 'awaiting'|'pending_bank'|'paid'|'failed'|'expired'; fulfillment; createdAt; paidAt; items: {name, qty, lineTotalKobo}[]; breakdown: Totals; timeline: {status, at}[]; kitchenPhone; authorizationUrl: string | null }`. It never includes the customer's phone or address, so the token alone reveals nothing private.
  - `checkPaymentAction(token: string)`, a server action: rate limit `verify:<orderId>` at 6/min, then `verifyOrderPayment(orderId,'verify')`, returning a fresh `TrackingView`.
  - `lookupOrderAction(formData)`: phone + ref, with rate limit `lookup:<ip>` at 5/600s. It returns `{ found: false }` generically. When found, it **issues a new tracking token** (rotates the hash) and redirects to `/track/<newToken>`. The old link stops working, which is acceptable because the old link was lost.
- **Page behaviour (mockups `screens-2-after.html`):**
  - On first render, if `paymentState` is `awaiting` or `pending_bank`, the page calls `verifyOrderPayment` once on the server (verify-on-return, §10.2 path 2). That runs inside `<Suspense>`, since it uses `connection()`.
  - **States:**
    - *Paying:* "Resume payment" links to `authorizationUrl`.
    - *Waiting for your transfer:* the copy from E47, an "I've sent the money" button, which triggers `checkPaymentAction` and then polls every 10 seconds for up to 10 minutes, a timer, and a WhatsApp link (FR-14a, E53).
    - *Paid:* a timeline with leaves, as the mockup shows.
    - *Expired / failed:* copy that explains any reversal (E48, E49) and a WhatsApp link.
  - The receipt breakdown shows subtotal, processing fee and total.
  - Metadata: `robots: { index: false }`.
- [ ] **Step 1: Failing unit tests:**
  - `paymentState` mapping: pending order with payment `initialized` → `awaiting`; with payment `pending` → `pending_bank`; status `paid` and later → `paid`; `expired` → `expired`.
  - `TrackStatus` renders "I've sent the money" only in `pending_bank`.
- [ ] **Step 2: Failing integration tests:**
  - `track page renders from token with empty storage` (Review Focus 4): `getTrackingView(token)` returns the view, and an unknown token returns null.
  - `view never contains phone or address`: assert `JSON.stringify(view)` doesn't contain `TEST_PHONE`.
  - `lookup with wrong phone returns generic not found`
  - `lookup rotates the token`: the old token gives null, the new one gives the view.
- [ ] **Step 3: Run.** Expected: FAIL. **Step 4: Implement.** **Step 5: Run.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(tracking): token tracking page, verify-on-return, waiting state and lookup`.

### Task 11: Checkout UI and the dev Paystack page

**Files:**
- Create: `src/app/(public)/checkout/page.tsx`, `src/components/checkout/{checkout-flow.tsx,details-step.tsx,review-step.tsx,checkout-errors.tsx,breakdown.tsx}`, `src/app/(public)/checkout/actions.ts` (`previewAction`), `src/app/dev/paystack/[reference]/page.tsx` (+ `actions.ts`)
- Modify: the cart (`src/lib/cart.ts`, `cart-provider.tsx`) for the per-order cap; `delivery-pickup-switch.tsx` and the cart panel to honour `deliveryEnabled`/`pickupEnabled`
- Test: `tests/unit/checkout-flow.test.tsx`, `tests/unit/cart.test.ts` (cap)

**Interfaces:**
- Consumes: `previewCheckout`, `POST /api/checkout`, the cart context.
- Produces:
  - `addItem` and `setQty` respect `maxItemsPerOrder`. The provider takes a `maxItemsPerOrder` prop. When the cap blocks an add, the UI shows "That's the most we can take online. For bigger orders, message us on WhatsApp" with a WhatsApp link (FR-5, E5).
  - **Checkout flow:**
    - **Step 1, details:** name, phone (any Nigerian format, `inputMode="tel"`), optional email, and fulfillment. Pickup is the only option while delivery is disabled, with the kitchen address and the ready time. Includes the privacy line "We use your details only to prepare and hand over your order" (NFR-PR1).
    - **Step 2, review:** every line, subtotal, "Payment processing (Paystack)" and total. The pay button reads "Pay ₦X,XXX". `idempotencyKey` is generated once per attempt with `crypto.randomUUID()`, kept in `sessionStorage`, and reused on a retry or double tap.
    - **Error screens:**
      - `PRICE_CHANGED`: old vs new total, then "Pay ₦new" or "Back to cart" (mockup).
      - `ITEM_UNAVAILABLE`: back to the cart, where the line is flagged by phase 1's sold-out handling.
      - `STORE_CLOSED`: "Ordering opens …".
      - `LIMIT_EXCEEDED`, `PAYMENT_PROVIDER_DOWN` and `RATE_LIMITED`: friendly text plus WhatsApp.
  - On success, save `{ref, token, authorizationUrl, at}` to device storage (Task 12), then `window.location.assign(authorizationUrl)`.
  - Dev page `/dev/paystack/[reference]`: `notFound()` when `serverEnv().appEnv === 'production'` or a real key is configured. It shows the amount and three buttons. Each stores `fake_outcome` in `payments.raw` and, for "Pay successfully", posts a signed fake `charge.success` to the webhook handler function, then redirects to the callback URL. `robots: noindex`.
  - **Data change (D1):** set `store_settings.delivery_enabled = false` in the live database through the MCP. Record this in the progress log and tell the owner.
- [ ] **Step 1: Failing component tests:**
  - The details step blocks Continue with an invalid phone and shows the error under the field.
  - The review step's pay button text equals `Pay ${formatNaira(total)}`.
  - A double click on Pay calls fetch once.
  - A `PRICE_CHANGED` response renders both totals and a "Pay ₦…" button with the new amount.
  - With delivery disabled, only "Pickup" is offered.
  - The cart cap: adding past 50 is refused and the WhatsApp message appears.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement**, following the mockups and UI rules. **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Manual check:** `pnpm build && pnpm start`, plus `pnpm jobs:tick`, then go through pickup checkout → dev Paystack "Pay successfully" → the tracking page shows Paid. Take 390px screenshots of details, review, price-changed, paying-waiting and paid. Delete the test order afterwards.
- [ ] **Step 6: Commit** `feat(checkout): checkout UI, per-order cap, dev Paystack page`.

### Task 12: Payment-in-progress recovery

**Files:**
- Create: `src/components/payment/{payment-in-progress.tsx,storage.ts}`
- Modify: the public layout (render the banner) and `checkout-flow.tsx` (the warning)
- Test: `tests/unit/payment-storage.test.ts`, `tests/unit/payment-banner.test.tsx`

**Interfaces:**
- Produces:
  - `savePending(p: { ref: string; token: string; authorizationUrl: string; at: number }): void`
  - `readPending(): PendingPayment | null`
  - `clearPending(): void`

  These use localStorage key `fk-pending-payment` plus a first-party cookie of the same name (`SameSite=Lax`, `Secure` in production, max-age 2h). Every read and write is wrapped in try/catch. Entries older than 2 hours are ignored.
  - `<PaymentInProgressBanner />`: when an entry exists, it calls `getTrackingView` through the server action `pendingStatusAction(token)`.
    - If paid: it clears the entry and shows "Order FK-XXXX is paid. Track it", once.
    - If still awaiting or pending: it shows "Payment in progress for order FK-XXXX" with **Check payment** (`checkPaymentAction`) and **Resume payment** (`authorizationUrl`). The buttons stack when tight (mockup).
    - If expired or failed: it clears the entry silently.
  - Checkout warns before a new attempt when an entry exists: "You have a payment in progress for FK-XXXX. Check it before paying again." The options are "Check payment" or "Start a new order".
- [ ] **Step 1: Failing tests:**
  - Storage round-trip, expiry after 2 hours, and survives `localStorage` throwing (falls back to the cookie).
  - The banner shows both buttons for `awaiting`, clears and shows the paid link for `paid`, and renders nothing for `expired`.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(payments): payment-in-progress banner and double-pay warning`.

### Task 13: Phase exit: sandbox check, review fixes, PR

- [ ] **Step 1: Full local suite.** `pnpm lint && pnpm typecheck && pnpm test && pnpm test:int && pnpm build` all pass. Then check by SQL that no `TEST_PHONE` orders, `test_noop` jobs or `rl-test-*` keys remain.
- [ ] **Step 2: Paystack sandbox check (needs the owner's Paystack *test* secret key in `.env`):**
  - Run one real test-mode payment with Paystack's test card, using a tunnel (e.g. `cloudflared`) so the webhook URL is reachable.
  - Confirm the order reaches `paid` through the webhook.
  - Confirm verify-on-return reports `already_paid`.
  - If the key isn't available yet, record a deferral in the progress log. The fake covers the logic.
- [ ] **Step 3: Whole-branch review** with `superpowers:requesting-code-review`. Fix Critical and Important findings.
- [ ] **Step 4: Open the PR** `phase-2-checkout → main`, stacked on PR #1, with a description in the phase 1 style.

---

## Deliberately not in phase 2
- **Phase 4:** rider booking on payment (FR-18), the quote endpoint, the map pin, top-up and delivery-choice routes.
- **Phase 3:** owner alert emails (Resend) for dead jobs, mismatches and disputes. Until then those show up only as `attention` flags and `dead` jobs.
- **Phase 6:** the Paystack webhook IP allowlist (optional in NFR-S1), and the e2e Playwright suite.
