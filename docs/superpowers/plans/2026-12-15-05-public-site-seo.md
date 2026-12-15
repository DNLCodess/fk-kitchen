# Phase 5: Immersive public site and SEO — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every public page a server-rendered, search-optimised page that Google and Bing can crawl and rank for "moinmoin in Ibadan", and that turns that traffic into orders:
- unique titles, descriptions, canonicals and Open Graph/Twitter images on every indexable page;
- valid JSON-LD (`Restaurant`/`LocalBusiness`, `Menu`/`MenuItem`/`Offer`, `BreadcrumbList`, `FAQPage`, `Article`);
- the content pages search needs: `/about`, `/delivery`, `/faq`, `/contact`, and a `/blog` of MDX articles;
- a generated `sitemap.xml` and `robots.txt`, a branded 404, and `noindex` kept on checkout, tracking and admin;
- privacy-friendly analytics with add-to-cart / start-checkout / paid conversion events;
- a Google-review ask, reorder and share on the tracking page, and a share button on item and confirmation pages.

**Architecture:**
- **Most of the immersive look already exists** (see "Already built", below). This phase adds the SEO *layer* over it and the *content* pages, and does not re-theme components.
- One source of truth for business identity: `src/lib/site.ts` holds the brand constants and an `absoluteUrl()` helper over `env.siteUrl`; the NAP (name, address, phone, geo, hours) is read from `store_settings` through the existing `getStoreSettings()`. Footer, contact page and every JSON-LD block read the same values, so the NAP is byte-identical everywhere (local SEO).
- JSON-LD is built by pure functions in `src/server/seo/jsonld.ts` and rendered by one `<JsonLd>` component. The builders take plain inputs (settings, menu items, posts), so they are unit-tested with fixtures and never touch the database.
- Marketing pages (home + the four content pages + blog) share a `SiteShell` (header + `<main>` + footer). Checkout and tracking keep their own minimal chrome and are untouched.
- Open Graph images are generated with `next/og` from one shared branded template, with a brand fallback when an item has no photo.
- The blog is `@next/mdx` over local `.mdx` files in `src/content/blog/`, loaded by a small typed loader.
- Analytics is Vercel Web Analytics (cookieless, no consent banner), with three custom conversion events.

**Tech Stack:** Next.js 16.4 (App Router, Cache Components), `next/og` (`ImageResponse`), `@next/mdx` + `@mdx-js/react` (new), `@vercel/analytics` + `@vercel/speed-insights` (new), existing Leaflet pin map, Zod 4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-29-fk-kitchen-ordering-design.md`. Phase 5 covers Goal 1, Goal 8, §2a (verify, not rebuild), §2b in full, FR-38–FR-44, NFR-P1, NFR-AC1.

## Already built in phases 1–4 (do not redo)
- **Theming:** `src/styles/tokens.css` → shadcn CSS variables in `src/app/globals.css`; Cabinet Grotesk + General Sans self-hosted via `src/app/fonts.ts`.
- **Brand components:** `Logo`, `LogoIntro` (opening animation, once per visit, reduce-motion aware), `Leaf`, `Roofs`, `Hero`, `CartBar`/`CartDock`, `MenuRow`, `FeaturedCard`, `DeliveryPickupSwitch`, `SiteFooter`, the payment sequence, and the leaf tracking timeline.
- **Menu-item SEO (FR-43):** `menu_items` already has `slug`, `seo_title`, `seo_description`, `image_alt`, `image_path`, `is_featured`, `badge`; the admin item form edits the Google title, description and photo alt with a live preview; `src/server/catalog/seo.ts` generates fallbacks; `/menu/[slug]` has `generateMetadata` (title, description, canonical) and `generateStaticParams`.
- **Metadata basics:** root `metadata` has the title `default` + `template` and a description (`src/app/layout.tsx`); `viewport.themeColor` is set.
- **`noindex`:** already on `/checkout`, `/track`, `/track/[token]` and all of `/admin`.
- **Config:** `env.siteUrl` is resolved (SITE_URL → Vercel URL → localhost) and **required in production**; `next/image` is wired to the Supabase `menu-photos` bucket with a placeholder for missing photos.

This phase **adds** what the inventory found absent: `metadataBase` + OG/Twitter defaults, all JSON-LD, the four content pages, the blog, OG image generation, `sitemap.ts`/`robots.ts`, analytics + conversion events, and the tracking review/reorder/share.

## Scope decisions (owner to confirm when reviewing)
- **S-A. Analytics = Vercel Web Analytics + Speed Insights** (free tier, cookieless, no consent banner needed under NDPA, ₦0). Conversion events: `add_to_cart`, `begin_checkout`, `purchase`. GA4 would add a consent banner and cookies; it can be swapped in later behind `src/lib/analytics.ts` without touching call sites.
- **S-B. Lighthouse CI and the JS-bundle budget cannot run in CI** — GitHub Actions is permanently billing-locked and `.github/` is removed (CLAUDE.md). Instead this phase ships a documented local check (`pnpm perf`: a Lighthouse run against the built app plus a first-load-JS budget assertion) and records the lost CI enforcement of FR-38/NFR-P1 as a deferred item for the owner.
- **S-C. Blog = `@next/mdx`** over `.mdx` files in `src/content/blog/`. Three starter articles are written now from the spec's suggested titles ("How Ibadan moinmoin is made in leaves", "Moinmoin vs akara", "Best moinmoin combos for breakfast"), clearly marked as first-draft copy for the owner to edit with real detail.
- **S-D. Owner-supplied content is placeheld, never blocking.** The About story, real FAQ answers, hero/kitchen/food photos, the Google Business Profile review URL (`NEXT_PUBLIC_GOOGLE_REVIEW_URL`), and the Search Console / Bing verification tokens (`GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`) are all owner setup. Pages render with placeholder copy and graceful fallbacks until provided; the review ask and verification tags render **only when their env var is set**. All of this goes to the deferred "Owner setup still outstanding" list.
- **S-E. 301 redirects (FR-41):** slugs are preserved on rename (phase 3), so changed-slug redirects are rare. Provide an empty, documented `redirects()` map in `next.config.ts` for future use rather than a redirects table.
- **S-F. Sharing** uses the Web Share API with a copy-link fallback — no third-party SDKs (NFR-COST, NFR-P1).

## Global Constraints
- **Performance (NFR-P1) wins over immersion where they conflict.** First-load JS stays **< 130 KB gzipped**; animation code stays lazy-loaded; every image goes through `next/image` (AVIF/WebP, explicit dimensions); the hero image, once supplied, is preloaded. New marketing pages ship **zero client JS** unless a feature needs it (the share button and the FAQ accordion are the only interactive islands).
- **All indexable pages are static or ISR** (FR-38). No indexable content is client-only. Request data stays inside `<Suspense>` (Next 16 Cache Components); content pages that read settings use the existing cached `getStoreSettings()` and revalidate on the existing settings/menu tags.
- **Absolute URLs everywhere:** every canonical, OG `url`/`image`, JSON-LD `url` and sitemap entry is built with `absoluteUrl(path)` over `env.siteUrl`. No bare relative URLs in OG/JSON-LD/sitemap; no `undefined`; no double slashes.
- **One NAP, one source.** Name/address/phone/geo/hours come from `getStoreSettings()` + `src/lib/site.ts`. The footer, `/contact`, and all JSON-LD read the same values. The name is exactly "FK Kitchen"; the display tagline is "Moinmoin Alakowe".
- **Semantics & a11y (NFR-AC1):** exactly one `<h1>` per page, logical heading order, landmark elements (`<header>`, `<main>`, `<footer>`, `<nav>`), `<address>` for the business info, descriptive `alt` on every image, visible focus states, tap targets ≥ 44px, WCAG 2.1 AA contrast (tokens already pass).
- **Localisation (NFR-L1):** `locale: 'en_NG'`, ₦ via `formatNaira`, Africa/Lagos, English copy. Keyword variants (*moinmoin, moin moin, moi moi, moyin moyin, olele*) used naturally in headings/FAQ/articles, never stuffed.
- **Buttons never wrap** (owner rule); the global `white-space: nowrap` already covers this.
- **Next 16:** read `node_modules/next/dist/docs/` before using the Metadata `openGraph`/`twitter`/`alternates` fields, `ImageResponse`/`next/og`, the `sitemap`/`robots` file conventions, `generateStaticParams`, and the `@next/mdx` setup.
- **Tests on the shared database:** JSON-LD, sitemap and metadata builders are pure functions tested with **fixtures**, not the live DB. Any integration test that reads real menu rows marks its data per CLAUDE.md and asserts only on shape, never on live business values.
- **Verification before done:** `pnpm lint && pnpm typecheck && pnpm test && pnpm test:int && pnpm build`, plus `pnpm perf` (S-B) and a phone-width browser walk-through.
- **Deferred items:** at the phase exit, every deferred minor and ruling goes into `docs/review/deferred-items.md` under "Phase 5".

## Review Focus
The spec is a vision document; these are the inputs it implies but no task's happy path exercises. Each has its test added to the task that owns the code.
- **Menu item with no photo and no custom SEO fields** → its OG image, its JSON-LD `image`, and its page metadata must still be valid and use the brand/generated fallbacks, not emit a broken or empty image URL. *(Task 3, Task 10)*
- **Kitchen geo (`kitchenLat`/`kitchenLng`) is null** → `LocalBusiness` JSON-LD omits `geo` (never emits `"latitude": null`) and `/contact` shows a graceful no-map state. *(Task 2, Task 8)*
- **Empty menu** (none seeded, or all unavailable) → home, `/menu`, the sitemap and the `Menu` JSON-LD still render valid output with zero items and no crash. *(Task 3, Task 9)*
- **Item name/description with quotes, `<`, or newlines** → JSON-LD stays valid, correctly-escaped JSON and OG/meta text truncates without breaking. *(Task 1, Task 3)*
- **`siteUrl` on localhost/preview (no real domain yet)** → every canonical, OG `url` and sitemap entry is a well-formed absolute URL; nothing hard-requires the production domain to render. *(Task 1, Task 9)*

---

### Task 1: SEO foundation — business constants, `absoluteUrl`, `<JsonLd>`, root OG/Twitter defaults

**Files:**
- Create: `src/lib/site.ts`
- Create: `src/components/seo/json-ld.tsx`
- Modify: `src/app/layout.tsx` (add `metadataBase`, default `openGraph`, `twitter`, `verification`)
- Test: `tests/unit/lib/site.test.ts`, `tests/unit/components/json-ld.test.tsx`

**Interfaces:**
- Produces:
  - `BUSINESS` (const): `{ name: 'FK Kitchen', tagline: 'Moinmoin Alakowe', cuisine: 'Nigerian', priceRange: '₦₦', twitter?: string }`.
  - `absoluteUrl(path: string): string` — joins `env.siteUrl` and `path`, collapsing duplicate slashes, keeping a single leading slash on `path`.
  - `<JsonLd data={Record<string, unknown> | Record<string, unknown>[]}>` — renders one `<script type="application/ld+json">` with safely serialized JSON (escapes `<`, `>`, `&`, U+2028/2029).
- Consumes: `serverEnv().siteUrl`.

- [ ] **Step 1: Write failing tests**
  - `site.test.ts`: `absoluteUrl('/menu')` → `"<siteUrl>/menu"`; `absoluteUrl('menu')` → same; `absoluteUrl('/')` → `"<siteUrl>"` with no trailing slash; no `//` except after the scheme.
  - `json-ld.test.tsx`: rendering `<JsonLd data={{ name: 'a</script><b>' }} />` produces one script tag whose text contains `<` (no raw `</script>`); an array input serialises to a JSON array.
- [ ] **Step 2: Run tests, verify they fail**
  - Run: `pnpm vitest run tests/unit/lib/site.test.ts tests/unit/components/json-ld.test.tsx`
  - Expected: FAIL (modules not found).
- [ ] **Step 3: Implement `src/lib/site.ts` and `src/components/seo/json-ld.tsx`.** Safe-serialize by replacing `<`→`<`, `>`→`>`, `&`→`&`, U+2028→` `, U+2029→` ` in the `JSON.stringify` output.
- [ ] **Step 4: Add to `src/app/layout.tsx` metadata:** `metadataBase: new URL(absoluteUrl('/'))`; default `openGraph` (`type: 'website'`, `siteName: BUSINESS.name`, `locale: 'en_NG'`, `url: '/'`); `twitter: { card: 'summary_large_image' }`; `verification` built from `GOOGLE_SITE_VERIFICATION`/`BING_SITE_VERIFICATION` env, each included only when set. Add those two optional vars to `src/lib/env.ts`.
- [ ] **Step 5: Run tests, verify pass; `pnpm typecheck`.**
- [ ] **Step 6: Commit** — `feat(seo): business constants, absoluteUrl, JsonLd, root OG/Twitter defaults`

---

### Task 2: `LocalBusiness`/`Restaurant` JSON-LD on the home page

**Files:**
- Create: `src/server/seo/jsonld.ts`
- Modify: `src/app/(public)/page.tsx` (render `<JsonLd>`)
- Test: `tests/unit/server/seo/restaurant-jsonld.test.ts`

**Interfaces:**
- Consumes: `BUSINESS`, `absoluteUrl` (Task 1); `StoreSettings` from `src/server/catalog/types.ts`; `getMenu()` for `priceRange`.
- Produces: `restaurantJsonLd(settings: StoreSettings, opts?: { priceRange?: string }): Record<string, unknown>` — `@type` `['Restaurant','LocalBusiness']`, `name`, `telephone`, `address` (`PostalAddress`, `addressLocality: 'Ibadan'`, `addressCountry: 'NG'`), `servesCuisine`, `priceRange`, `url`, `hasMenu: absoluteUrl('/menu')`, `openingHoursSpecification` (every day, `settings.openTime`–`settings.closeTime`), and `geo` **only when** `settings.kitchenLat != null && settings.kitchenLng != null`.

- [ ] **Step 1: Write failing tests** — with a fixture settings object: output has `@context: 'https://schema.org'`, both `@type`s, `telephone` equal to the settings phone, `openingHoursSpecification.opens`/`closes` from the settings; with `kitchenLat`/`kitchenLng` set, `geo.latitude`/`geo.longitude` are present; with them `null`, `geo` is **absent** (`'geo' in output === false`).
- [ ] **Step 2: Run, verify fail.** `pnpm vitest run tests/unit/server/seo/restaurant-jsonld.test.ts` → FAIL.
- [ ] **Step 3: Implement `restaurantJsonLd`** in `src/server/seo/jsonld.ts`.
- [ ] **Step 4: Render on the home page** — inside the existing `async function Home()` (which already has `settings` and `menu`), compute a `priceRange` from the menu min/max price and render `<JsonLd data={restaurantJsonLd(settings, { priceRange })} />`.
- [ ] **Step 5: Run tests, verify pass.**
- [ ] **Step 6: Commit** — `feat(seo): LocalBusiness JSON-LD on home`

---

### Task 3: Dedicated `/menu` page + `Menu`/`MenuItem`/`Offer`/`BreadcrumbList` JSON-LD + item OG/Twitter metadata

> There is currently **no `/menu` route** — the menu list lives on the home page and only `/menu/[slug]` exists. FR-40 and the nav/sitemap require an indexable `/menu`. This task creates it; the `Menu` JSON-LD lives there (not on home), and the home `#menu` section stays as the mockup shows, with `/menu` as the canonical product listing. This task depends on `SiteShell` (Task 4) for its chrome; sequence Task 4 before this if executing strictly in order, or wrap `/menu` in `SiteShell` when it lands.

**Files:**
- Modify: `src/server/seo/jsonld.ts` (add builders)
- Create: `src/app/(public)/menu/page.tsx` (the indexable menu listing, inside `SiteShell`, with `metadata` + canonical + `Menu` JSON-LD)
- Modify: `src/app/(public)/menu/[slug]/page.tsx` (extend `generateMetadata` with OG/Twitter; render item + breadcrumb JSON-LD)
- Test: `tests/unit/server/seo/menu-jsonld.test.ts`, `tests/unit/app/menu-page.test.tsx`

**Interfaces:**
- Consumes: `MenuItem` from `src/server/catalog/types.ts`; `seoTitle`/`seoDescription` from `src/server/catalog/seo.ts`; `absoluteUrl`.
- Produces:
  - `menuJsonLd(items: MenuItem[]): Record<string, unknown>` — `@type 'Menu'` with a single section listing each item.
  - `menuItemJsonLd(item: MenuItem): Record<string, unknown>` — `@type 'MenuItem'`, `name`, `description` (via `seoDescription`), `image` = the item photo URL **or** `absoluteUrl('/opengraph-image')` fallback, and `offers` (`@type 'Offer'`, `price` in naira as a decimal string, `priceCurrency: 'NGN'`, `availability` from `item.isAvailable`).
  - `breadcrumbJsonLd(trail: { name: string; path: string }[]): Record<string, unknown>` — ordered `BreadcrumbList`.

- [ ] **Step 1: Write failing tests** — `menuItemJsonLd`: `offers.priceCurrency === 'NGN'`, `offers.price === '1500.00'` for `priceKobo: 150000`, `availability` ends with `InStock`/`SoldOut` per `isAvailable`; an item with `imagePath: null` yields `image` ending in `/opengraph-image`. `menuJsonLd([])` returns a valid `Menu` with an empty item list (no throw). `breadcrumbJsonLd` numbers positions from 1. `menu-page.test.tsx`: `/menu` renders exactly one `<h1>`, a canonical of `/menu`, and a `<JsonLd>`; with an empty menu it still renders (Review Focus).
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement the three builders.**
- [ ] **Step 4: Create `/menu/page.tsx`** (full menu listing in `SiteShell`, one `<h1>`, `metadata` with canonical `/menu` + OG, `<JsonLd data={menuJsonLd(menu)} />`, one `<h1>`). **Extend `generateMetadata`** in `menu/[slug]/page.tsx` to add `openGraph` (`type: 'website'`, `title`, `description`, `url: absoluteUrl(/menu/${slug})`, `images: ['/menu/${slug}/opengraph-image']`) and `twitter`, and render `<JsonLd data={[menuItemJsonLd(item), breadcrumbJsonLd([{name:'Menu',path:'/menu'}, …])]} />` on the item page. The item breadcrumb now points at the real `/menu`.
- [ ] **Step 5: Run tests, verify pass; `pnpm typecheck`.**
- [ ] **Step 6: Commit** — `feat(seo): Menu/MenuItem/Offer and breadcrumb JSON-LD + item OG`

---

### Task 4: Shared site chrome — `SiteHeader` and `SiteShell`

**Files:**
- Create: `src/components/site/site-header.tsx`, `src/components/site/site-shell.tsx`
- Modify: `src/app/(public)/page.tsx` (wrap content in `SiteShell`, drop its own `<SiteFooter>`)
- Test: `tests/unit/components/site-shell.test.tsx`

**Interfaces:**
- Consumes: `SiteFooter` (existing), `Logo` (existing), `StoreSettings`.
- Produces:
  - `<SiteHeader />` — a `<header><nav>` with the logo (link to `/`) and links to `/menu`, `/about`, `/delivery`, `/faq`, and `/track`. Server component, zero client JS.
  - `<SiteShell settings={StoreSettings}>` — renders `<SiteHeader/>`, `<main>{children}</main>`, and `<SiteFooter …/>` fed from `settings`.

- [ ] **Step 1: Write failing test** — `SiteShell` renders a `<header>`, a `<main>`, a `<footer>`; the nav contains links whose `href`s are exactly `/menu`, `/about`, `/delivery`, `/faq`, `/track`; the footer shows the passed address.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement `SiteHeader` and `SiteShell`.** Keep the header within the owner UI contrast/tap-target rules; do not force this chrome onto checkout/track (they are not wrapped).
- [ ] **Step 4: Refactor the home page** to `return <SiteShell settings={settings}>…</SiteShell>` and remove the direct `<SiteFooter>`.
- [ ] **Step 5: Run tests, verify pass.**
- [ ] **Step 6: Commit** — `feat(site): shared header + SiteShell chrome`

---

### Task 5: Content pages — `/about`, `/delivery`, `/contact`

**Files:**
- Create: `src/app/(public)/about/page.tsx`, `src/app/(public)/delivery/page.tsx`, `src/app/(public)/contact/page.tsx`
- Reuse: `src/components/maps/lazy-pin-map.tsx` (contact map), `SiteShell`, `restaurantJsonLd`, `breadcrumbJsonLd`
- Test: `tests/unit/app/content-pages.test.tsx`

**Interfaces:**
- Consumes: `getStoreSettings()`, `SiteShell`, the JSON-LD builders, `absoluteUrl`.
- Produces: three static/ISR pages, each exporting `metadata` (title, description, `alternates.canonical`, `openGraph`).

- [ ] **Step 1: Write failing tests** — each page: exactly one `<h1>`; a canonical equal to its own path; `/about` contains the placeholder story marker and the "Visit the kitchen" block with the settings address; `/delivery` names the service area (within `deliveryRadiusKm` of Old Ife Road) and lists the area names; `/contact` renders an `<address>` with the NAP, a "Get directions" link, and — when geo is set — the map island, and renders `<JsonLd>` with the `LocalBusiness` block.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement the three pages** inside `SiteShell`, keyword-aware copy (natural variants), real content placeheld per S-D, breadcrumbs rendered. `/contact` reuses `lazy-pin-map`; with null geo it shows a text-only no-map state (Review Focus).
- [ ] **Step 4: Run tests, verify pass.**
- [ ] **Step 5: Commit** — `feat(site): about, delivery and contact pages`

---

### Task 6: `/faq` page + `FAQPage` JSON-LD

**Files:**
- Create: `src/content/faq.ts` (the Q&A data), `src/app/(public)/faq/page.tsx`, `src/components/site/faq-accordion.tsx` (client island)
- Modify: `src/server/seo/jsonld.ts` (add `faqJsonLd`)
- Test: `tests/unit/server/seo/faq-jsonld.test.ts`, `tests/unit/app/faq-page.test.tsx`

**Interfaces:**
- Produces: `FAQ: { q: string; a: string }[]` (starter set incl. "Where do you deliver?", pickup, payment, how moinmoin is made, allergens — keyword-aware); `faqJsonLd(faq): Record<string, unknown>` → `@type 'FAQPage'` with a `Question`/`acceptedAnswer` per entry; `<FaqAccordion items={FAQ}>` — the only interactive piece, accessible (`aria-expanded`, keyboard).

- [ ] **Step 1: Write failing tests** — `faqJsonLd(FAQ)` has `mainEntity.length === FAQ.length`, each entry `@type 'Question'` with a non-empty `acceptedAnswer.text`; the page renders one `<h1>`, every question as text (crawlable in the server HTML, not hidden behind JS), and a `<JsonLd>`; canonical is `/faq`.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** the data, `faqJsonLd`, the accordion (questions/answers present in server HTML; JS only toggles visibility), and the page.
- [ ] **Step 4: Run tests, verify pass.**
- [ ] **Step 5: Commit** — `feat(site): FAQ page with FAQPage JSON-LD`

---

### Task 7: Blog infrastructure + `/blog` index

**Files:**
- Modify: `next.config.ts` (`createMDX`, `pageExtensions`), `package.json` (`@next/mdx`, `@mdx-js/react`, `@mdx-js/loader`)
- Create: `src/server/blog/posts.ts` (loader), `src/content/blog/*.mdx` (3 starter articles with frontmatter), `src/app/(public)/blog/page.tsx`
- Modify: `src/server/seo/jsonld.ts` (add `blogJsonLd`)
- Test: `tests/unit/server/blog/posts.test.ts`, `tests/unit/app/blog-index.test.tsx`

**Interfaces:**
- Produces:
  - `Post = { slug: string; title: string; description: string; date: string; body: ... }`.
  - `getAllPosts(): Post[]` (sorted newest-first) and `getPost(slug): Post | null`, reading `src/content/blog/`. A post missing a required frontmatter field is a **build-time throw**, not a silent skip (Review Focus–style guard, tested).
  - `blogJsonLd(posts): Record<string, unknown>` → `Blog` with `blogPost` entries.
- Consumes: `absoluteUrl`, `SiteShell`.

- [ ] **Step 1: Read `node_modules/next/dist/docs/` for the MDX + Cache Components setup**, then write failing tests — `getAllPosts()` returns the 3 starters newest-first with required fields; a fixture post missing `title` makes the loader throw; `blogJsonLd` lists each post with an absolute `url`.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Configure MDX, write the loader and the 3 starter `.mdx` articles** (first-draft copy per S-C), and the `/blog` index page inside `SiteShell` with `metadata` + canonical + `<JsonLd data={blogJsonLd(...)}>`.
- [ ] **Step 4: Run tests, verify pass; `pnpm build`** (MDX compiles).
- [ ] **Step 5: Commit** — `feat(blog): MDX infrastructure, loader and index`

---

### Task 8: `/blog/[slug]` post page + `Article` JSON-LD + per-post OG

**Files:**
- Create: `src/app/(public)/blog/[slug]/page.tsx`
- Modify: `src/server/seo/jsonld.ts` (add `articleJsonLd`)
- Test: `tests/unit/server/seo/article-jsonld.test.ts`

**Interfaces:**
- Consumes: `getPost`, `getAllPosts` (for `generateStaticParams`), `breadcrumbJsonLd`, `absoluteUrl`.
- Produces: `articleJsonLd(post): Record<string, unknown>` → `@type 'Article'`, `headline`, `datePublished`, `author`/`publisher` = FK Kitchen, `mainEntityOfPage`, `image` = post image or the default OG. The page exports `generateStaticParams` + `generateMetadata` (title, description, canonical, OG per post).

- [ ] **Step 1: Write failing tests** — `articleJsonLd(fixturePost)`: `headline` = title, `datePublished` = date, absolute `mainEntityOfPage`; an unknown slug page calls `notFound()`.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** the post page (render MDX inside `SiteShell`, one `<h1>`, breadcrumb + `Article` JSON-LD) and `articleJsonLd`.
- [ ] **Step 4: Run tests, verify pass; `pnpm build`.**
- [ ] **Step 5: Commit** — `feat(blog): post page with Article JSON-LD`

---

### Task 9: `sitemap.ts` + `robots.ts` + branded 404 + redirects stub

**Files:**
- Create: `src/app/sitemap.ts`, `src/app/robots.ts`
- Modify: `src/app/not-found.tsx` (brand it per the mockup), `next.config.ts` (empty documented `redirects()`)
- Test: `tests/unit/app/sitemap.test.ts`

**Interfaces:**
- Consumes: `getMenu()`, `getAllPosts()`, `absoluteUrl`.
- Produces: a `MetadataRoute.Sitemap` listing `/`, `/menu`, each `/menu/[slug]`, `/about`, `/delivery`, `/faq`, `/contact`, `/blog`, each `/blog/[slug]` — and **excluding** `/checkout`, `/track*`, `/admin*`. `robots.ts` allows all, disallows those three, and points `sitemap` at `absoluteUrl('/sitemap.xml')`.

- [ ] **Step 1: Write failing tests** — the sitemap includes the static set and one URL per fixture item and post, all absolute; it contains **no** `/checkout`, `/track`, `/admin` entry; with an **empty** menu it still returns the static pages (Review Focus). `robots` disallows exactly those three prefixes.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** `sitemap.ts`, `robots.ts`, the branded 404 (leaf illustration, "We can't find that page", one "Back to the menu" action), and the empty `redirects()` with a comment on how to add a changed-slug redirect.
- [ ] **Step 4: Run tests, verify pass.**
- [ ] **Step 5: Commit** — `feat(seo): sitemap, robots, branded 404, redirects stub`

---

### Task 10: Open Graph image generation

**Files:**
- Create: `src/components/seo/og-template.tsx` (shared `ImageResponse` JSX), `src/app/opengraph-image.tsx` (default), `src/app/(public)/menu/[slug]/opengraph-image.tsx` (per item)
- Test: `tests/unit/components/og-template.test.tsx`

**Interfaces:**
- Consumes: `BUSINESS`, `getMenuItem`, `getMenu` (`generateStaticParams`).
- Produces: a 1200×630 branded OG image. The default shows the logo, name and tagline on the forest background. The per-item image shows the item name and price, using the item photo when present and the brand background when not (Review Focus).

- [ ] **Step 1: Read the `next/og` doc in `node_modules/next/dist/docs/`**, then write a failing test — the template component renders the item name and the formatted price for a fixture item, and renders without a photo URL for a photoless item (no throw).
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** the template and both route files (`size`, `contentType`, `alt` exports; item route uses `generateStaticParams`). Keep fonts to the already self-hosted woff2 subset or system fallback to stay light.
- [ ] **Step 4: Run tests, verify pass; `pnpm build`** (routes compile).
- [ ] **Step 5: Commit** — `feat(seo): dynamic Open Graph images`

---

### Task 11: Analytics + conversion events

**Files:**
- Modify: `package.json` (`@vercel/analytics`, `@vercel/speed-insights`), `src/app/layout.tsx` (mount `<Analytics/>`, `<SpeedInsights/>`)
- Create: `src/lib/analytics.ts` (typed `track` wrapper)
- Modify: the add-to-cart call site (`src/components/cart/*` or `item-add-bar.tsx`), the start-checkout transition (`src/components/checkout/checkout-flow.tsx`), and the paid moment — fire `purchase` where the app first confirms payment to the customer (the payment "Confirmed" sequence in `src/components/payment/*`, or the first tracking render once the order is `paid`); fire it once per order (guard with the ref in client storage so a refresh doesn't double-count)
- Test: `tests/unit/lib/analytics.test.ts`

**Interfaces:**
- Produces: `trackEvent(name: 'add_to_cart' | 'begin_checkout' | 'purchase', props?: Record<string, string | number | boolean>): void` — wraps Vercel's `track`, a no-op when analytics is unavailable (SSR/tests), never throwing.

- [ ] **Step 1: Write failing test** — `trackEvent` calls the injected sink with the event name and props, and is a safe no-op when the sink is absent (does not throw).
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** `analytics.ts`, mount the components in the root layout, and add the three `trackEvent` calls at the real add-to-cart, begin-checkout and paid moments. No PII in event props (NFR-S5): send counts/amounts, never phone/address.
- [ ] **Step 4: Run tests, verify pass; `pnpm typecheck`.**
- [ ] **Step 5: Commit** — `feat(analytics): Vercel analytics + conversion events`

---

### Task 12: Tracking engagement — review ask, reorder, share; share button on item + confirmation

**Files:**
- Create: `src/components/site/share-button.tsx` (Web Share API + copy-link fallback), `src/components/tracking/post-delivery.tsx`
- Modify: the tracking view (`src/components/tracking/track-status.tsx`) to render `post-delivery` on `delivered`/`picked_up`; the item page and the order-confirmation view to render the share button; `src/lib/env.ts` (`NEXT_PUBLIC_GOOGLE_REVIEW_URL`)
- Test: `tests/unit/components/share-button.test.tsx`, `tests/unit/components/post-delivery.test.tsx`

**Interfaces:**
- Consumes: the delivered-order state already on the tracking page; `trackEvent` (reorder → add-to-cart).
- Produces: `<ShareButton url={string} title={string} />`; `<PostDelivery order=… reviewUrl?=… />` showing a Google-review ask **only when `reviewUrl` is set** (S-D), a "Reorder" action that refills the cart, and a share button.

- [ ] **Step 1: Write failing tests** — `ShareButton` calls `navigator.share` when present, else copies the link and confirms; `PostDelivery` renders the review ask only when `reviewUrl` is set, and a reorder control that re-adds the order's items.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** both components and wire them in; render `PostDelivery` only on delivered/picked-up states; add the env var.
- [ ] **Step 4: Run tests, verify pass.**
- [ ] **Step 5: Commit** — `feat(track): review ask, reorder and share`

---

### Task 13: Performance budget check (local, no CI) + phase exit

**Files:**
- Create: `scripts/perf.mjs` (first-load-JS budget assertion from the build output; optional Lighthouse run against `pnpm start`)
- Modify: `package.json` (`"perf"` script), `docs/review/deferred-items.md` (Phase 5 section), `docs/STATUS.md`
- Test: run it against the real build

**Interfaces:**
- Produces: `pnpm perf` — fails if any public route's first-load JS exceeds 130 KB gzipped (NFR-P1), and prints the per-page Lighthouse SEO/performance scores when Chrome is available.

- [ ] **Step 1: Implement `scripts/perf.mjs`** reading the Next build's route sizes; assert the budget; document that Lighthouse/JS-budget CI enforcement is unavailable (S-B) and run Lighthouse locally against the built app.
- [ ] **Step 2: Run the full gate** — `pnpm lint && pnpm typecheck && pnpm test && pnpm test:int && pnpm build && pnpm perf`. Record real output.
- [ ] **Step 3: Record deferred items** for Phase 5 in `docs/review/deferred-items.md` (incl. S-B CI gap, S-D owner setup: story/FAQ/photos/review URL/verification tokens/domain, and any minors found), and update `docs/STATUS.md`.
- [ ] **Step 4: Commit** — `chore(phase-5): perf budget script, deferred items, status`

---

## Phase exit (per CLAUDE.md workflow)
1. Whole-branch review on the most capable model.
2. One fix pass, each fix proven by a test that fails first.
3. Browser walk-through at phone width (home → menu → item → each content page → blog → tracking engagement; check OG images render and JSON-LD validates in Google's Rich Results Test).
4. Append Phase 5 to `docs/review/deferred-items.md` (done in Task 13).
5. Open PR #5, branched from `phase-4-delivery` (or from `main` once the stack is merged).
