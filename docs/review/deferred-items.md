# Deferred items: review after all phases

Everything we chose not to fix during a phase, however small, so that we can review it all once the build is finished. Each phase appends its own section when it closes.

**Status key**

| Status | Meaning |
| --- | --- |
| Open | Deferred; not yet fixed. |
| Re-check | Possibly fixed by later work, but not confirmed. Verify during the review. |
| Ruling | A deliberate decision taken during the build. Review it, and reverse it if it no longer holds. |
| Setup | Something the owner sets up outside the code. |
| Fixed | Was deferred, then fixed in a later phase (the phase is named). |

---

## Owner setup still outstanding

| # | Item | Status |
| --- | --- | --- |
| S1 | Create the owner account with `pnpm owner:create`. See `docs/runbooks/owner-account.md`. | Setup |
| S2 | Add the Resend keys (`RESEND_API_KEY`, `ALERT_EMAIL_TO`, `ALERT_EMAIL_FROM`). Production refuses to start without them. | Setup |
| S3 | In Supabase, set up SMTP, the Site URL and redirect URLs, and the password-reset email template. | Setup |
| S4 | In Supabase Auth, turn on leaked-password protection. | Setup |
| S5 | Provide a Paystack test key, then run the refund sandbox check before taking real refunds. | Setup |
| S6 | Confirm the address set in `RECEIPT_FALLBACK_EMAIL` is one the owner controls. | Setup |
| S8 | Choose the delivery company (spec §11 selection criteria: a price held for at least 30 minutes, scheduled pickup, an API with webhooks). Its adapter is then added and must pass the shared contract suite. Until then, delivery is your own rider or off. | Setup |
| S9 | In Settings → Delivery, set the kitchen's exact map pin and your own-rider prices by distance, then switch delivery on. | Setup |
| S10 | **Before launch, undo the showcase deploy setup.** On 2026-12-06, https://fk-kitchen.vercel.app was deployed from `phase-4-delivery` as a showcase, with Vercel Production set to `APP_ENV=preview` and `DEMO_MODE=1`. In that mode the fake "Pay successfully" checkout works, so anyone with the link can create fake paid orders. They are tagged `preview` and kept off a production board, but they sit in the shared database. The automated security review flagged this (high), and the owner approved it knowingly. At launch: remove `DEMO_MODE`, set `APP_ENV=production` with the live Paystack key, `SITE_URL`, the receipt inbox and the Resend keys, and delete `preview` test orders. | Setup |
| S11 | **Unused secret in Vercel.** The project also has a `DB_PASSWORD` variable that the app doesn't use. Remove it. | Setup |
| S7 | GitHub Actions is permanently billing-locked, so CI has been removed. Checks run locally: `pnpm lint`, `typecheck`, `test`, `test:int`, `build`. Restore a workflow if billing is ever fixed. | Ruling |

---

## Phase 1: Foundation (PR #1)

The final review's minor findings (items 7–19 in its report) have all been fixed since, so none are open. The rulings below are still worth reviewing.

| # | Item | Status |
| --- | --- | --- |
| 1.1 | **Shared database.** FK-Kitchen is one Supabase project serving as both development and production (owner decision). Tests run against it and clean up after themselves, using test phones `+23480000000xx`, `zz-test-*` items and `owner-test-*` users. Consider a separate project before launch. | Ruling |
| 1.2 | **Menu page streaming.** The fine-grained Suspense boundaries for a static menu shell were deferred. This is an SEO polish item; the menu HTML already streams in the first response. | Ruling |
| 1.3 | **Old menu addresses.** Menu slugs are `<name>-moinmoin`. The old short URLs show a not-found page marked noindex, with no redirects, because the site wasn't public yet. | Ruling |
| 1.4 | **No end-to-end tests.** There is no Playwright suite, and integration tests never ran in CI (CI has now been removed). | Ruling |

---

## Phase 2: Checkout and Paystack (PR #2)

| # | Item | Status |
| --- | --- | --- |
| 2.1 | **Payment confirmation after two conflicts.** After two version conflicts, the loop in `confirm.ts` returns `already_paid` without checking the order's status. It should throw, so the job retries. | Open |
| 2.2 | **Jobs that crash the process can retry forever.** When a job crashes the process, it is reclaimed after its lock expires. `claim_jobs_env` never checks `attempts >= max_attempts`, so it can retry forever. It should mark those jobs dead. | Open |
| 2.3 | **A declined card hides "Resume payment".** After one declined card attempt, `paymentState` returns `failed`, which may hide "Resume payment" while the order is still payable. Check the wording shown on the tracking page for that state. | Re-check |
| 2.4 | **Tracking page polling can overlap.** The interval callbacks in `track-status.tsx` can overlap when a check is slow. Errors are now caught. | Open |
| 2.5 | **The "paying" banner has no dismiss button.** It can cover the header for 30–90 minutes. | Re-check |
| 2.6 | **`previewAction` is unthrottled.** It is a public server action with no rate limit, and makes two uncached database reads per call. Now limited to 30 per IP per minute. | Fixed (phase 4) |
| 2.7 | **Receipt list keys can collide.** The receipt list uses `key={i.name}`, which collides if two lines share a name. | Open |
| 2.8 | **Client IP spoofing.** `clientIp` trusts `x-real-ip`, which is correct on Vercel but specific to that platform. Elsewhere, a spoofed header lets someone get around the per-IP limits. | Ruling |

---

## Phase 3: Owner dashboard (PR #3)

### Deferred minors (final review)

| # | Item | Status |
| --- | --- | --- |
| 3.1 | **Board step action is too permissive.** `advanceAction` accepts any legal step, including `paid → cancelled`, which skips the refund screen. It should allow only `nextAction(order).to`. | Open |
| 3.2 | **Refunds don't record who asked.** `requestRefund` saves `requested_by: null`, even though the owner's id is known. | Open |
| 3.3 | **Photo uploads leave loose ends.** `uploadMenuPhoto` ignores a failed `menu_items` update, and never deletes the previous photo from storage. | Open |
| 3.4 | **Photo descriptions aren't used.** `image_alt` is saved but not used as the `alt` text on the public site. | Open |
| 3.5 | **Webhook health isn't per environment.** The health check doesn't scope `webhook_events` by environment, so dev-side errors show in production's check. | Open |
| 3.6 | **Failed queries look healthy.** `healthCheck` and `todaySummary` turn query errors into zeros, so a failure reads as "OK" or "₦0". | Open |
| 3.7 | **Owner check runs per row.** The RLS policies call `is_owner()` once per row. Wrap it as `(select public.is_owner())` so it runs once per query. | Open |
| 3.8 | **Small owner text.** Some secondary owner text is 14–15px (the Paystack reference, KPI labels, nav labels), under the 17–18px rule. | Open |
| 3.9 | **Status tabs and screen readers.** The board's status chips use `role="tab"` without `aria-controls`. | Open |
| 3.10 | **`/admin` shows a 404.** The root has no page. It should redirect to `/admin/orders`. | Open |
| 3.11 | **Passwords are trimmed.** `scripts/create-owner.ts` trims spaces from the password. | Open |
| 3.12 | **Featured guard race.** The guard checks, then updates. Two un-features at the same moment could leave no featured item. Unlikely with one owner. | Open |
| 3.13 | **Test items appear on the public menu.** `admin-catalog` test items show on the public menu for a few seconds while tests run, because `menu_items` has no environment column. Add a guard, or take these tests out of `test:int`, before launch. | Open |
| 3.14 | **Rate-limit test flakes.** The rate-limit integration test can fail when its four calls straddle a minute boundary (fixed window). | Open |

### Rulings

| # | Item | Status |
| --- | --- | --- |
| 3.15 | **Paystack refund requests.** The refund request is built from Paystack's OpenAPI definition, but the shape of the response is unconfirmed; it is parsed leniently. Confirm it with the sandbox check (S5). | Ruling |
| 3.16 | **Refunds are never sent twice.** A refund is marked "sending" before the POST. A retry that finds that mark never sends again; it flags the order "check Paystack before refunding again". After a timeout, the owner checks the Paystack dashboard by hand. | Ruling |
| 3.17 | **Tester role.** The `tester` role exists only for automated tests, and the app refuses it in production. | Ruling |
| 3.18 | **Live feed environment.** The owner layout reads `APP_ENV` at build time. If it differed at runtime, the live feed would watch the wrong environment's orders. | Ruling |
| 3.19 | **Refunds only for cancelled orders.** Refunds are limited to cancel and cancelled orders. A standalone partial refund for an order that wasn't cancelled (FR-15) is done in the Paystack dashboard for now. | Ruling |
| 3.20 | **Proxy and session code.** The proxy and session glue are covered only by the browser walk-through; the redirect rules themselves are unit-tested. | Ruling |
| 3.21 | **New-order sound.** It is a Web Audio chime generated in the browser, not a sound file. | Ruling |

---

## Phase 4: Delivery (PR #4)

### Deferred minors (final review and walk-through)

| # | Item | Status |
| --- | --- | --- |
| 4.1 | **Dedupe keys are shared across environments.** Periodic job keys (`poll_deliveries:<window>`, and the older `reconcile:`/`expire:` keys) aren't prefixed with the environment. A local tick can take production's slot for that minute, and production's job is then skipped. | Open |
| 4.2 | **Fresh quote id not kept.** When booking re-prices an expired quote, the new quote's company id isn't passed on, and `orders.quote_id` isn't updated. A real company's price lock could be lost. | Open |
| 4.3 | **Re-delivery logs a wrong difference.** `price_difference_kobo` on a re-delivery records the original fee as "kept by the kitchen". | Open |
| 4.4 | **One email per alert kind per order.** Alerts are deduplicated per (kind, order), so a second price change or a second booking failure on the same order sends no email. | Open |
| 4.5 | **`delivery_failed` has two meanings.** It means both "drop-off failed" and "the company cancel failed". The owner panel shows "Re-deliver" for both. A company-reported failure before pickup gives a Re-deliver button that does nothing. | Open |
| 4.6 | **Wrong copy after a second rider cancel.** The customer panel shows "Finding you another rider" for any cancelled delivery, including after the second cancel, when nothing is re-booked. | Open |
| 4.7 | **Stale deliveries show dead buttons.** `delivery_stale` shows Retry and Own rider, but `retryDelivery` refuses a delivery that is already booked. | Open |
| 4.8 | **No app-wide Nominatim throttle.** The only limit is 10 per IP per minute. Nominatim's usage policy is 1 request per second for the whole app. | Open |
| 4.9 | **Stale tracking copy after delivery.** The headline still says "We'll send it out as soon as it's packed", and "Track the rider" and "Call rider" stay visible. | Open |
| 4.10 | **Receipt missing the top-up.** The customer receipt doesn't list a delivery top-up payment. | Open |
| 4.11 | **Kitchen pin labelled "Your door".** The marker title on the Settings map is fixed text. | Open |
| 4.12a | **Blank switch segment in dark mode.** On the deployed home page in dark mode, one segment of the Delivery/Pickup switch shows as a blank white block (seen 2026-12-06). Phase 5 restyle. | Open |
| 4.12 | **Walk-through leftovers.** Local `webhook_events` (`delivery:mock`), jobs and rate-limit rows from the walk-through are left for the daily retention job. | Open |

### Rulings

| # | Item | Status |
| --- | --- | --- |
| 4.13 | **No real delivery company yet (D1).** Only the mock (local and preview only) and own-rider adapters exist. Company mode can't be switched on until a company is connected. | Ruling |
| 4.14 | **Own-rider pricing (D4).** Bands use straight-line distance from the kitchen pin. ETA is `prep + 10 + 4 min per km`. | Ruling |
| 4.15 | **A lower price at booking.** The kitchen keeps the difference and it is logged (D5, client question open, §21). | Ruling |
| 4.16 | **Failed drop-off refund.** Total minus the processing fee only (D5, client question open). Re-delivery charges the whole new delivery through a top-up. Pickup is no longer offered once the food has left with a rider. | Ruling |
| 4.17 | **Top-ups (D6).** A top-up is a separate Paystack payment grossed up for Paystack's fee. The order's totals stay as first paid. Each top-up is bound to the exact hold and fee it priced, so it never releases a different hold. Top-ups are refunded in full on any cancel or switch to pickup, and automatically if paid after the choice was made or for another hold. | Ruling |
| 4.18 | **"Stale" means a silent company.** It is nothing heard for 15 minutes: no status change and no successful poll. A company that keeps answering with a frozen status is never flagged. | Ruling |
| 4.19 | **Rider cancels after pickup.** This flags `rider_cancelled` instead of re-booking automatically. | Ruling |
| 4.20 | **One external id per delivery attempt** (`FK-XXXX`, `FK-XXXX-2`, …). A re-booking is never matched to a dead booking. | Ruling |
| 4.21 | **One booking run at a time.** A 90-second lease per delivery stops two booking runs at once. Exactly-one booking still also relies on the real company honouring our external id, so check this when the adapter is written. | Ruling |
| 4.22 | **Tracking page privacy.** It shows the rider's name and phone, never the customer's address. | Ruling |
| 4.23 | **Test seams.** `pollDeliveries` and `reconcileTopUps` take `orderIds`/`providerFor`, so integration tests touch only their own rows. | Ruling |
| 4.24 | **Walk-through fixes without automated tests.** The map no longer covers overlays (`isolate`), and `createServerSupabase` awaits `connection()`. Both were checked in the browser only. | Ruling |

