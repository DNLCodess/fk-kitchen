# Phase 3: Owner Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner runs the kitchen from their phone: they sign in, hear and see each new paid order, move it through Preparing → Ready → Picked up with one tap, handle Needs-attention items, cancel with a fault-based refund, edit the menu and settings, and see today's summary and system health. Alerts are also emailed.

**Architecture:**
- Owner pages live under `src/app/admin/*`.
  - Auth is Supabase email and password, with sessions in cookies through `@supabase/ssr`.
  - A Next 16 `proxy.ts` refreshes the session and keeps signed-out users out of `/admin`.
  - Every page and server action calls `requireOwner()`. The UI check is never trusted on its own.
- **The board reads** through Supabase Realtime and select queries made as the signed-in owner. New RLS `select` policies let an active admin read orders and their related rows, so anonymous users still see nothing.
- **All writes** go through server actions that check the owner, then use the existing services (`transitionOrder`, refunds, catalog) with the service role.
- **External services** sit behind adapters with fakes, the same way as Paystack: `PaystackClient.refund` and an `AlertSender` (Resend).
- **Side effects** go through the phase 2 jobs outbox: `process_refund` and `send_alert`.

**Tech Stack:** Next.js 16.4 (App Router, Cache Components, `proxy.ts`, server actions, `revalidateTag`/`updateTag`), `@supabase/ssr` + supabase-js Realtime, Supabase Storage (menu photos), Resend HTTP API, Zod 4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-29-fk-kitchen-ordering-design.md`. Phase 3 covers FR-15, FR-20–FR-33a (delivery parts excluded), FR-43, NFR-O1 (owner alerts and health panel), §7 RLS summary, §8.1, §9.4 and E31–E36. UI follows `docs/design/mockups/screens-4-owner.html`, `screens-5-admin.html` and `screens-6-states.html` (board states).

## Scope decisions (owner to confirm when reviewing)
- **D1. Creating the owner account.**
  - `scripts/create-owner.ts` (`pnpm owner:create`) is **run by you**, never by me. It asks for an email and name, creates the Supabase Auth user with a password you type into the terminal (input hidden), and inserts the `admins` row.
  - There is no sign-up page (FR-22).
  - Optional TOTP two-factor sign-in is deferred to phase 6 (hardening).
- **D2. Test accounts in the shared database.**
  - Integration tests create a throwaway auth user (`owner-test-<uuid>@example.com`, random password) through the Supabase admin API, and delete it in `afterAll`.
  - It never gets an `admins` row that outlives the test.
  - This needs your explicit OK, because it creates sign-in accounts, briefly, in the FK-Kitchen project.
- **D3. Password reset email.**
  - FR-22 wants reset through Resend SMTP. That is a Supabase dashboard setting (Auth → SMTP), so it's a manual step for you, documented in `docs/runbooks/owner-account.md`.
  - The sign-in page has a "Forgot password?" link that calls `resetPasswordForEmail`.
- **D4. Email alerts.**
  - Sent through Resend's HTTP API when `RESEND_API_KEY` and `ALERT_EMAIL_TO` are set.
  - Otherwise a fake sender writes them to the server log. That is local only; production refuses to start without them.
- **D5. Paystack refunds.**
  - `PaystackClient.refund(reference, amountKobo)` calls `POST /refund`.
  - The fake marks the refund processed straight away.
  - The real path is checked with a test key in the phase exit sandbox check, once you provide the key.
- **D6. Delivery parts of FR-20, FR-21 and FR-25** (rider, delivery exceptions, `retryDelivery`) are phase 4. The board's columns follow pickup: New (paid) / Packing (preparing) / Ready. "Out for delivery" is shown only if delivery is enabled.

## Global Constraints
- **UI (owner rules in memory and the mockups):**
  - Phone-first. Body text at least 17–18px, order refs and amounts larger, high contrast (`--owner-ink-2`, no light grey for anything important).
  - Tap targets at least 48px. One obvious next action per order. Buttons never wrap; pairs stack.
  - Every owner page wraps in `<div className="owner">`, which picks up the existing `.owner` text scale. Add one to `globals.css` if it's missing.
- **Owner checks:**
  - `requireOwner()` returns `{ userId, name }` or redirects to `/admin/login`. Used in every admin page and server action.
  - An action called without a session returns `{ ok: false, error: 'UNAUTHORIZED' }`; it never throws a 500.
- **Board:**
  - Shows only `orders.env = serverEnv().appEnv`, and never `pending_payment` or `expired` orders (E11).
  - Columns: New = `paid`, Packing = `preparing`, Ready = `ready`, plus a "Done today" list (`picked_up` / `delivered` / `cancelled` since Lagos midnight).
  - The Needs-attention strip lists orders where `attention is not null`.
- **One-tap actions:**
  - New → Start packing (`paid→preparing`)
  - Packing → Ready (`preparing→ready`)
  - Ready → Handed over (pickup `ready→picked_up`)
  - Each passes `expectedVersion`. `ConflictError` shows "This order was updated on another device. Refreshed." and refetches (E33).
- **Refund amounts (FR-15):**
  - Fault `customer`: `total_kobo − processing_fee_kobo`.
  - Fault `kitchen` or `provider`: `total_kobo` in full.
  - Pre-filled from the fault, and the owner can lower it.
  - The amount must be at most what's left after earlier refunds (the existing DB trigger enforces this).
- **Alerts (NFR-O1):**
  - Emailed for every new `attention` value of `amount_mismatch` or `dispute`, and for every job that goes `dead`.
  - Each alert is sent once, with dedupe key `alert:<kind>:<id>`.
  - The dashboard's health banner shows the same items.
- **Cache:**
  - Every menu or settings write calls `updateTag(MENU_TAG | SETTINGS_TAG)` from the server action, so the public site updates straight away.
  - Read `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/updateTag.md` and `revalidateTag.md` first.
- **Next 16:** read the bundled docs before using `proxy.ts`, `cookies()`, server actions, `updateTag`, `useActionState` and `useOptimistic`. Cache Components is on, so any request data must sit inside `<Suspense>`.
- **Admin pages** are `robots: noindex` and are never statically cached.
- **Shared database:** tests mark everything they create (test phones, `test_` job types, `owner-test-` users) and delete it in `afterAll`. They never assert or change live business rows. The one exception is store settings, which a test may change only if it restores the original in `finally`.

## Review Focus
1. **The phone sleeps or loses its connection mid-shift.** On wake or reconnect the board must catch up on orders that arrived meanwhile, without a reload, and say it is reconnecting while it does. Task 6 test: `board refetches on reconnect and on visibility change`.
2. **The owner taps "Start packing" on their phone while the tablet already moved the order.** They get a clear refresh, never a crash or a silently skipped step. Task 5 test: `stale action returns CONFLICT and the board refetches`.
3. **The same order is refunded twice quickly (double tap).** Exactly one refund is created, and the amounts never exceed what was paid. Task 8 test: `double refund submit creates one refund`.
4. **The owner's session expires mid-shift.** The board shows a sign-in overlay, keeps its place, and resumes after sign-in, without dropping alerts for orders that arrived meanwhile. Task 6 test: `expired session shows the login overlay and keeps the board mounted`.
5. **A menu price or sold-out change.** It must appear on the public site straight away, not after the cache lifetime, and it must never leave the menu without its featured item. Task 9 test: `setSoldOut calls updateTag(menu)`, plus `featured item cannot be deleted while it is the only featured`.

---

## File Structure
```
supabase/migrations/<ts>_owner_access.sql     is_owner(), select policies, realtime publication, menu-photos bucket
proxy.ts                                      session refresh + /admin gate
src/lib/supabase/{server.ts,browser.ts}       @supabase/ssr clients (cookies / browser)
src/server/auth/owner.ts                      requireOwner(), getOwner()
src/server/admin/orders.ts                    board query, order detail, owner transitions, resolveAttention, cancelOrder
src/server/payments/refunds.ts                computeRefundAmount(), requestRefund(), process_refund handler
src/server/payments/paystack/{types,http,fake}.ts   + refund()
src/server/alerts/{sender.ts,resend.ts,fake.ts,alerts.ts}   AlertSender + send_alert job + raise helpers
src/server/admin/catalog.ts                   upsertMenuItem, setSoldOut, uploadMenuPhoto
src/server/admin/settings.ts                  updateSettings, setAcceptingOrders
src/server/admin/summary.ts                   todaySummary(), healthCheck()
src/app/admin/(auth)/login/page.tsx           sign in + forgot password
src/app/admin/layout.tsx + (board)/...        owner shell: bottom nav (Orders, Menu, Today, Settings)
src/app/admin/orders/page.tsx, [id]/page.tsx  board, order detail, cancel & refund
src/app/admin/menu/..., settings/..., today/...
src/components/admin/*                        board, cards, alert overlay, attention strip, forms
scripts/create-owner.ts                       run by the owner (D1)
docs/runbooks/owner-account.md                create owner, reset password, SMTP setup
```

---

### Task 1: Owner access in the database

**Files:**
- Create: a migration (via the MCP, file saved under the version it returns)
- Modify: `src/lib/supabase/database.types.ts`
- Test: `tests/integration/owner-access.test.ts`, and add `ownerClient()` to `tests/integration/clients.ts`. That helper creates a throwaway auth user and an `admins` row, signs in, and returns `{ client, cleanup }` (D2).

**Interfaces:**
- Produces:
  - SQL `public.is_owner() returns boolean`, `stable security definer set search_path=''`. It returns true when `exists (select 1 from public.admins where user_id = auth.uid() and active)`. Execute is granted to `authenticated` only.
  - `select` policies `to authenticated using (public.is_owner())` on `orders`, `order_items`, `order_events`, `payments`, `refunds`, `deliveries`, `menu_items`, `store_settings` and `jobs` (the health panel needs jobs).
  - On `admins`, the policy is `user_id = auth.uid()` (read own row).
  - **No insert, update or delete policies.** Writes stay server-side.
  - `alter publication supabase_realtime add table public.orders;`
  - Storage bucket `menu-photos`: public read, no anonymous writes (the server role uploads).
- [ ] **Step 1: Failing tests.**
  - `anon still reads nothing` (re-use the TABLES loop from `schema.test.ts`).
  - `a signed-in owner can read orders`: seed a test order, then `ownerClient` select by id returns it.
  - `a signed-in non-admin user reads nothing`: an auth user with no `admins` row.
  - `an owner cannot write orders directly`: an update through `ownerClient` changes 0 rows or errors.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Apply the migration and update types.** **Step 4: Run.** Expected: PASS. Then check by SQL that no `owner-test-` users remain (`auth.users`).
- [ ] **Step 5: Commit** `feat(db): owner read access via is_owner(), realtime on orders, menu-photos bucket`.

### Task 2: Sessions, `requireOwner`, sign-in

**Files:** `proxy.ts`, `src/lib/supabase/{server.ts,browser.ts}`, `src/server/auth/owner.ts`, `src/app/admin/(auth)/login/{page.tsx,actions.ts}`, `src/app/admin/layout.tsx`, `scripts/create-owner.ts`, `docs/runbooks/owner-account.md`, `package.json` (`owner:create`)
**Tests:** `tests/unit/proxy.test.ts`, `tests/integration/owner-auth.test.ts`, `tests/unit/login-form.test.tsx`

**Interfaces:**
- Produces:
  - `createServerSupabase(): Promise<SupabaseClient<Database>>`, with cookies through `next/headers`.
  - `createBrowserSupabase(): SupabaseClient<Database>`, a singleton.
  - `getOwner(): Promise<{ userId: string; name: string } | null>`
  - `requireOwner(): Promise<{ userId: string; name: string }>`, which redirects to `/admin/login?next=<path>`.
  - `withOwner<A, R>(fn: (owner, ...a: A) => Promise<R>): (...a: A) => Promise<R | { ok: false; error: 'UNAUTHORIZED' }>`, for actions.
  - `proxy.ts` matcher `['/admin/:path*']`: refreshes the session, and sends signed-out requests (other than `/admin/login`) to login.
  - `signInAction(prev, formData)` returns `{ error: string | null }`. The copy for wrong credentials is "That email and password don't match. Try again or reset your password." (mockup).
  - `resetPasswordAction(formData)` always says "If that email is registered, we've sent a reset link" (no account enumeration).
  - Sign-in is limited to 10 per IP per 10 minutes, using phase 2's `rateLimit`.
- [ ] **Step 1: Failing tests.**
  - The proxy's `shouldRedirect(pathname, hasSession)` decides correctly for `/admin/orders` and `/admin/login` with and without a session (pure helper exported from `proxy.ts`).
  - `getOwner` is null for a non-admin user and returns the name for an owner (integration, via the test user).
  - The login form shows the error copy on failure, and its button reads "Signing in…" while pending.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** Read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` and the `@supabase/ssr` README in `node_modules/@supabase/ssr` first. `scripts/create-owner.ts` reads the password with hidden input (Node `readline`, muted output) and calls `auth.admin.createUser({ email, password, email_confirm: true })`, then inserts into `admins`. **Never run it in this session.**
- [ ] **Step 4: Run.** Expected: PASS. **Step 5: Commit** `feat(admin): owner sign-in, sessions and route protection`.

### Task 3: Owner order services

**Files:** `src/server/admin/orders.ts`
**Test:** `tests/integration/admin-orders.test.ts`

**Interfaces:**
- Consumes: `transitionOrder`, `canTransition`, `serverEnv`.
- Produces:
  - `type BoardOrder = { id; ref; status; version; fulfillment; createdAt; paidAt; items: {name, qty}[]; totalKobo; customerName; customerPhone; attention: string | null; attentionNote: string | null }`
  - `loadBoard(db?): Promise<{ orders: BoardOrder[]; doneToday: BoardOrder[] }>`: env-scoped, statuses in (`paid`, `preparing`, `ready`, `out_for_delivery`), oldest paid first. `doneToday` holds finished statuses since Lagos midnight (`lagosDateAt(now,'00:00')`).
  - `loadOrderDetail(id)`: `BoardOrder` plus `{ email, events: {to, at, actor}[], payment: {status, channel, paidAt, reference}, refunds: {amountKobo, status, fault, createdAt}[] }`
  - `advanceOrder(id, to, expectedVersion)` returns `{ ok: true; version } | { ok: false; error: 'CONFLICT' | 'INVALID' }` (actor `owner:<userId>`).
  - `resolveAttention(id, action: 'dismiss' | 'cook')`:
    - `cook` is for `late_payment`: it clears the attention and keeps the order `paid`.
    - `dismiss` clears the attention.
    - Both write an `order_events` row with `from_status = to_status = <current status>`, `actor 'owner:<id>'` and `data { attention_resolved: <previous value>, action }`. The events table requires `to_status`; this keeps the audit trail without a fake transition.
  - `nextAction(o: Pick<BoardOrder,'status'|'fulfillment'>)` returns `{ to: OrderStatus; label: 'Start packing' | 'Ready' | 'Handed over' } | null`, pure, with the labels per the mockup.
- [ ] **Step 1: Failing tests.**
  - The `nextAction` table (unit, in `tests/unit/next-action.test.ts`).
  - `loadBoard excludes pending_payment and expired and other envs`.
  - `advanceOrder moves paid→preparing with one event`.
  - `stale action returns CONFLICT` (Review Focus 2, server side): two `advanceOrder` calls with the same version, so one gets `CONFLICT`.
  - `resolveAttention cook keeps paid and clears the flag`.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** **Step 4: Run.** Expected: PASS. **Step 5: Commit** `feat(admin): board query, order detail and one-tap transitions`.

### Task 4: Owner shell and order detail pages

**Files:** `src/app/admin/(app)/layout.tsx` (bottom nav: Orders, Menu, Today, Settings, with icons from the mockup), `src/app/admin/(app)/orders/[id]/page.tsx`, `src/components/admin/{bottom-nav.tsx,order-detail.tsx,big-action.tsx}`, `src/app/admin/(app)/orders/actions.ts` (`advanceAction`, `resolveAttentionAction`, wrapped in `withOwner`)
**Test:** `tests/unit/order-detail.test.tsx`

**Interfaces:**
- `OrderDetail({ order })` shows:
  - ref (large), status, items, the customer's name
  - Call (`tel:`) and WhatsApp (`whatsappLink` with the message "Hello <name>, this is FK Kitchen about order <ref>.") as a stacking pair
  - payment line, refunds, history
  - one big bottom button from `nextAction`, plus "Cancel order" (Task 8)
- [ ] **Step 1: Failing tests.**
  - The big button label matches `nextAction`.
  - The WhatsApp href includes the encoded ref.
  - No big button for `picked_up`.
  - At least one rendered button carries the owner-sized class (min height 48px).
- [ ] **Step 2–4.** RED, implement, GREEN. **Step 5: Commit** `feat(admin): owner shell and order detail`.

### Task 5: Live board

**Files:** `src/app/admin/(app)/orders/page.tsx`, `src/components/admin/{board.tsx,order-card.tsx,attention-strip.tsx,status-chips.tsx,taking-orders-switch.tsx}`, `src/components/admin/use-board.ts` (data hook)
**Test:** `tests/unit/board.test.tsx`

**Interfaces:**
- `useBoard(initial, deps = { fetchBoard, subscribe })` returns `{ data, connection: 'live'|'reconnecting'|'offline', refresh() }`. It:
  - subscribes to `postgres_changes` on `orders` filtered `env=eq.<appEnv>` and refetches on every change;
  - refetches on reconnect, on `visibilitychange` to visible, and every 30 s as a fallback (NFR-R2, E31).

  `deps` are injectable so tests don't need a socket.
- `Board`:
  - phone layout: status chips with counts (New / Packing / Ready), the Needs-attention strip on top, cards for the selected chip, and a "Done today" collapsible;
  - tablet (≥ 900px): the chips become columns;
  - an empty state per column;
  - a Live / Reconnecting indicator;
  - the Taking-orders switch (`setAcceptingOrdersAction`, Task 10).
- Card action: an optimistic move (`useOptimistic`). On `CONFLICT` it shows the toast "This order was updated on another device. Refreshed." and refetches.
- [ ] **Step 1: Failing tests** (fake deps):
  - `chips count orders per status`
  - `tapping Start packing calls advance with the card's version`
  - `stale action returns CONFLICT and the board refetches` (Review Focus 2, client side)
  - `attention items render in the strip with their note`
  - `connection indicator shows Reconnecting when subscribe reports CLOSED`
- [ ] **Step 2–4.** RED, implement, GREEN. **Step 5: Commit** `feat(admin): live order board`.

### Task 6: Start shift, new-order alert, wake lock, session overlay

**Files:** `src/components/admin/{shift.tsx,new-order-alert.tsx,session-overlay.tsx}`, `public/sounds/new-order.mp3` (generated: a short chime made with the Web Audio API is acceptable instead of a file; record the choice), plus a modified `board.tsx`
**Test:** `tests/unit/shift.test.tsx`

**Interfaces:**
- `ShiftProvider`:
  - the "Start shift" button unlocks audio (a user gesture) and requests `navigator.wakeLock.request('screen')`, re-requesting it on `visibilitychange`;
  - flashes the tab title while alerts are unacknowledged;
  - vibrates with `navigator.vibrate([300,150,300])` where supported (FR-24, FR-33a, E32).
- `NewOrderAlert`:
  - full screen, showing the newest unacknowledged paid order (ref, items, "Open order");
  - repeats the sound every 4 s until tapped;
  - acknowledgement is kept in `localStorage` (`fk-acked-orders`) per order id, so a reload doesn't re-ring acknowledged orders.
- `SessionOverlay`: when any action returns `UNAUTHORIZED` or `getSession()` is null, it overlays the sign-in form over the still-mounted board, and calls `refresh()` after a successful sign-in (Review Focus 4).
- [ ] **Step 1: Failing tests.**
  - `a new paid order rings until acknowledged` (fake timers; an injected `play` spy is called again after 4 s, then stops after the tap).
  - `acknowledged orders do not ring after reload`.
  - `board refetches on reconnect and on visibility change` (Review Focus 1).
  - `expired session shows the login overlay and keeps the board mounted` (Review Focus 4).
- [ ] **Step 2–4.** RED, implement, GREEN. **Step 5: Commit** `feat(admin): start shift, ringing new-order alert, wake lock, session overlay`.

### Task 7: Paystack refunds

**Files:** `src/server/payments/paystack/{types.ts,http.ts,fake.ts}` (add `refund`), `src/server/payments/refunds.ts`, job handler `process_refund`
**Tests:** `tests/unit/refund-amount.test.ts`, `tests/unit/paystack.test.ts` (refund), `tests/integration/refunds.test.ts`

**Interfaces:**
- `PaystackClient.refund(reference: string, amountKobo: number)` returns `{ providerRef: string; status: 'pending' | 'processed' | 'failed' }`. HTTP: `POST /refund` with `{ transaction: reference, amount }`. Check the field names against `PaystackHQ/openapi` (`main/resources/refund`) via `gh api`, as in phase 2.
- `computeRefundAmount(order: { totalKobo; processingFeeKobo }, fault: 'customer'|'kitchen'|'provider', alreadyRefundedKobo: number)` returns the kobo amount, capped at the remainder.
- `requestRefund({ orderId, amountKobo, fault, reason, ownerId })` returns `{ ok: true; refundId } | { ok: false; error: 'NOTHING_TO_REFUND' | 'EXCEEDS_PAID' | 'NOT_PAID' }`. It inserts a `refunds` row (pending, via the existing trigger) and enqueues `process_refund` with `dedupeKey refund:<id>`.
- `process_refund` calls Paystack. On `processed` or `pending` it stores `provider_ref`; on `failed` it sets the order's `attention='refund_failed'`. Retries are 3× (the default schedule).
- [ ] **Step 1: Failing tests.**
  - The amounts table: customer fault gives total − fee, kitchen gives the total, and the cap uses what was already refunded.
  - The HTTP refund request body.
  - `double refund submit creates one refund` (Review Focus 3): two concurrent `requestRefund` calls for the full amount give one `ok` and one `EXCEEDS_PAID`.
  - `failed provider refund flags refund_failed`.
- [ ] **Step 2–4.** RED, implement, GREEN. **Step 5: Commit** `feat(payments): fault-based refunds through Paystack`.

### Task 8: Cancel and refund screen

**Files:** `src/server/admin/orders.ts` (`cancelOrder`), `src/app/admin/(app)/orders/[id]/cancel/page.tsx`, `src/components/admin/cancel-refund-form.tsx`
**Test:** `tests/unit/cancel-refund-form.test.tsx`, plus additions to `tests/integration/admin-orders.test.ts`

**Interfaces:**
- `cancelOrder({ orderId, expectedVersion, fault, amountKobo, reason })` transitions to `cancelled` (allowed from paid, preparing, ready, or out_for_delivery), then calls `requestRefund` unless `amountKobo` is 0. It returns `{ ok: true } | { ok: false; error: 'CONFLICT' | 'INVALID' | <refund errors> }`.
- The form:
  - fault radio cards: "Customer asked to cancel" → customer; "We ran out / our mistake" → kitchen; "Rider or delivery problem" → provider;
  - the amount is pre-filled from `computeRefundAmount` and editable down only;
  - it explains the fee rule in one sentence;
  - the confirm button reads "Cancel and refund ₦X".
- [ ] **Step 1: Failing tests.**
  - Switching fault re-fills the amount.
  - The amount can't exceed the maximum (the button is disabled, with a message).
  - The confirm label shows the amount.
  - Integration: `cancelOrder` with kitchen fault leaves the order cancelled, with one pending refund for the full total.
- [ ] **Step 2–4.** RED, implement, GREEN. **Step 5: Commit** `feat(admin): cancel with fault-based refund`.

### Task 9: Menu admin

**Files:** `src/server/admin/catalog.ts`, `src/app/admin/(app)/menu/{page.tsx,[id]/page.tsx,actions.ts}`, `src/components/admin/{menu-list.tsx,menu-item-form.tsx}`
**Tests:** `tests/unit/menu-item-form.test.tsx`, `tests/integration/admin-catalog.test.ts`

**Interfaces:**
- `setSoldOut(id, soldOut)`
- `upsertMenuItem(input: { id?; name; slug?; description; priceKobo; badge?; isFeatured; sortOrder; seoTitle?; seoDescription?; imageAlt? })`
  - The slug is generated from the name plus `-moinmoin` when not given; the spec §2b format is enforced (`^[a-z0-9-]+-moinmoin$`).
  - Price is entered in naira and converted with `nairaToKobo`.
- `uploadMenuPhoto(id, file: File)`: at most 4 MB, jpeg/png/webp only, stored at `menu-photos/<id>/<timestamp>.<ext>`; sets `image_path` to the public URL.
- Every write calls `updateTag(MENU_TAG)`.
- Guard: unsetting the only featured item is refused with "Choose another best seller first".
- SEO fields fall back to generated values when empty (FR-43). Add `seoTitle()` and `seoDescription()` helpers to `src/server/catalog/seo.ts`, and use them in the item page's `generateMetadata`.
- Test isolation: create items with slug `zz-test-<uuid>-moinmoin`, delete them in `afterAll`, and never toggle live items.
- [ ] **Step 1: Failing tests.**
  - `setSoldOut calls updateTag(menu)` (mock `next/cache`).
  - Upsert generates the slug and converts the price.
  - A price of 0 is rejected.
  - `featured item cannot be unset while it is the only featured` (Review Focus 5).
  - The form shows "How it appears on Google" with the fallback preview.
  - A photo over 4 MB is rejected.
- [ ] **Step 2–4.** RED, implement, GREEN. **Step 5: Commit** `feat(admin): menu editing, sold-out switches, photos and SEO fields`.

### Task 10: Settings

**Files:** `src/server/admin/settings.ts`, `src/app/admin/(app)/settings/{page.tsx,actions.ts}`, `src/components/admin/settings-form.tsx`
**Tests:** `tests/unit/settings-form.test.tsx`, `tests/integration/admin-settings.test.ts` (restores the original row in `finally`)

**Interfaces:**
- `updateSettings(patch)`, Zod-validated:
  - `openTime < closeTime`, `prepBufferMin` 0–240, caps above 0, `kitchenPhone` normalised, radius 1–30.
  - The manual delivery bands are phase 4.
- `setAcceptingOrders(on, message?)`: E36 adds a closure message. If this needs a new column, `store_settings.closed_message text`, the migration goes in this task, and the hero shows it when switched off.
- Both call `updateTag(SETTINGS_TAG)`.
- [ ] **Step 1: Failing tests.** An invalid time order is rejected. The phone is normalised. The switch updates and tags. The closed message shows on the public hero (a `heroLine` unit test).
- [ ] **Step 2–4.** RED, implement, GREEN. **Step 5: Commit** `feat(admin): settings and accepting-orders switch`.

### Task 11: Alerts and email

**Files:** `src/server/alerts/{sender.ts,resend.ts,fake.ts,alerts.ts}`, job handler `send_alert`, `src/lib/env.ts` (`RESEND_API_KEY`, `ALERT_EMAIL_TO`, `ALERT_EMAIL_FROM`, all required in production)
**Tests:** `tests/unit/resend.test.ts`, `tests/integration/alerts.test.ts`

**Interfaces:**
- `AlertSender.send({ subject, text })`, implemented by `ResendSender`. Resend's API: `POST https://api.resend.com/emails` with `{ from, to, subject, text }` and a Bearer key; check this against Resend's public OpenAPI or README via `gh api` and record the source.
- `raiseAlert(kind: 'amount_mismatch' | 'dispute' | 'dead_job' | 'refund_failed', id, details)` enqueues `send_alert` with `dedupeKey alert:<kind>:<id>`.
- **Hooks:**
  - `applyVerification` (mismatch), `processPaystackEvent` (dispute) and `process_refund` (failed) call `raiseAlert`.
  - The runner calls `raiseAlert('dead_job', job.id, …)` when a job goes dead. Never for `send_alert` itself, to avoid loops.
- Copy is plain-language, for example "Order FK-4M8D: Paystack reported ₦X but the order total is ₦Y. Check it in the dashboard."
- [ ] **Step 1: Failing tests.**
  - The Resend request shape.
  - `mismatch raises one alert even if applied twice`.
  - `a dead job raises an alert, a dead send_alert does not`.
  - Production env without the keys refuses to start.
- [ ] **Step 2–4.** RED, implement, GREEN. **Step 5: Commit** `feat(alerts): owner email alerts via Resend with dedupe`.

### Task 12: Today (summary and health)

**Files:** `src/server/admin/summary.ts`, `src/app/admin/(app)/today/page.tsx`, `src/components/admin/{today-summary.tsx,health-panel.tsx}`, plus a health banner on the board
**Tests:** `tests/unit/summary.test.ts` (pure aggregation), `tests/integration/summary.test.ts`, `tests/unit/health-panel.test.tsx`

**Interfaces:**
- `summarise(orders, refunds)`: pure. Returns `{ orders, revenueKobo, processingFeesKobo, refundsKobo, netKobo }`. Revenue is `subtotal + delivery` of paid-or-later orders today, in Lagos time (FR-28).
- `healthCheck()` returns `{ deadJobs: number; webhookErrors24h: number; stalePending: number; lastJobRunAt: string | null; ok: boolean }` (§15), with each count scoped to the env. `lastJobRunAt` is the newest `done` job's `updated_at`, and it warns after 5 minutes without one (the cron is down).
- The plain-language panel reads "Payments: OK" / "3 background tasks failed — tap to see".
- [ ] **Step 1: Failing tests.** The aggregation maths (late paid counts; cancelled-with-refund nets out). The health thresholds. The panel copy for ok and not ok.
- [ ] **Step 2–4.** RED, implement, GREEN. **Step 5: Commit** `feat(admin): today summary and plain-language health check`.

### Task 13: Phase exit
- [ ] **Step 1: Full local suite** (`lint`, `typecheck`, `test`, `test:int`, clean `build`). Check by SQL that no test users, orders, jobs or items remain.
- [ ] **Step 2: Phone-width browser walk-through** using a test owner created by the test helper. Run it during opening hours, or with the hours temporarily opened and then restored:
  - sign in
  - a paid order rings
  - Start packing → Ready → Handed over
  - cancel and refund on a second order
  - a sold-out toggle shows on the public menu straight away
  - screenshots of each screen
- [ ] **Step 3: Whole-branch review** (fresh reviewer). One fix pass.
- [ ] **Step 4: Push and open the PR** stacked on #2.

## Deliberately not in phase 3
- **Phase 4:** rider and delivery exceptions, `retryDelivery`, manual delivery bands.
- **Phase 6:** TOTP 2FA, Sentry, backups (the health panel shows "Backups: not set up yet" until then).
