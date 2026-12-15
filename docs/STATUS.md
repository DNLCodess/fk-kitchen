# FK Kitchen: where things stand

_Last updated 2026-12-15._

## Done

| Phase | Branch | PR | State |
| --- | --- | --- | --- |
| 1 Foundation (database, business rules, menu and cart) | `phase-1-foundation` | #1 → `main` | open, not merged |
| 2 Checkout and Paystack | `phase-2-checkout` | #2 → #1 | open, not merged |
| 3 Owner dashboard | `phase-3-owner` | #3 → #2 | open, not merged |
| 4 Delivery | `phase-4-delivery` | #4 → #3 | open, not merged |
| 5 Immersive public site and SEO | `phase-5-public-site-seo` | #5 → #4 | **the current branch, holding all five phases**; in review |

- `main` still holds only the starting scaffold.
- The last full run on `phase-4-delivery` passed lint, typecheck, unit (508), integration (204) and build.
- Phase 5 adds the SEO layer and marketing pages (metadata, JSON-LD, sitemap/robots, OG images, `/about` `/delivery` `/faq` `/contact`, an MDX `/blog`, Vercel analytics, tracking review/reorder/share). Local gate: lint, typecheck, unit (561), build, and `pnpm perf` (shared first-load JS 129.6 KB, under the 130 KB budget) all green. A fresh whole-branch review on Opus found no Critical; its one actionable Important (a hardcoded FAQ radius) was fixed test-first.
- Integration: **203/205**. The 2 failures are store-hours tests broken by the S10 showcase hours in the shared live DB (`open 00:00 / close 23:59`), not Phase 5 — see deferred item 5.17. They pass once S10 restores 09:00–17:00 at launch.

## Live showcase

https://fk-kitchen.vercel.app shows all four phases.
- Checkout is fake ("Pay successfully").
- The shop is open 00:00–23:59, for the showcase.
- Owner sign-in is at `/admin/login`, once an owner account exists (see below).

To redeploy after changes:
```
vercel deploy --prod --yes --force
```

## Waiting on the owner

- Create the owner account: run `pnpm owner:create` (it asks for email, name, and a hidden password). Then the "Taking orders" switch on `/admin/orders` opens and closes the shop.
- Paystack account and a test key, so real test checkout can replace the demo mode.
- The delivery company choice. Meanwhile, set the kitchen pin and own-rider prices in Settings → Delivery.
- Resend keys for alert emails; Supabase SMTP and email templates; leaked-password protection.
- For phase 5: domain, food photos, logo files.
- The full list, with launch-time undo steps (S10), is in `docs/review/deferred-items.md` → "Owner setup still outstanding".

## Next

- **Phase 5 (done, in review): immersive public site and SEO.** Plan: `docs/superpowers/plans/2026-12-15-05-public-site-seo.md`. Owner still owes the domain, photos, the Google review link and the verification tokens (deferred items S12–S15); the pages ship with placeholders until then.
- **Phase 6: hardening and launch.** Sentry, logs, backups and a restore drill, PII anonymisation, CSP, the full e2e suite, and the launch checklist (turn off the showcase setup).
- Each phase starts with the `writing-plans` skill against `docs/superpowers/plans/2026-11-29-00-roadmap.md` and the spec. Branch phase 6 from `phase-5-public-site-seo`, or from `main` once the stack is merged.

## Continuing in a terminal

From this folder, run `claude`:
- It reads `CLAUDE.md` (which pulls in `AGENTS.md`).
- It picks up the saved project memory, which is tied to this folder path.
- It loads the Supabase MCP from `.mcp.json`. Approve it when asked.
- The superpowers plugin skills are installed at user level, so they are available too.
