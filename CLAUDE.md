@AGENTS.md

# FK Kitchen: working rules

This is an online ordering web app for FK Kitchen, a moinmoin kitchen in Ibadan:
- a customer site (menu, cart, checkout with Paystack, tracking, delivery);
- an owner dashboard under `/admin`.

Where things are:
- **Spec:** `docs/superpowers/specs/2026-11-29-fk-kitchen-ordering-design.md`, the binding authority.
- **Roadmap and phase plans:** `docs/superpowers/plans/`.
- **Current state and next steps:** `docs/STATUS.md`. Read it first.

## Commands
```
pnpm dev            # local app on :3000 (APP_ENV=local: fake Paystack at /dev/paystack/<ref>)
pnpm lint           # eslint
pnpm typecheck      # next typegen && tsc
pnpm test           # unit tests (Vitest, jsdom)
pnpm test:int       # integration tests against the LIVE Supabase project (~8–10 min)
pnpm build          # production build
pnpm jobs:tick      # run the background job runner once (local)
```
- For a local delivery demo, run `DELIVERY_PROVIDER=mock GEOCODER=fake pnpm dev`.
- The mock rider controls are at `/dev/delivery/<order ref>` (local only).

## Hard rules
- **The single Supabase project (ref `utevbevnitjqlyqnhcmk`) is both development and production** (owner decision).
  - Integration tests and walk-throughs write to the live database. Tests mark their data:
    - phones `+23480000000xx`;
    - `FK-TEST-` refs;
    - `zz-test-` menu items;
    - `owner-test-…@example.com` users with role `tester`;
    - quotes with provider `test-…`.
  - Tests clean up after themselves (`deleteTestOrders`, `deleteTestUsers`).
  - Never assert on or change live business rows. Store settings may only be changed if the original is restored in full. Delivery tests pass settings in memory instead.
  - Rows carry `env` (`local` / `preview` / `production`). Jobs, polling and the board only touch their own `env`.
- **Migrations:** apply through the Supabase MCP (`apply_migration`), then save the file as `supabase/migrations/<returned version>_<name>.sql` and update `src/lib/supabase/database.types.ts`. Additive only: no `drop`, no destructive SQL without the owner's explicit OK.
- **Secrets:**
  - Never print `.env`, `.env.local` or `.mcp.json`, and never commit them (they are git-ignored).
  - Never put secret values into Vercel or any other service yourself; the owner does that.
  - `pnpm owner:create` sets a password, so only the owner runs it.
- **Verification:** there is no CI (GitHub Actions is permanently billing-locked; `.github/` was removed). Run `pnpm lint && pnpm typecheck && pnpm test && pnpm test:int && pnpm build` locally before calling anything done.
- **Next.js 16.4 with Cache Components:**
  - read `node_modules/next/dist/docs/` before using any Next API;
  - `proxy.ts` replaces middleware;
  - request data goes inside `<Suspense>`;
  - `updateTag` only in server actions.
- **Money:** integer kobo everywhere. The customer pays the Paystack fee (`computeTotals` in `src/lib/paystack-fee.ts`). The kitchen never pays a delivery price difference.
- **Deferred items:** every deferred minor, ruling or owner-setup item goes in `docs/review/deferred-items.md`, by phase (statuses Open / Re-check / Ruling / Setup / Fixed). The owner will review them all after the last phase.

## UI rules (owner)
- **Owner pages:** phone-first, body text 17–18px or larger, high contrast, tap targets 48px or larger, one obvious action per order.
- **Buttons never wrap**; a pair stacks instead.
- **No generic AI-looking UI.** The benchmarks are Chowdeck and Glovo. Design tokens are in `src/styles/tokens.css`, and the mockups are in `docs/design/mockups/`.

## Workflow
Each phase follows the superpowers skills:
1. `writing-plans` produces a plan in `docs/superpowers/plans/`, and the owner approves it.
2. The owner has chosen **native** execution (`executing-plans`) for phases 3 and 4: test-first, with a ledger in the git-ignored `.superpowers/sdd/<plan>/progress.md`, and every deviation recorded as `Ruling:`.
3. A final whole-branch review on the most capable model.
4. One fix pass, each fix proven by a test that fails first.
5. A browser walk-through at phone width.
6. Append the phase to `docs/review/deferred-items.md`.
7. Open a PR.

PRs are stacked, each phase branched from the previous one:
- #1 `phase-1-foundation` → `main`
- #2 → #1
- #3 → #2
- #4 `phase-4-delivery` → #3

## Deploy (Vercel project `fk-kitchen`)
- https://fk-kitchen.vercel.app is a **showcase**, not a real shop.
  - Vercel Production has `APP_ENV=preview` and `DEMO_MODE=1`, so the fake checkout is allowed.
  - It is deployed from the working tree with `vercel deploy --prod --yes --force`. `--force` skips the build cache: a stale cache once served the starter stylesheet.
  - `.vercelignore` keeps local secrets out of the upload.
- Before launch, undo it all: see `docs/review/deferred-items.md` → S10.
