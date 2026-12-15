# FK Kitchen: where things stand

_Last updated 2026-12-15._

## Done

| Phase | Branch | PR | State |
| --- | --- | --- | --- |
| 1 Foundation (database, business rules, menu and cart) | `phase-1-foundation` | #1 → `main` | open, not merged |
| 2 Checkout and Paystack | `phase-2-checkout` | #2 → #1 | open, not merged |
| 3 Owner dashboard | `phase-3-owner` | #3 → #2 | open, not merged |
| 4 Delivery | `phase-4-delivery` | #4 → #3 | open, not merged; **the current branch, holding all four phases** |

- `main` still holds only the starting scaffold.
- The last full run on `phase-4-delivery` passed lint, typecheck, unit (508), integration (204) and build.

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

- **Phase 5: immersive public site and SEO.** Brand theming, custom hero, menu and cart components, SEO pages, JSON-LD, sitemap, OG images, blog, analytics. It needs the domain, photos and logo.
- **Phase 6: hardening and launch.** Sentry, logs, backups and a restore drill, PII anonymisation, CSP, the full e2e suite, and the launch checklist (turn off the showcase setup).
- Each phase starts with the `writing-plans` skill against `docs/superpowers/plans/2026-11-29-00-roadmap.md` and the spec. Branch it from `phase-4-delivery`, or from `main` once the stack is merged.

## Continuing in a terminal

From this folder, run `claude`:
- It reads `CLAUDE.md` (which pulls in `AGENTS.md`).
- It picks up the saved project memory, which is tied to this folder path.
- It loads the Supabase MCP from `.mcp.json`. Approve it when asked.
- The superpowers plugin skills are installed at user level, so they are available too.
