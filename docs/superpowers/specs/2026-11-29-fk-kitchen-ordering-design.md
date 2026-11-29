# FK Kitchen — Online Ordering Web App: System Design

| | |
|---|---|
| **Date** | 2026-11-29 |
| **Status** | Draft for owner approval |
| **Scope** | v1 (launch) and the architecture it must leave room for |

---

## 0. Summary

FK Kitchen (Moinmoin Alakowe) is a single kitchen on Old Ife Road, Ibadan, that currently takes orders over WhatsApp. This system is a **mobile-first web app** where customers browse the menu, pay with **Paystack** and get **delivery** (provider to be confirmed) or **pickup**. A **live kitchen dashboard** lets the owner (the only operator; there is no staff) run the orders.

The business goal is **reaching new customers and looking professional**. Search visibility, speed on mobile data and trust on first visit matter as much as the ordering mechanics.

**Stack (owner-approved):** Next.js (App Router, TypeScript) on Vercel, with Supabase (Postgres, Auth, Storage, Realtime, pg_cron) and free tiers at launch.

---

## 1. Goals, non-goals, anti-goals

**Goals (v1)**
1. **SEO is a top goal** (owner requirement). FK Kitchen should rank on Google for local moinmoin searches in Ibadan (e.g. "moinmoin Ibadan", "moin moin delivery Ibadan", "food near Old Ife Road"), show up on Google Maps and in local search results, and produce link previews that look good on WhatsApp and Instagram. SEO is treated as a product feature with its own requirements, budget and success metrics (§2b), not a finishing touch.
2. Guest checkout (no account), with delivery or pickup, paid through Paystack.
3. A live kitchen dashboard covering the whole order lifecycle, with an audit trail.
4. A public order-tracking page.
5. Owner-managed menu, prices, hours and settings.
6. Delivery through a provider-agnostic adapter. The real provider plugs in as one module.
7. **No lost or double-processed paid orders, and no money leakage** (see §4, NFR-C).
8. **A very immersive, professional, standard-quality UI** (owner requirement). The public site should feel like a premium food brand: rich food photography, confident typography, purposeful motion, and a polished cart and checkout. The dashboard should be clean, fast and calm under pressure. Quality bar: it should read as a real brand, not a template (see §2a).

**Non-goals (v1)**
- Customer accounts, saved addresses, loyalty, promo codes
- Pre-orders and scheduled orders (closed means closed)
- Automated SMS, WhatsApp or email messages from the system. The owner contacts customers using one-tap WhatsApp/call buttons instead.
- Multiple branches, multiple vendors, a native app
- Bulk or catering orders through checkout. Orders above a cap go to WhatsApp.

**Anti-goals (a failure even if it "works")**
- An order marked paid without server-side verification, or a total the client can influence
- A paid order that doesn't appear on the board, or is processed twice
- **The kitchen paying for a delivery price change**
- A heavy, slow public site, or one that looks like a template
- Provider-specific delivery logic leaking outside the delivery module

---

## 2. Business content (source: owner's mockup, content only)

- **Name:** FK Kitchen — Moinmoin Alakowe
- **Tagline:** "Taste the Real Ibadan Moinmoin"
- **Address:** E9/341 Olaogun, Old Ife Road, Ibadan
- **Hours:** 9am–5pm daily, Africa/Lagos time
- **WhatsApp:** 09059445993
- **Menu:** prices are per wrap of moinmoin with that filling, in Naira. These are seed values and editable later.

  | Item | Price (₦) |
  |---|---|
  | Fish | 500 |
  | Egg | 600 |
  | Beef | 600 |
  | Liver | 700 |
  | Gizzard | 800 |
  | Chicken | 1,000 |
  | **Egg & Fish** (combo, "Best Seller") | 900 |

The visual design of the mockup is **not** reused. The look will be designed in a separate step.

---

## 2a. UI design (agreed with the owner, 2026-11-29)

**Reference mockups** (the source of truth for the look): `docs/design/mockups/`. Open `index-screens.html` in a browser. Every screen and state below is drawn there.

### Direction
- **Benchmarks:** Chowdeck and Glovo. The site should feel like a professional food-ordering app, not a template.
- **White-first.** Plain white backgrounds with near-black text. The logo's forest green is used for actions (buttons, selected states) and for brand moments (the hero, dark screens). Gold is used sparingly: the logo, "Best seller" tags, highlights and the pay button.
- **No generic AI-template tells:** no cream backgrounds, no small all-caps labels above headings, no middle-dot meta strings, and no identical rounded cards with soft shadows everywhere.
- **The signature that belongs to FK alone:** Ibadan's rusty brown roofs as a graphic strip under the hero, and the moinmoin leaf as a UI component (below).

### Tokens (from `docs/design/mockups/fk.css`)
| Token | Value | Use |
|---|---|---|
| ink | `#121614` | text |
| ink-2 | `#5C6661` | secondary text |
| line | `#E6E9E7` | borders and dividers |
| bg-soft | `#F4F6F5` | quiet backgrounds |
| forest | `#1B3029` | primary actions, hero |
| forest-ink | `#13201E` | dark screens, cart bar |
| gold | `#F7C877` | pay button, highlights (never as text on white) |
| gold-deep / gold-tint / gold-text | `#D99A2B` / `#FFF3DC` / `#6B4A0E` | tags |
| leaf-1 / leaf-vein / leaf-tint | `#4E8A5E` / `#D8EBDC` / `#E7F2EA` | the realistic leaf, info states |
| rust | `#8A4B2A` | Ibadan roofs |
| danger, warn | `#B42318` on `#FEF0EE`, `#7A4A00` on `#FFF6E0` | errors and warnings |

- **Radius:** 10 (small controls), 12–14 (inputs and cards), 20–22 (sheets).
- **Every pairing is checked to WCAG 2.1 AA.**

### Typography
- **Cabinet Grotesk** (800) for headings and **General Sans** (400/500/600) for all other text, both from Fontshare.
- They're free for commercial use under the Fontshare licence, and self-hosted through `next/font/local`, so there's no third-party request.
- Headings are big and tight, set in sentence case.

### Logo
- **Vector redraw:** `brand/fk-kitchen-logo.svg`, redrawn from the client's image (no vector original existed).
- The rings are true geometric circles, and the other parts are traced. Every part is a named group, so each can be animated:
  - `#rings`
  - `#laurel-left-g`, `#laurel-right-g`
  - `#whisk-g`, `#spoon-g`
  - `#hat-g`
  - `#letter-f-g`, `#letter-k-g`
  - `#kitchen-0-g` … `#kitchen-6-g`
- The original raster is kept as `brand/fk-kitchen-logo.png`.

### Signature motion (a must-have)
1. **Opening animation** (first page load of a visit; prototype `logo-intro.html`):
   - The logo builds itself: rings draw on, the laurels grow, the whisk and spoon swing in, F and K trace then fill, KITCHEN gathers, and the hat drops.
   - It then flies into the header logo position as the dark screen fades away.
   - About 2.3s in total, and **tapping skips it**.
   - It plays once per visit (sessionStorage). With reduce-motion on, the logo simply fades in.
   - It's an inline SVG with CSS animations, so there's no extra download. The page underneath is fully server-rendered, which protects SEO.
2. **Payment sequence** (prototype `payment-sequence.html`), **centred on screen**:
   - **Confirming:** the rings loop around the FK monogram for as long as payment takes. A reassurance message for slow bank transfers appears after a delay.
   - **Confirmed:** the rings complete, the chef's hat drops on, and the text reads "Payment confirmed".
   - **Receipt:** the receipt card rises in.
   - The leaf-unwrapping reveal was **dropped by the owner** as too risky to get right.
3. Nothing else animates on its own except functional motion: sheets opening, toasts, the current tracking step "breathing", and the new-order glow.

### The leaf component
- **Shape:** a realistic moinmoin leaf with a pointed tip, short stalk, curved central vein, side veins sweeping to the tip, and a shaded half for depth. The veins show only at large sizes.
- **Variants:**
  - `default` (forest)
  - `gold`
  - `current` (gold, gently breathing)
  - `todo` (outline)
  - `real` (natural greens, for illustrations)
- **Used only where it carries meaning:**
  - **Order-tracking timeline:** a leaf per step on a stem. Done steps are filled, the current step is gold and breathing, upcoming steps are outlines, and the stem is dotted ahead.
  - **Small markers** in tags ("Best seller", "New") and in the added-to-cart toast.
  - **Empty and 404 illustrations.**
- It is not used on buttons, dividers or backgrounds.

### Screens (all mocked up with their states)
- **Customer:**
  - Home (hero with a **Delivery / Pickup switch**, address search, menu list with a featured best-seller card, sticky cart bar)
  - Menu item page
  - Cart sheet
  - Checkout step 1 (details plus address and map pin, or pickup details)
  - Checkout step 2 (review and pay, every line visible including Paystack's fee)
  - Price-changed sheet
  - Payment confirming, confirmed and receipt
  - Payment-in-progress banner (returning visitor)
  - Tracking (normal, action needed, delivered with review ask and reorder)
  - Find your order
  - Closed state
  - Empty cart
  - Desktop homepage
  - About, FAQ, 404
- **Owner:**
  - Sign in
  - Live board (tablet: Needs-attention strip, New / Packing / Ready / Out for delivery columns, one big action per card, Live indicator, Taking-orders switch)
  - Full-screen new-order alert (phone)
  - Order detail
  - Cancel and refund (fault-based)
  - Menu (sold-out switches)
  - Edit item (including how it appears on Google)
  - Settings
  - Today (summary and system check)
- **States** (`screens-6-states.html`):
  - buttons: default, loading, disabled
  - fields: empty, focus, error, disabled
  - menu item: default, in cart, sold out, loading skeleton
  - delivery price: loading, found, too far, provider down, pin missing
  - messages: added, sold out at pay, closed at pay, Paystack down, offline
  - tracking outcomes: failed, expired, refunded, delayed
  - board: empty, paused, reconnecting, start shift
  - order card: new, saving, changed on another device, rider booking failed
  - every Needs-attention type
  - refund status.

### Component foundation
shadcn/ui (Radix + Tailwind) for accessible primitives, restyled entirely with the tokens above. Custom components: `Logo`, `LogoIntro`, `PaymentLoop`, `Leaf`, `LeafTimeline`, `Roofs`, `CartBar`, `MenuRow`, `DeliveryPickupSwitch`.

**Performance guardrail:** immersion must not break NFR-P1. Where they conflict, speed on mobile data wins.

---

## 2b. SEO strategy (owner requirement: a top goal)

**Objective:** be the top local result for moinmoin in Ibadan, both in Google Search and Google Maps, and turn that traffic into orders.

### Technical SEO
- **Rendering:** all public pages are static or ISR (revalidated when the menu or settings change), so crawlers get full HTML instantly. No important content is rendered only on the client.
- **Core Web Vitals** are a ranking factor: NFR-P1 targets, measured in the field with real-user monitoring and in CI with Lighthouse CI.
- **Next.js Metadata API:** per-page `title` template (`%s | FK Kitchen — Moinmoin in Ibadan`), description, canonical, `alternates`, `openGraph`, `twitter`, `locale: en_NG`.
- Crawlable, clean URLs (`/menu/egg-and-fish-moinmoin`). Internal links between menu items, the about page, the delivery page and articles.
- Every image has descriptive alt text, explicit dimensions and modern formats. Hero images are preloaded.
- Semantic HTML: one `h1` per page, a logical heading order, landmarks, and `<address>` for the business info.
- `noindex` on `/checkout`, `/track/*` and `/admin/*`. Sitemap submitted to Search Console and Bing.
- **CI checks:** Lighthouse SEO score 100 and performance ≥ 90 (mobile) on key pages, JSON-LD schema validation, and a broken-link check.

### Local SEO (the biggest lever for a single kitchen)
- **Google Business Profile.** Set up and verified by the owner (outside the code), with the website link and order link pointing to the site, category "Nigerian restaurant", hours, photos and menu.
- **Consistent name, address and phone** (NAP): exactly the same text everywhere, on the site footer, structured data, Google Business Profile, Instagram, WhatsApp Business and directories.
- An embedded map and directions link on `/contact` and in the footer, and `geo` coordinates in the structured data.
- Local landmarks and area names in the copy (Old Ife Road, Olaogun and nearby neighbourhoods), written naturally.
- **Reviews:** after a delivered order, the tracking page asks happy customers to leave a Google review (a link to the Google Business Profile review form).

### Keywords and content
- **Spelling variants** people actually search: *moinmoin, moin moin, moi moi, moyin moyin, olele*. These are used naturally in headings, the FAQ and articles, without stuffing.
- **Primary intents:** "moinmoin Ibadan", "moin moin delivery Ibadan", "where to buy moinmoin in Ibadan", "moinmoin near me", "Alakowe moinmoin", "breakfast Ibadan delivery".
- **Each page has a job:**
  - Home: brand plus the main local keyword
  - `/menu` and item pages: product-level searches ("egg and fish moinmoin price")
  - `/about`: the story, for trust
  - `/delivery`: delivery areas and times
  - `/faq`: question searches, with an FAQ rich result.
- **Articles** (`/blog`, MDX in the repo for v1). A starting set of 3–5 genuinely useful pieces, e.g. "How Ibadan moinmoin is made in leaves", "Moinmoin vs akara", "Best moinmoin combos for breakfast". After that, one article a month written with the owner.
- Copy is written for people first: no thin or duplicate pages, and no auto-generated neighbourhood spam.

### Social and sharing
- Branded OG images so every shared WhatsApp or Instagram link shows the food, name and price.
- Shareable menu-item URLs, and a "Share" button on item and order-confirmation pages.

### Measurement (success metrics)
| Metric | Source | Target (6 months after launch) |
|---|---|---|
| Ranking for "moinmoin Ibadan" and the main variants | Search Console | Top 3 |
| Appearing in the Google Maps local results for "moinmoin" around the kitchen | Manual / GBP Insights | Yes |
| Organic clicks / month | Search Console | Steady month-on-month growth (baseline set at launch) |
| Organic visit → paid order conversion | Analytics events | ≥ 3% |
| Core Web Vitals (field) | Search Console CWV report | All "Good" |
| Google reviews | GBP | 30+ at an average of ≥ 4.5 |

### Owner and client responsibilities (outside the code)
- Create and verify the Google Business Profile, then post photos and updates regularly.
- Use the same name, address and phone across all platforms.
- Provide real, high-quality food and kitchen photos (stock photos hurt both trust and SEO).
- Choose a domain (short and brand-matching, e.g. `fkkitchen.ng` or `.com.ng`). The domain choice matters for trust and click-through.

---

## 3. Assumptions and constraints

**Assumptions** (to be checked with the owner; each is marked where it drives the design)
- **A1. (Pending client confirmation.)** Moinmoin is cooked in batches ahead of time, so "preparing" an order is mostly packing (about 5–15 minutes).
  - The design does not depend on the answer. The rider is always booked at payment to lock the price, with `pickup_at = paid_at + prep_buffer_min`. The buffer is a setting (default 15 minutes).
  - If food turns out to be cooked to order, the owner raises the buffer (e.g. 45 minutes). This needs a provider that supports scheduled pickup, so `capabilities.scheduledPickup` becomes a **selection criterion for the delivery company**.
  - If the chosen provider can't schedule, booking is delayed until `prep_buffer_min − provider ETA` and the quote is re-confirmed under §11.4, so the customer, not the kitchen, bears any change.
- **A2.** The chosen delivery provider has an API with at least quote, create, cancel and status (by webhook or polling). Most Nigerian last-mile APIs do.
- **A3.** Order volume is modest: tens to low hundreds per day (§5).
- **A4. (Confirmed.)** **There is no staff. The owner is the only person who runs the system**, and also cooks, packs and hands over orders. The dashboard must work one-handed on a phone in a busy kitchen, as well as on a tablet if they have one.
- **A5.** Most customers use Android phones with Chrome on 3G/4G. Some use Opera Mini.

**Constraints**
- **Free tiers only** at launch (Vercel Hobby and Supabase Free). This rules out Vercel Cron (once a day on Hobby), queues and paid SMS.
  - Note: Vercel's Hobby terms don't allow commercial use. Plan to upgrade to Pro once orders justify it. Nothing in the code depends on Vercel beyond deployment.
- Supabase Free has no point-in-time recovery, and a project pauses after 7 days with no activity. We add our own backups (§16).
- The delivery provider is unknown until near the end of the build, so the delivery code has to work against a contract (§9.3), not a specific API.
- Paystack requires an email for each transaction, and amounts are in kobo.
- Data protection: the **Nigeria Data Protection Act 2023** applies to customer names, phone numbers and addresses.

---

## 4. Requirements

### 4.1 Functional requirements

**Catalogue and storefront**
- **FR-1.** Show the menu with name, photo, price and availability. Sold-out items are visible but can't be added to the cart.
- **FR-2.** Show business info: address with map, hours, open/closed status, WhatsApp, "Secure payment by Paystack".
- **FR-3.** One featured item with a badge (Egg & Fish, "Best Seller").
- **FR-4.** The menu and business info are readable without JavaScript, so search engines and Opera Mini can see them.

**Cart and checkout**
- **FR-5.** The cart is kept on the device (it survives a page reload). Each item has a quantity of 1–20, with a per-order cap of 50 wraps. Above the cap, the customer is pointed to WhatsApp. *(The caps are configurable.)*
- **FR-6.** Checkout collects name, Nigerian phone number (validated and stored in +234 format), optional email, delivery or pickup, and, for delivery, an address (typed text), a **map pin** (the pin is the authoritative location for distance and quotes), an optional "Use my current location" button, and rider notes.
- **FR-7.** For delivery, the system gets a **quote** from the provider and shows the fee and ETA. Addresses outside the service area (default radius 10km) can't choose delivery, and the customer is offered pickup.
- **FR-8.** The price breakdown shows subtotal, delivery fee, payment processing fee and total.
- **FR-9.** When the customer presses Pay, the server re-validates everything:
  - opening state
  - item availability and prices
  - whether the quote is still valid
  - the totals.

  If anything changed, the customer sees the new breakdown and must confirm again. Nothing is ever silently changed.
- **FR-10.** Double-submitting Pay never creates two orders (idempotency key).

**Payments (Paystack)**
- **FR-11.** Payment is through Paystack's hosted checkout (redirect), using card, bank transfer, USSD or whatever channels Paystack allows.
- **FR-12.** **The customer pays the Paystack fee.** The charge is grossed up so the kitchen receives subtotal plus delivery in full.
  - Formula, using Paystack's local rates: `charge = ceil((base + flat) / (1 − 0.015))`, where `flat` is ₦100 only when the charge is ₦2,500 or more, and the fee is capped at ₦2,000.
  - Rates live in config, not code.
  - Paystack's dashboard option to add charges to the customer **must stay off**, otherwise Paystack adds the fee twice and amounts won't match. This goes on the launch checklist.
  - International cards cost more (about 3.9% + ₦100). The extra is small and rare for Ibadan customers, so the kitchen absorbs it rather than restricting payment methods. It's recorded per payment from the verified fee. *(Claude's call.)*
- **FR-13.** An order becomes *paid* only after server-side verification, by a signed webhook or a server-side verify call, with amount and currency matching exactly.
- **FR-14.** Pending payments are reconciled automatically (§12). An unpaid order expires after 30 minutes, **unless Paystack reports the payment as still in progress** (e.g. a bank transfer awaiting confirmation). In that case the order is held in `pending_payment` for a grace period of up to 90 minutes in total, and reconciliation keeps checking.
- **FR-14a. Payment in progress survives leaving the browser.** Customers paying by bank transfer, USSD or a bank app often leave the browser, and Android may kill the tab.
  - Before redirecting to Paystack, the order ref and tracking token are saved on the device (localStorage plus a first-party cookie).
  - Whenever the customer returns to the site, a **"Payment in progress for order FK-XXXX"** banner appears with **Check payment** (a server-side verify) and **Resume payment** (re-opens the same Paystack session if still valid).
  - Starting a brand-new checkout while one is in progress shows a warning first, to prevent paying twice.
  - The tracking page has a **"Waiting for your transfer"** state with an **"I've sent the money"** button. It triggers an immediate verify, then polls every 10 seconds.
- **FR-15.** The owner can issue a full or partial refund from the dashboard through the Paystack Refund API. Its status is tracked until Paystack confirms it.
  - **Refund policy (owner's decision): fault-based.** Paystack keeps its processing fee on refunds.
  - **Customer-caused** (customer cancels, declines a delivery price change, or is unreachable at drop-off): the refund is the total **minus** the processing fee.
  - **Kitchen-caused** (ran out, kitchen cancels, kitchen error): the **full** total is refunded, and the kitchen bears the processing fee and any rider cancellation fee.
  - Each refund records a `fault` (`customer` | `kitchen` | `provider`). Provider-caused failures (e.g. no rider found) are treated as kitchen-caused for the customer, and the cost is noted for follow-up with the provider. The dashboard pre-fills the amount from the fault, and the owner can adjust it.
- **FR-16.** When a delivery price changes, the customer can pay the difference through a top-up payment link (§11).

**Delivery**
- **FR-17.** All delivery operations go through the `DeliveryProvider` contract (§9.3). The active provider is chosen by configuration.
- **FR-18.** The rider is **booked automatically when payment is confirmed**, using the quote the customer paid. The pickup time is set to now plus the preparation buffer (default 15 minutes) when the provider supports scheduled pickup.
- **FR-19.** Delivery status updates (by webhook, with polling as a fallback) update the order and the tracking page.
- **FR-20.** Delivery exceptions (no rider, rider cancelled, failed drop-off, price changed, provider down) surface on the dashboard with clear actions (§13).
- **FR-21.** If the provider is unavailable, the owner can switch delivery off, leaving pickup only, with one toggle. A **manual dispatch** mode (the kitchen's own rider at a fixed zone price) is available as a fallback adapter.

**Kitchen dashboard**
- **FR-22.** **A single owner account** (email and password, with optional TOTP 2FA). The session persists on the owner's devices (phone and/or tablet), and logging in on several devices at once is supported. Password reset is by email through Resend SMTP. There is no sign-up page, and the owner account is created by a seed or CLI script.
- **FR-23.** The live board shows columns for Paid, Preparing, Ready and Out for delivery, a Done-today list, and a **Needs attention** strip at the top.
- **FR-24.** A new paid order plays a sound and shows a visual highlight. A "Start shift" step unlocks audio and keeps the screen awake.
- **FR-25.** Order card: ref, age, items, customer name, tap-to-call and tap-to-WhatsApp (with pre-filled messages), address with a map link, notes, delivery status, rider name and phone, and the order's full event history.
- **FR-26.** Actions are allowed only where the order state permits (§8). A stale action (e.g. the same order updated from the owner's phone and tablet at once) is rejected with "This order was updated, refresh."
- **FR-27.** A connection indicator shows when the live link drops, and the board catches up automatically on reconnect.
- **FR-28.** Daily summary for the owner: orders, revenue, delivery fees collected and refunds.

**Admin (owner only)**
- **FR-29.** Edit the menu: add or edit items, price, photo, description, sold out, featured, sort order.
- **FR-30.** Edit settings: hours, accepting-orders switch, pickup and delivery toggles, delivery radius, preparation buffer, quantity caps, the kitchen's map location (lat/lng), and manual-delivery distance bands (e.g. 0–3km ₦X, 3–6km ₦Y, 6–10km ₦Z), which are used only in manual mode.
- **FR-31.** *(Removed: no staff accounts.)*

**Access**
- **FR-32.** There is one role: **owner**, with full access (orders, refunds, attention items, menu, settings).
- **FR-33.** The schema keeps a role column (`admins.role`) so staff could be added later without a migration of the access model, but v1 has no staff UI, no invites and no permission tiers.
- **FR-33a.** **Designed for a busy owner who is also cooking:**
  - **one-tap** primary actions on each card (Start → Ready → Handed over)
  - large tap targets
  - a loud, repeating new-order alert until the order is acknowledged
  - an optional vibration on phones
  - Needs-attention items also emailed, so nothing is missed while away from the screen.

**Tracking**
- **FR-34.** `/track/<token>` shows the status timeline, items, a receipt breakdown, rider details and the provider's tracking link when available, plus a "contact kitchen" button. If action is needed, it shows the top-up payment button.
- **FR-35.** A lost link can be recovered by entering phone number plus order ref.

**Store hours**
- **FR-36.** Opening state is computed on the server in Africa/Lagos time, combined with the manual switch. When closed, the menu stays visible and checkout is disabled, with the next opening time shown.
- **FR-37.** An order created while open whose payment completes just after closing is still honoured.

**SEO and marketing** (full detail in §2b)
- **FR-38.** Every public page is server-rendered (SSG/ISR) with unique titles, meta descriptions, canonical URLs and Open Graph/Twitter images.
- **FR-39.** Structured data (JSON-LD): `Restaurant`/`LocalBusiness` (name, address, geo, hours, phone, price range, `servesCuisine`, `hasMenu`), `Menu`/`MenuItem`/`Offer`, `BreadcrumbList`, `FAQPage`. All of it validates in Google's Rich Results Test.
- **FR-40.** Indexable pages: home, `/menu`, `/menu/[slug]` (one page per item), `/about`, `/delivery` (delivery areas and how it works), `/faq`, `/contact`, and `/blog/[slug]` for content articles.
- **FR-41.** `sitemap.xml` (generated, including menu items and articles), `robots.txt`, `noindex` on checkout, tracking and admin, a custom 404, and 301 redirects for any changed slugs.
- **FR-42.** Dynamic Open Graph images per page and per menu item (`next/og`), branded.
- **FR-43.** The owner can edit each menu item's SEO title, description and image alt text in the admin. If left empty, they're generated from the item data.
- **FR-44.** Analytics and search measurement: Google Search Console and Bing Webmaster verification, privacy-friendly analytics (GA4 with consent, or Vercel Web Analytics free tier), and conversion events (add to cart, start checkout, paid).

### 4.2 Non-functional requirements

| ID | Category | Requirement | Target / how it is met |
|---|---|---|---|
| NFR-P1 | Performance | Public page load on mid-range Android over 4G | LCP < 2.5s, CLS < 0.1, INP < 200ms. Public pages are server-rendered with a client JS budget of < 130KB gzipped on first load (raised from 100KB to allow for shadcn and Radix interactive islands; animation libraries are excluded because they're lazy-loaded), enforced in CI, and images go through `next/image` (AVIF/WebP, sized). |
| NFR-P2 | Performance | Checkout responsiveness | Quote < 3s p95 (provider-bound, with spinner and timeout at 8s). Pay → redirect < 2s p95. |
| NFR-P3 | Performance | Dashboard latency | A new paid order appears on the board < 5s after Paystack confirms. |
| NFR-A1 | Availability | Ordering available during business hours | 99.5% target, bounded by Vercel, Supabase and Paystack. Degradation is graceful: if Paystack is down, show a WhatsApp fallback. If delivery is down, pickup only. |
| NFR-C1 | Correctness | Zero lost paid orders | Webhook + verify-on-return + reconciliation job (three independent paths to `paid`). |
| NFR-C2 | Correctness | Zero double processing | Unique constraints on payment reference and webhook event key, idempotent handlers, compare-and-set state transitions. |
| NFR-C3 | Correctness | Money exactness | Integer kobo everywhere. Totals are computed only on the server. Prices are copied onto each order. Exact amount check on payment. |
| NFR-C4 | Correctness | No kitchen loss on delivery pricing | The customer always pays the provider's price (§11). |
| NFR-S1 | Security | Webhook authenticity | Paystack HMAC-SHA512 signature (plus optional IP allowlist). Delivery webhooks verified by each adapter. |
| NFR-S2 | Security | Least privilege | RLS on every table, with anonymous access denied by default. The service-role key is used only on the server. Admin checks happen on the server, not only in the UI. |
| NFR-S3 | Security | Abuse resistance | Rate limits on quote, checkout and track lookup (per IP and per phone). Tracking tokens are ≥128-bit random. Zod validation on every input. |
| NFR-S4 | Security | Secrets | Kept in Vercel/Supabase env vars and never in the repo. Test and live keys are separate per environment, and a startup check refuses live keys outside production. |
| NFR-S5 | Security | Web hardening | CSP, HSTS, secure cookies, CSRF protection (server actions), no PII in URLs or logs. |
| NFR-PR1 | Privacy | NDPA 2023 | A privacy notice at checkout. Data collected is only what fulfilment needs. Customer PII on orders older than 24 months is anonymised by a scheduled job *(Claude's call)*. Deletion is available on request. |
| NFR-R1 | Reliability | External calls | Timeouts, retries with exponential backoff and jitter for idempotent calls, and failed jobs flagged as needing attention after the retry limit. |
| NFR-R2 | Reliability | Dashboard resilience | Realtime auto-reconnect, refetch on reconnect or when the tab regains focus, and 30s polling as a fallback. |
| NFR-O1 | Observability | Errors and alerts | Sentry (free tier) for errors. Structured JSON logs with order ID and request ID. The owner is alerted on webhook failures, job dead letters, and reconciliation mismatches, by an in-dashboard banner plus email. Email goes through **Resend** (free tier, 3k/month), which is also configured as Supabase Auth's SMTP for password reset. Supabase's built-in email can't send these. |
| NFR-D1 | Data | Backups | Nightly `pg_dump` via GitHub Actions to private encrypted storage, kept for 30 days. RPO ≤ 24h, RTO ≤ 4h. A restore drill is done before launch. |
| NFR-M1 | Maintainability | Code quality | TypeScript strict, lint, format, and unit, integration and e2e tests in CI. The delivery provider is swappable without touching other modules. |
| NFR-AC1 | Accessibility | Inclusive UI | WCAG 2.1 AA: contrast, focus states, labels, tap targets ≥ 44px, works with font scaling. |
| NFR-L1 | Localisation | Nigerian context | ₦ formatting, +234 phone normalisation, Africa/Lagos time, English copy. |
| NFR-COST | Cost | Infrastructure | ₦0 per month at launch (free tiers). Per-order costs are Paystack fees (paid by the customer) and delivery (paid by the customer). Maps use OpenStreetMap through Leaflet, with a free tile provider (e.g. MapTiler or Stadia free tier) and no card required. **Google Places is not used** (owner's decision: no billing card). |
| NFR-SC1 | Scalability | Headroom | Handles 10× the estimated peak (§5) with no architecture change. |

---

## 5. Capacity estimates

| Metric | Estimate | Design headroom |
|---|---|---|
| Orders/day | 50–200 | 2,000 |
| Peak orders/min | ~3 (lunch) | 30 |
| Public page views/day | ~2–5k | 50k (served from CDN cache / ISR) |
| DB rows/year (orders + items + events) | ~300k | Far below free-tier 500MB |
| Photos | ~10–30 images | Free-tier storage 1GB |
| Concurrent dashboard clients | 1–3 | Realtime free tier: 200 |

At this scale the database and compute are not bottlenecks. The real risks are **third-party reliability and correctness at the edges**, and that's where the design spends its effort.

---

## 6. High-level architecture

```
                     ┌───────────────────────────── Vercel (Next.js) ───────────────────────────────┐
 Customer (mobile) ─►│  Public UI (SSR/ISR)     Checkout UI      Tracking UI       Admin UI (auth)  │◄─ Kitchen tablet
                     │        │                    │                 │                  │           │
                     │        ▼                    ▼                 ▼                  ▼           │
                     │  ┌──────────────────── Application layer (server only) ──────────────────┐   │
                     │  │ catalog   checkout   orders(state machine)   payments   delivery       │   │
                     │  │ store-hours   refunds   jobs(outbox runner)   notifications(links)     │   │
                     │  └────────┬─────────────────────────┬───────────────────┬────────────────┘   │
                     │           │                         │                   │                    │
                     │  Inbound: /api/webhooks/paystack   /api/webhooks/delivery/[p]   /api/jobs/run │
                     └───────────┼─────────────────────────┼───────────────────┼────────────────────┘
                                 ▼                         ▼                   ▲ (pg_net HTTP, secret)
                     ┌────────────────────── Supabase ─────────────────────────┴───┐
                     │ Postgres (RLS)   Auth (owner)   Storage (photos)            │
                     │ Realtime (orders → admin board)   pg_cron (every minute)    │
                     └─────────────────────────────────────────────────────────────┘
        Outbound from app layer:  Paystack API · Delivery provider API · OSM tiles/geocoder · Resend · Sentry
```

**Layering rules**
- UI → application services → repositories/adapters. UI code never calls Supabase directly for writes or external APIs.
- External systems are wrapped in **adapters**: `PaystackClient`, `DeliveryProvider`, `Geocoder`. Each has a fake for tests and local development.
- All order state changes go through `orders.transition()`. It is the only writer of `orders.status`, and it writes an `order_events` row in the same transaction.
- **Trust boundaries:** the browser is untrusted. Webhooks are untrusted until verified. Provider responses are validated with Zod before use.

---

## 7. Data model (Postgres)

All money is `bigint` kobo, all times are `timestamptz` (displayed in Africa/Lagos), and all IDs are `uuid`.

| Table | Key columns | Constraints / indexes |
|---|---|---|
| `menu_items` | name, slug, description, price_kobo, image_path, image_alt, seo_title, seo_description, is_available, is_featured, badge, sort_order | `slug` unique; `price_kobo > 0` |
| `store_settings` (1 row) | accepting_orders, open_time, close_time, timezone, pickup_enabled, delivery_enabled, delivery_mode (`provider`\|`manual`), delivery_radius_km, prep_buffer_min, max_qty_per_item, max_items_per_order, kitchen_address, kitchen_lat/lng, kitchen_phone | single-row check |
| `delivery_quotes` | provider, provider_quote_id, dropoff (address, lat, lng), fee_kobo, eta_min, expires_at, raw | indexed by expires_at; a quote is used by at most one order |
| `orders` | public_ref, tracking_token_hash, idempotency_key, customer_name, customer_phone, customer_email, fulfillment, delivery_address/lat/lng/notes, quote_id → delivery_quotes, subtotal_kobo, delivery_fee_kobo, processing_fee_kobo, total_kobo, status, attention (enum, nullable), attention_note, version (int), created_at, paid_at, expires_at | `public_ref` unique; `idempotency_key` unique; check `total = subtotal + delivery + processing`; index (status, paid_at) |
| `order_items` | order_id, menu_item_id, name_snapshot, unit_price_kobo, quantity, line_total_kobo | `quantity > 0` |
| `order_events` | order_id, from_status, to_status, actor, reason, data (jsonb), created_at | append-only (no UPDATE/DELETE via RLS) |
| `payments` | order_id, kind (`order`\|`top_up`), reference, amount_kobo, status (`initialized`\|`pending`\|`success`\|`failed`\|`abandoned`), channel, paid_at, verified_via (`webhook`\|`verify`\|`reconcile`), raw | `reference` unique |
| `refunds` | payment_id, amount_kobo, fault, reason, status (`pending`\|`processed`\|`failed`), provider_ref, requested_by | sum of refunds ≤ payment amount (checked in service + trigger) |
| `deliveries` | order_id, provider, provider_ref, status (normalized), status_rank, quoted_fee_kobo, booked_fee_kobo, pickup_at, tracking_url, rider_name, rider_phone, eta, last_polled_at, raw | one active delivery per order (partial unique index) |
| `webhook_events` | source (`paystack`\|`delivery:<p>`), event_key, signature_ok, payload, received_at, processed_at, error | unique (source, event_key) |
| `jobs` (outbox) | type, payload, status (`queued`\|`running`\|`done`\|`dead`), attempts, max_attempts, run_at, locked_until, last_error, dedupe_key | unique `dedupe_key`; index (status, run_at) |
| `admins` | user_id, name, role (`owner` only in v1), active | at most one owner (v1) |
| `rate_limits` | key, window_start, count | used by quote, checkout and lookup |

`orders.attention` values: `late_payment`, `amount_mismatch`, `possible_duplicate`, `delivery_booking_failed`, `delivery_price_changed`, `delivery_failed`, `rider_cancelled`, `dispute`, `refund_failed`.

**RLS summary**
- `anon` has no table access. Public reads go through server code: the menu by ISR, tracking by a server endpoint with token lookup.
- the `authenticated` owner (checked against `admins`) can read orders and their items and events, and get Realtime on `orders`.
- All writes go through server code using the service role, after role checks.

---

## 8. State machines

### 8.1 Order (customer-facing lifecycle)

```
                ┌────────── expire (30m, unpaid) ──────────► expired ──(late payment)──► paid [attention=late_payment]
                │
 pending_payment ──(payment verified)──► paid ──► preparing ──► ready ──┬─(delivery: rider picked up)─► out_for_delivery ──► delivered
                                          │          │            │     └─(pickup: handed over)──────► picked_up
                                          └──────────┴────────────┴──► cancelled  (owner; triggers refund flow)
                                                                        ▲
                                     out_for_delivery ──(delivery failed, owner decision)──┘
```

- **Allowed transitions** are a static table in code and are unit-tested exhaustively.
- **Compare-and-set:** `UPDATE orders SET status=$to, version=version+1 WHERE id=$id AND status=$from AND version=$v`. Zero rows updated means a conflict, and the UI shows "refresh".
- `attention` is orthogonal to `status`. It is a flag that puts the order in the Needs-attention strip until the owner resolves it.

### 8.2 Payment
`initialized → pending (customer started a transfer, USSD or bank-app payment; Paystack reports it ongoing) → success | failed | abandoned`. `success` is terminal. A late `success` after `abandoned` is accepted, because Paystack is the source of truth. While a payment is `pending`, the order is not expired (FR-14 grace).

### 8.3 Delivery (normalized across providers)

```
 requested ──► booked ──► rider_assigned ──► picked_up ──► delivered
     │            │              │                │
     └────────────┴──────────────┴────────────────┴──► failed | cancelled
```

Each status has a **rank**. Updates with a lower rank than the current one are ignored, which handles webhooks that arrive out of order. Each provider adapter maps its native statuses onto these.

---

## 9. API contracts

### 9.1 Public (customer)

| Method / route | Input | Success | Errors |
|---|---|---|---|
| `GET /` (SSR/ISR, revalidated on menu change) | — | Menu, store info, open state | — |
| `POST /api/checkout/quote` | `{ items[], address, lat, lng }` | `{ quoteId, feeKobo, etaMin, expiresAt }` | `OUT_OF_AREA`, `DELIVERY_UNAVAILABLE`, `RATE_LIMITED`, `INVALID_ADDRESS` |
| `POST /api/checkout` | `{ idempotencyKey, items[{id,qty}], customer{name,phone,email?}, fulfillment, quoteId?, address?, expectedTotalKobo }` | `{ orderRef, authorizationUrl }` | `STORE_CLOSED`, `ITEM_UNAVAILABLE{ids}`, `PRICE_CHANGED{newBreakdown}`, `QUOTE_EXPIRED{newQuote}`, `LIMIT_EXCEEDED`, `PAYMENT_PROVIDER_DOWN` |
| `GET /api/track/[token]` | — | `{ ref, status, timeline[], items[], breakdown, delivery{status, rider?, trackingUrl?}, actionRequired? }` | 404 |
| `POST /api/track/lookup` | `{ phone, ref }` | `{ trackingUrl }` | 404 (generic), `RATE_LIMITED` |
| `POST /api/orders/[token]/top-up` | — | `{ authorizationUrl }` | `NO_ACTION_REQUIRED` |
| `POST /api/orders/[token]/delivery-choice` | `{ choice: 'pickup' \| 'refund' }` | updated order | `INVALID_STATE` |

`expectedTotalKobo` is what the customer saw. If the server's total differs, the server returns `PRICE_CHANGED` instead of charging.

### 9.2 Inbound integrations

| Route | Auth | Behaviour |
|---|---|---|
| `POST /api/webhooks/paystack` | HMAC-SHA512 of the raw body with the secret key | Store in `webhook_events` (deduplicated), enqueue `process_paystack_event`, return 200 fast. Handles `charge.success`, `refund.processed`, `refund.failed`, `charge.dispute.create`. |
| `POST /api/webhooks/delivery/[provider]` | Adapter-specific verification | Store, deduplicate, enqueue `process_delivery_event`, return 200 |
| `POST /api/jobs/run` | Shared secret header (called by pg_cron via pg_net) | Claims due jobs (`FOR UPDATE SKIP LOCKED`), runs them with a time budget, returns counts |

### 9.3 Delivery provider contract

```ts
interface DeliveryProvider {
  id: string;
  capabilities: { scheduledPickup: boolean; webhooks: boolean; quoteLock: boolean };
  getQuote(i: { pickup: Point; dropoff: Point & { address: string }; items: Parcel[] }): Promise<Quote>;
  //   Quote = { providerQuoteId?, feeKobo, etaMin, expiresAt }
  book(i: { quote: Quote; orderRef: string; pickupAt?: Date; sender: Contact; recipient: Contact; notes?: string }):
    Promise<{ providerRef: string; bookedFeeKobo: number; trackingUrl?: string }>;
  cancel(providerRef: string): Promise<{ cancellationFeeKobo: number }>;
  getStatus(providerRef: string): Promise<DeliveryUpdate>;
  parseWebhook(req: Request): Promise<{ eventKey: string; updates: DeliveryUpdate[] }>; // throws if unverified
}
// DeliveryUpdate = { providerRef, status: Normalized, rider?: {name, phone}, eta?, at: Date, raw }
// Errors thrown are typed: RetryableError | PriceChangedError{newFeeKobo} | OutOfAreaError | NoCapacityError | FatalError
```

**Adapters:**
- `mock`: development and tests. Its behaviour is scriptable, including every failure mode.
- `manual`: the kitchen's own rider. It uses the owner-configured distance bands from FR-30, and the owner taps Picked up / Delivered by hand. It is a **fallback** only, because the real provider is expected before launch.
- `<real provider>`: added once the provider is chosen.

### 9.4 Admin (server actions, role-checked)
- `transitionOrder(orderId, from, to, version, reason?)`
- `resolveAttention(orderId, action)`
- `retryDelivery(orderId)`
- `cancelOrder(orderId, reason, refund: full|partial|none)`
- `refund(paymentId, amountKobo, reason)`
- `upsertMenuItem(...)`, `setSoldOut(id, bool)`
- `updateSettings(...)`, `setAcceptingOrders(bool)`

---

## 10. Key flows

### 10.1 Checkout → payment → booking

```
Customer            App server                          Paystack        Delivery provider
   │ address ──────► quote(items, dropoff) ─────────────────────────────► getQuote
   │ ◄──── fee, ETA, expiresAt (stored in delivery_quotes) ◄───────────────┘
   │ Pay ──────────► validate: open? items? prices? quote unexpired? total == expected?
   │                 ├─ mismatch → 409 PRICE_CHANGED / QUOTE_EXPIRED (customer re-confirms)
   │                 └─ ok → create order(pending_payment, expires_at=now+30m)
   │                        initialize(amount=total, ref, callback=/track/token) ─►│
   │ ◄──────────── redirect to authorization_url ◄─────────────────────────────────┘
   │ pays on Paystack ──────────────────────────────────────────────►│
   │                 ◄────── webhook charge.success (signed) ─────────┘
   │                 verify signature → dedupe → enqueue → mark paid (amount check)
   │                 enqueue book_delivery(dedupe_key=order_id) ────────────────► book(quote, pickupAt=now+buffer)
   │                 Realtime → kitchen board rings
   │ ◄──── redirected to /track/token (server also calls verify if still pending)
```

### 10.2 Ways an order reaches `paid` (all idempotent, first one wins)
1. Webhook `charge.success`
2. Return to the tracking page, which calls `transaction/verify` on the server
3. The reconciliation job verifies every `pending_payment` order older than 2 minutes, then again at 5, 10 and 30 minutes, and once more at expiry.

---

## 11. Delivery pricing: why prices change, and why the kitchen never pays for it

**Why the price can change.** Provider prices that depend on distance are calculated per request, from distance, time of day, demand and rider supply. Weather and surge can also play a part. A quote is honoured only until its expiry, usually minutes. If booking happens after that, the provider may charge a different amount.

**Principle:** the customer is always shown, and pays, **the delivery company's own live price**, fetched before any amount is displayed. The kitchen never invents or estimates the fee.

**Delivery company selection criteria** (to be used when the client picks a company):
- **Price guarantee.** The company must either use **fixed pricing** (distance bands or named zones) or honour a quote for **at least 30 minutes** (matching our 30-minute payment window, FR-14). This ensures the quoted price is still valid when we book, so step 4 below becomes a safety net that should essentially never fire.
- **Scheduled pickup.** Required if the food turns out to be cooked to order (A1).
- An API covering quote, book, cancel and status (webhooks preferred).
- **Prepaid wallet.** If the company requires one, it needs a low-balance alert (E29).

**Payment window tied to quote validity:** `orders.expires_at = min(now + 30 min, quote.expires_at)`. If a provider's quotes last less than 30 minutes, customers get less time to pay. That makes the 30-minute guarantee a strong selection criterion.

**How the design removes the gap:**
1. **Quote at checkout**, stored with its expiry.
2. **Re-check at Pay.** If the quote has expired, re-quote. If the fee differs, return `QUOTE_EXPIRED` and the customer confirms the new fee before paying (FR-9).
3. **Book immediately on payment** (not when the food is ready), using the same quote ID. Pickup is scheduled at now plus the prep buffer if the provider supports it (A1).
4. **If the provider still returns a higher price at booking** (rare, e.g. the customer spent a long time on the Paystack page), the system:
   - places the booking on hold and sets `attention = delivery_price_changed`
   - shows on the tracking page: "Delivery price changed from ₦X to ₦Y. **Pay ₦(Y−X)**, **switch to pickup** (delivery fee refunded), or **cancel** (refund of the total minus the Paystack processing fee, per the fault-based policy in FR-15)."
   - gives the owner a one-tap WhatsApp message with the tracking link.

   The kitchen keeps preparing, since the food is unaffected. After 20 minutes without a response, the owner calls the customer. **The kitchen never pays the difference.**
5. **If the provider prices lower at booking**, the customer is charged the agreed quote. The difference is logged in `deliveries` for reporting *(owner may choose to refund differences instead; see §21)*.
6. **Cancellations caused by the kitchen** (e.g. it ran out after the rider was booked): the order is cancelled, the customer gets a full refund, and any provider cancellation fee is recorded against the order. *(This is the kitchen's own failure, not a price change. Owner to confirm; see §21.)*

---

## 12. Background jobs and reliability

**Mechanism (free-tier friendly):** a Postgres `jobs` table acts as an outbox.
- When an action needs a side effect (book a rider, process a webhook), it inserts a job **in the same transaction** as the state change.
- The request then triggers the runner immediately (Next.js `after()`).
- `pg_cron` calls `/api/jobs/run` every minute through `pg_net` as a safety net.
- The runner claims jobs with `FOR UPDATE SKIP LOCKED`, so jobs never run twice concurrently.

| Job | Trigger | Retry policy | On final failure |
|---|---|---|---|
| `process_paystack_event` | webhook | 5× exponential (1m → 30m) | `dead`, plus alert |
| `book_delivery` | order paid | 5× (30s, 1m, 2m, 5m, 10m). `PriceChangedError` → no retry, goes to §11.4 | `attention=delivery_booking_failed`, plus alert |
| `process_delivery_event` | delivery webhook | 5× | `dead`, plus alert |
| `poll_delivery_status` | every 2 min per active delivery (fallback, or primary if no webhooks) | continuous while active | flag if stale > 15 min |
| `reconcile_payments` | cron every minute | n/a | `amount_mismatch` → attention |
| `expire_orders` | cron every minute | n/a | — |
| `process_refund` | owner action | 3× | `attention=refund_failed` |
| `anonymise_old_orders` | daily | n/a | alert |

**Idempotency rules**
- Every job has a `dedupe_key`, for example `book_delivery:<order_id>`.
- Every external call that creates something passes our reference (the order ref as the provider's external ID, the payment reference to Paystack), so retries can't duplicate.
- Before retrying a timed-out `book`, the adapter first looks up whether a booking already exists for that external ID.

**Timeouts:**
- Paystack: 10s
- delivery provider: 8s for quotes, 15s for bookings
- geocoder: 5s.

---

## 13. Edge-case catalogue

### Catalogue and checkout
| # | Scenario | Handling |
|---|---|---|
| E1 | Item sold out between add-to-cart and Pay | `ITEM_UNAVAILABLE`. The cart highlights the item and the customer removes it. |
| E2 | Owner changes a price while the customer is checking out | `PRICE_CHANGED` with the new breakdown, and the customer confirms. The order stores the price at that moment. |
| E3 | Kitchen closes (time or switch) while the customer is on checkout | `STORE_CLOSED` at Pay. If they're already on Paystack, the payment is honoured (FR-37). |
| E4 | Customer double-taps Pay or refreshes | The same `idempotencyKey` returns the same order and payment URL. |
| E5 | Quantity above the cap / bulk order | `LIMIT_EXCEEDED`, with a WhatsApp link for catering. |
| E6 | Invalid or foreign phone number | Rejected. Only Nigerian numbers in +234 format are accepted. |
| E7 | Address outside the radius or not found | `OUT_OF_AREA` / `INVALID_ADDRESS`. Pickup is offered, and the customer can move the map pin. |
| E8 | Wrong or imprecise pin (no autocomplete) | The map opens centred on the typed address (a one-off geocode through Nominatim or Photon, no per-keystroke lookups, to respect usage policy) or on the device location. The customer must confirm the pin. A pin outside Ibadan or the radius is rejected. The rider notes field asks for a landmark. The owner sees both the typed address and the pin. |
| E9 | Delivery provider down at quote time | `DELIVERY_UNAVAILABLE`. Pickup is offered. Repeated failures raise an owner alert suggesting manual mode. |
| E10 | Tampered client totals or prices | Ignored. The server recomputes, and `expectedTotalKobo` is only used to detect changes. |

### Payments
| # | Scenario | Handling |
|---|---|---|
| E11 | Customer abandons on Paystack | The order expires after 30 minutes and is never shown on the board. |
| E12 | Webhook arrives before the redirect, or the redirect before the webhook | Both paths are idempotent and the first one wins. |
| E13 | Duplicate webhooks | The unique `(source, event_key)` constraint ignores the repeat. |
| E14 | Webhook never arrives | Verify-on-return plus the reconciliation job. |
| E15 | Amount or currency mismatch | Not marked paid. `attention=amount_mismatch`, plus an alert. The owner refunds. |
| E16 | Payment after expiry | `expired → paid` with `attention=late_payment`. The owner chooses **cook** (normal flow plus booking) or **refund**. |
| E17 | Bank transfer that confirms slowly | The order stays pending, and reconciliation continues until expiry plus a grace period. A late success follows E16. |
| E18 | Paystack outage at initialise | `PAYMENT_PROVIDER_DOWN`. A friendly message with a WhatsApp fallback. |
| E19 | Dispute or chargeback | Webhook → `attention=dispute`, and the owner handles it in Paystack. |
| E20 | Refund fails | `refund_failed` attention, with a retry button. |
| E21 | Test or live key mix-up | A startup assertion: the key prefix must match the environment. |

### Payments: leaving the app for a bank app, transfer or USSD
| # | Scenario | Handling |
|---|---|---|
| E44 | Customer switches to their bank app (or dials USSD) to pay, then Android kills the browser tab | The order ref and token are saved on the device (FR-14a). On return, the site shows the "Payment in progress" banner with Check or Resume. The webhook marks the order paid regardless, because the server never relies on the customer coming back. |
| E45 | Customer never returns to the browser after paying | The webhook plus reconciliation mark the order paid, and the kitchen is alerted as normal. The customer finds the order through the Paystack receipt (if they gave an email), by reopening the site (banner), or by looking it up with phone and order ref (FR-35). The owner can also WhatsApp them the tracking link. |
| E46 | Bank app opens the return link in a different browser (in-app browser, or Chrome instead of Opera) | The tracking URL carries its own token, so it works in any browser. Device storage only helps the original browser, and lookup by phone and ref covers the rest. |
| E47 | Transfer confirmation is slow (bank network delays) | Paystack reports the payment as ongoing, so it's marked `pending`. The order is held for up to 90 minutes and isn't expired. The tracking page shows "Waiting for your bank to confirm, this can take a few minutes". Reconciliation checks every minute. |
| E48 | Customer transfers the **wrong amount** (too little or too much) to the Paystack transfer account | The order is never marked paid on a mismatch (FR-13). Paystack's handling of incorrect transfer amounts, typically reversal to the sender, is verified against current Paystack docs during the build and explained on the tracking page. The order expires normally, and the tracking page tells the customer to contact the kitchen on WhatsApp if money has left their account. |
| E49 | Customer transfers **after the temporary account has expired** | The money is reversed by Paystack and doesn't reach the order. The tracking page explains this. If the transfer is somehow credited late, it follows the late-payment flow (E16). |
| E50 | Customer thinks the transfer failed and pays again (a second attempt on the same order, or a brand-new order) | The same order reuses one Paystack reference, so only one charge can succeed. For a new order, the "payment in progress" warning (FR-14a) discourages it. If two paid orders for the same phone with an identical cart arrive within 60 minutes, the second gets `attention=possible_duplicate`. The owner confirms with the customer, then cooks both or refunds one (customer-caused, so minus the processing fee per FR-15; the owner can waive this). |
| E51 | Payment pending past the delivery quote's expiry | Booking re-quotes when payment succeeds. If the price is unchanged or lower, it's booked. If higher, the §11.4 flow applies (the customer chooses, and the kitchen never pays). |
| E52 | Kitchen closes while the transfer is still pending | Honoured (FR-37). The order was created during opening hours. |
| E53 | Customer gets a debit alert but the site still says "waiting" | "I've sent the money" triggers an immediate verify. If Paystack still says pending, the customer sees reassurance copy, a timer, and a WhatsApp contact. Reconciliation carries on in the background, so no manual action is needed when it confirms. |

### Delivery
| # | Scenario | Handling |
|---|---|---|
| E22 | Price changed at booking | §11.4. The customer tops up, switches to pickup, or cancels. The kitchen never absorbs. |
| E23 | Booking fails (provider error or timeout) | Retries, after checking whether a booking already exists. Then `delivery_booking_failed`. The owner can retry, switch to manual dispatch, or convert to pickup or refund. |
| E24 | No rider found or rider cancels | `rider_cancelled`. Auto re-book once if the provider allows it at the same price. Otherwise E22 or E23. |
| E25 | Rider arrives before the food is ready | Mitigated by the prep buffer and scheduled pickup. The dashboard shows a "Rider arriving" badge. |
| E26 | Drop-off fails (customer unreachable or wrong address) | `delivery_failed`. The owner calls the customer, and the owner chooses re-deliver (new quote, paid by the customer through top-up) or cancel. Customer-caused: refund minus the processing fee, and minus the food cost if the owner chooses (pending client decision; see §21). |
| E27 | Out-of-order or duplicate delivery webhooks | The status rank ignores regressions, and deduplication by event key. |
| E28 | Provider webhooks missing | Polling `getStatus`. Stale for more than 15 minutes raises an attention flag. |
| E29 | Provider wallet or balance empty | A typed error → `delivery_booking_failed` with the reason "top up provider wallet", plus an alert. |
| E30 | Kitchen cancels after the rider is booked | `cancel()` is called. The customer gets a full refund, and the kitchen bears the processing fee and the rider cancellation fee (kitchen-caused). |

### Kitchen operations
| # | Scenario | Handling |
|---|---|---|
| E31 | Tablet loses internet or realtime drops | Reconnects with backoff, refetches on reconnect, 30s polling as a fallback, and an offline banner. Orders are safe on the server. |
| E32 | Browser blocks audio or the screen sleeps | A "Start shift" gesture unlocks audio, the wake lock keeps the screen on, and the tab title flashes. |
| E33 | The owner acts on the same order from two devices (phone and tablet) | The version check rejects the second action with a refresh prompt. |
| E34 | Owner session expires mid-day | Long-lived refresh tokens. If the session does expire, the board shows a login overlay without losing its place. |
| E35 | Kitchen runs out mid-day | One tap marks items sold out, or turns ordering off. Paid orders already in the queue are handled with cancel and refund. |
| E36 | Public holiday or unplanned closure | The accepting-orders switch, with a custom message. |

### Customer
| # | Scenario | Handling |
|---|---|---|
| E37 | Lost tracking link | Lookup by phone and ref, rate-limited, with a generic "not found" response. |
| E38 | Customer wants to cancel | Through WhatsApp. The owner cancels and refunds. There is no self-cancel in v1. |
| E39 | Tracking token guessing | 128-bit random token, stored hashed, with rate limits. |

### Platform
| # | Scenario | Handling |
|---|---|---|
| E40 | Supabase or Vercel outage | Public pages are served from the ISR/CDN cache. Checkout shows a maintenance message with a WhatsApp fallback. |
| E41 | Supabase free project pauses | Prevented by real traffic, plus a daily health-check ping. |
| E42 | Data loss | Nightly off-site dumps (§16). |
| E43 | Timezone mistakes | All logic uses Africa/Lagos explicitly (UTC+1 with no daylight saving). Tests run with the machine timezone set differently. |

---

## 14. Security and privacy
- **Threats covered:**
  - price tampering (E10)
  - forged webhooks (signature checks)
  - tracking-token enumeration (E39)
  - privilege escalation (server role checks plus RLS)
  - credential stuffing on admin login (Supabase rate limits and a strong password policy, with optional TOTP 2FA for the owner)
  - XSS (React escaping, CSP)
  - abuse of the quote endpoint to run up provider costs (rate limits, caching quotes by rounded drop-off point for 2 minutes).
- **PII:**
  - Customer phone numbers and addresses are visible only to the authenticated owner.
  - They are never logged, and are redacted in Sentry.
  - Orders older than 24 months are anonymised.
  - There is a privacy notice at checkout.
- **Secrets:** server-only env vars. Keys are rotated if exposed.

---

## 15. Observability and alerting
- Sentry for frontend and server errors, with releases tagged by git SHA.
- Structured logs: `{requestId, orderId, job, provider, durationMs, outcome}`.
- **An owner-facing health panel in the dashboard shows:**
  - dead jobs
  - webhook failures in the last 24h
  - pending payments older than 30 minutes
  - stale deliveries
  - the last backup time.
- **Alerts** (email to the owner):
  - a job goes dead
  - any `amount_mismatch` or `dispute`
  - the delivery provider fails more than 3 times in 10 minutes
  - the backup fails.

---

## 16. Backup and recovery
- A nightly GitHub Actions workflow runs `pg_dump` and saves an encrypted copy to private storage (e.g. a private Supabase Storage bucket in a separate project, or Cloudflare R2's free tier). Copies are kept for 30 days.
- Photos are re-uploadable, and the originals are kept by the owner.
- A restore runbook in `docs/runbooks/restore.md` is tested once before launch.

---

## 17. Testing strategy
- **Unit tests (Vitest):**
  - money and fee gross-up, including the ₦2,500 threshold and ₦2,000 cap boundaries
  - totals
  - the order and delivery state machines (every allowed and forbidden transition)
  - status ranking
  - phone normalisation
  - opening hours around 9:00 and 17:00 Lagos time
  - Paystack signature verification.
- **Integration tests (local Supabase):**
  - the checkout service with RLS
  - the job runner (claiming, retries, dead letters)
  - webhook idempotency
  - reconciliation.
- **Contract tests:** every `DeliveryProvider` adapter runs the same suite against its fake, and the real adapter must pass it too.
- **End-to-end tests (Playwright):**
  - the happy path for delivery and pickup, with a mocked Paystack
  - a price change during checkout
  - the delivery price changing at booking, then a top-up
  - a late payment
  - a two-device concurrency conflict
  - the dashboard ringing on a new order.
- **CI (GitHub Actions):** typecheck, lint, unit, integration and e2e tests on every PR. Preview deployments use Paystack test keys and the mock delivery adapter.

---

## 18. Environments and deployment
| Env | Hosting | Supabase | Paystack | Delivery |
|---|---|---|---|---|
| Local | `next dev` | Supabase CLI (Docker) | test keys | `mock` |
| Preview | Vercel preview | shared staging project | test keys | `mock` |
| Production | Vercel | prod project | live keys | real provider, or `manual` |

- Database migrations live in `supabase/migrations` and are applied by CI on merge to main.
- Seed data is the menu from §2.
- Feature flags are kept in `store_settings` (delivery on/off, delivery mode).

---

## 19. Project layout

```
src/
  app/
    (public)/page.tsx                 home (ISR)
    (public)/menu/  menu/[slug]/  about/  delivery/  faq/  contact/  blog/[slug]/   (SSG/ISR, indexable)
    sitemap.ts  robots.ts  opengraph-image.tsx   (Next.js metadata routes)
  content/blog/                         MDX articles
    (public)/checkout/                checkout UI
    (public)/track/[token]/           tracking UI
    admin/(auth)/login/  admin/orders/  admin/menu/  admin/settings/  admin/health/
    api/checkout/  api/checkout/quote/  api/track/  api/orders/[token]/
    api/webhooks/paystack/  api/webhooks/delivery/[provider]/  api/jobs/run/
  server/
    catalog/  checkout/  orders/ (state machine, transition)  payments/ (paystack client, fees, reconcile)
    refunds/  delivery/ (contract.ts, registry.ts, normalize.ts, providers/{mock,manual}.ts)
    store/ (hours)  jobs/ (runner, handlers)  geo/ (geocoder adapter: nominatim/photon, distance)  security/ (rate limit, tokens)
  lib/  money.ts  phone.ts  time.ts  errors.ts  env.ts (zod-validated)
  components/ui/        shadcn/ui primitives (owned, brand-themed)
  components/brand/     custom immersive components (hero, menu card, cart sheet, timeline)
  styles/tokens.css     brand design tokens mapped to shadcn CSS variables
supabase/  migrations/  seed.sql  functions (SQL: claim_jobs, transition_order)
docs/  superpowers/specs/  runbooks/
tests/  unit/  integration/  e2e/  contracts/delivery/
```

---

## 20. Trade-offs (decision records)

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Stack | Next.js + Supabase | Own Postgres; separate API | Owner chose it. One codebase, SEO, managed realtime and auth. |
| UI components | shadcn/ui (Radix + Tailwind), themed, plus custom brand components | Fully custom; MUI/Chakra | Owner chose it. Saves time, accessible by default, and the code is owned so it can be fully restyled. A runtime kit like MUI is heavier and harder to make look bespoke. Risk: a templated look, mitigated by brand tokens and custom hero, menu and cart pieces. |
| Async work | Postgres outbox + pg_cron/pg_net | Queue service (Inngest, QStash, SQS) | Free, transactional with state changes, enough at this scale. Revisit if job volume grows or latency matters. |
| Rider booking time | At payment confirmation | At "Ready" | Locks the price the customer paid (§11). Relies on A1, short prep time. |
| Payment UX | Paystack redirect | Inline popup | More reliable on mobile and in-app browsers, with fewer popup and 3DS issues. |
| Tracking updates | Polling (15s) | Anonymous Realtime | Avoids exposing tables to anonymous users, and the cost is trivial. |
| Customer messaging | Owner-triggered WhatsApp links | Automated SMS or WhatsApp API | ₦0 cost at launch. Revisit when volume makes manual messaging painful. |
| Refunds | In-dashboard through the Paystack API | Paystack dashboard only | Many edge cases end in a refund, so it needs tracking next to the order. |
| Hosting tier | Free | Vercel Pro | Owner's decision. There is a ToS risk, so upgrade when revenue allows. |

---

## 21. Decisions log

**Owner decisions**
- A web app, not native
- Purpose: reach new customers and look professional
- A kitchen dashboard
- Next.js + Supabase
- Paystack, with the **customer paying the fee**
- **A very immersive, professional UI** is a goal
- **shadcn/ui for common components**
- **UI design as in §2a** (white-first, Cabinet Grotesk + General Sans, vector logo, opening animation, payment sequence, leaf component, Delivery/Pickup switch; no leaf unwrap)
- **SEO is a top goal**
- Free tiers only
- The delivery provider is to be chosen during the build, so the adapter stays generic
- **The kitchen never covers delivery price changes**

**Claude's calls (owner may override)**
- Guest checkout, optional email (synthetic email for Paystack if missing)
- Pickup offered
- Closed means closed, with no pre-orders
- Rider booked on payment, with a 15-minute prep buffer
- 10km radius
- 30-minute payment expiry
- Quantity caps of 20 per item and 50 per order
- A single owner account with full access, keeping a role column for the future
- In-dashboard refunds
- PII anonymised after 24 months
- Typed address plus a confirmed map pin on OpenStreetMap (no Google, per the owner's no-card decision). The `Geocoder` adapter allows switching to Google later.
- Resend for alert and password-reset email
- International-card fee difference absorbed (rare)
- Tracking page polling

**Also decided by the owner (second round)**
- Refunds are fault-based (FR-15). The kitchen bears its own cancellation costs.
- **There is no staff, only the owner.** The owner is always reachable and runs everything, so the admin pages must work well on the owner's phone, and attention items also email the owner.
- No Google billing card, so OpenStreetMap is used.

**Open questions for the client** (none block starting the build; each is a setting or a small branch)
1. **A1:** is the moinmoin pre-cooked (just packing) or cooked to order? This only changes the default `prep_buffer_min`, and adds scheduled pickup as a requirement when choosing the delivery company.
2. If the provider's price at booking comes in **lower** than what the customer paid, keep the difference or refund it? (Default until answered: keep and log.)
3. Failed drop-off (customer unreachable): refund minus the processing fee only, or also minus the food cost? (Default: minus the processing fee only.)

**Needed before launch:**
- Paystack business account and keys
- delivery provider choice, API docs and credentials
- domain name
- food photos and logo
- the kitchen's exact map pin.

---

## 22. What to revisit as it grows
- Over ~1,000 orders a day, or several kitchens: move jobs to a managed queue, add multi-location support to `store_settings`, and consider Vercel Pro and Supabase Pro (PITR backups).
- Automated customer notifications (SMS or WhatsApp Business API) once manual messaging becomes a burden.
- SEO, next steps: an owner-editable blog (a CMS table instead of MDX), review collection and `AggregateRating`, neighbourhood landing pages once delivery data shows demand, and a Yoruba-language page.
- Customer accounts, reorder, and promo codes once there are repeat customers worth retaining.
- Several delivery providers with automatic fallback. The contract and registry already allow it.
- Pre-orders and scheduled orders, which need a capacity model.
