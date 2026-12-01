# Deferred items: review after all phases

Everything we chose not to fix during a phase, however small, so that we can review it all once the build is finished. Each phase appends its own section when it closes.

**Status key**

| Status | Meaning |
| --- | --- |
| Open | Deferred; not yet fixed. |
| Re-check | Possibly fixed by later work, but not confirmed. Verify during the review. |
| Ruling | A deliberate decision taken during the build. Review it, and reverse it if it no longer holds. |
| Setup | Something the owner sets up outside the code. |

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
| 2.6 | **`previewAction` is unthrottled.** It is a public server action with no rate limit, and makes two uncached database reads per call. | Open |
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
