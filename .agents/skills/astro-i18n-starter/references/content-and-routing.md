# Content Pipeline, Routing, Search & Pure SSG APIs Reference

Documents the content schema layer, URL/routing engine, blog/collection pagination, SEO endpoints, Pagefind search, and lazy serverless forms.

---

## 1. Symmetrical Content Layer (`src/content.config.ts`)

Every collection follows `src/content/{collection}/{group}/{locale}.mdx` where `{group}` is the cross-locale entity key and `image` resolves from `./<group>.png` or `"src/assets/..."` at build time.

### 1.1 Built-In & Schema-Driven Collections
- **`pages`**: Defaults to `hero: 'none'`, `container: 'canvas'`, `flushTop: false` (never use MDX `layout:`). Supports `hero: 'none' | 'minimal' | 'default' | 'split' | boolean`, `heroBackground` (`'image-blur' | 'image' | 'backdrop' | 'geometric' | 'none'`), `heroBackdrop` (11 `<BackdropLayer>` variants), `heroSurface`, `heroOverlay`, `heroIcon`, `container: 'canvas' | 'contained' | 'prose'`, `template` (`CLIENT_PAGE_TEMPLATES`), and dual-mode section composition.
- **`blog`**: Requires `publishedAt` + unique `slug`; uses `BlogPostView.astro` (`content.types.blog.hero` + optional `content.types.blog.fields`).
- **`projects` & Declarative Collections (`content.types.<key>`)**: `src/content.config.ts` generates Zod schemas via `buildConfiguredCollectionSchema()` (`src/libs/content/zod-schema.ts`) from `fields[]` (`schema-config.ts`). Custom schemas in `client/content.ts` (`clientCollections`) extend/override cleanly.

### 1.2 Dual-Mode Page Composition (Self-Injecting MDX & `sections:`)
Both modes feed one unified rendering pipeline:
1. **Self-Injecting MDX JSX (`src/libs/ui/mdx-components.ts` & `scripts/lib/mdx-sections.mjs`)**: Write `<LandingHeroSplit ... />`, `<FeatureCardGrid ... />`, `<CollectionBrowser />`, `<PageSection>`, or UI primitives directly in `.mdx` files with **zero `import` statements** and **zero redundant `locale="..."` props**. `createMdxComponents()` auto-injects:
   - All **34** section/hero blocks, `CLIENT_BLOCKS`/`CLIENT_HERO_BLOCKS`, `PageSection`, and MDX-safe core/UI helpers.
   - Page `locale`, sequential single-`<h1>` (`hasPageH1` aware → first Hero gets `h1`, next Heroes get `h2`), `contained`, and first-band `contentAuto={false}`.
   - Internal link localization (`SECTION_LINK_PROP_KEYS`: `href`, `primaryHref`, `secondaryHref`, `ctaHref` via `localizeMdxHref()`, skipping doc/code props `usage|code|propsList|props`).
   - WebP asset resolution for `"src/assets/..."` / `./` / `../` image props, plus `<head>` LCP `<link rel="preload" as="image" imagesrcset=... fetchpriority="high">` extracted via `parseMdxSections()`.
2. **Declarative `sections: [{ block, props }]` (`SectionComposer.astro` + `ui.homeSections`)**: Structured YAML/JSON arrays synced bidirectionally with clean MDX in Dev Studio (`handlers-content.mjs`).

**104 Cataloged Components (query via `npm run ui-kit -- list|search|get|docs|inspect|example|validate` / `ui_kit_*` MCP, or `docs/BLOCKS-API.md` — `72` guarded in `blocks.test.ts`)**:
- **34 Section Blocks (`src/components/blocks/`)**: **8 Heroes** (`LandingHeroSplit`, `HeroCenteredEditorial`, `HeroDashboardShowcase`, `HeroCommandCli`, `HeroInteractivePrompt`, `HeroProofMarquee`, `HeroFloatingOrbSplit`, `HomeHero`) + **26 Structural Sections** (`AboutSplitSection`, `AuthFormCard`, `BentoCapabilities`, `BentoGrid`, `CarouselSection`, `ComparisonTable`, `ContactSplitSection`, `CtaBanner`, `FaqAccordion`, `FeatureCardGrid`, `FeatureTabsSection`, `ImageGallerySection`, `LatestPostsCarousel`, `LatestPostsSection`, `NewsletterBanner`, `ParallaxSection`, `PartnerLogos`, `PricingSection`, `ProcessSteps`, `ProductShowcaseGrid`, `PromoBanner`, `ProofStatsRow`, `SwipeableTabs`, `TeamSection`, `TestimonialGrid`, `TestimonialMarquee`).
- **29 Core (`src/components/core/`)**: `SectionComposer` + **28** core system components (`CollectionBrowser`, `PageHero`, `PageHeader`, `PageSection`, `ContactForm`, `SiteTopBanner`, `QuickContactWidget`, `NavMenu`, `SearchModal`, etc.).
- **3 Chrome (`src/components/chrome/`)**: `DefaultHeader`, `DefaultMobileDrawer`, `DefaultFooter`.
- **38 UI (`src/components/ui/`)**: 25 localized + 13 pure UI primitives (`BackdropLayer`, `Button`, `Card`, `HeroHeadline`, `Icon`, `IconButton`, `ResponsiveImage`, `SectionHeader`, `UiProgress`, etc.).

Pass `contained` on blocks only inside `container: 'contained'` pages; canvas pages must provide bottom spacing and emit **exactly one `<h1>`**. Custom page templates go in `client/templates/index.ts` (`CLIENT_PAGE_TEMPLATES`).

### 1.3 Zod Slug & Taxonomy Rules
- `slugSchema`: Supports Unicode letters, digits, marks, hyphens, and ZWNJ/ZWJ (`\u200C`, `\u200D`). Empty `slug` is allowed **only** on `home`.
- `taxonomyKey`: Lowercase ASCII hyphens (`^[a-z0-9]+(?:-[a-z0-9]+)*$`); display labels come from `blog_category_<key>`, `blog_tag_<key>`.

---

## 2. URL Engine & Lean Dispatcher (`src/i18n/paths.ts`, `src/pages/[...path].astro`)

Never hardcode locale prefixes in URLs. Always use `src/i18n/paths.ts`:

| Helper | Purpose & Example |
| :--- | :--- |
| `localizeHref(path, locale)` | Prefix-less for default locale, `/<locale>/.../` for secondary (`/about` + `fa` → `/fa/about/`). |
| `localeHref(currentPath, locale, alternates?)` | Uses page alternate slug if provided, else switches locale prefix cleanly. |
| `stripLocale(pathname)` | Returns `{ locale, pathname }` without locale prefix. |
| `getPathname(urlOrPath)` | Strips origin, query, hash, and non-root trailing slash. |
| `withTrailingSlash(pathname)` | Ensures canonical trailing slash on HTML routes. |

All dynamic routes flow through `src/pages/[...path].astro` (`getSiteRoutes()` in `src/libs/content/service.ts` with fatal duplicate-route detection and paginated `alternates` clamping) → `PageView`, `BlogIndexView`, `BlogPostView`, `CollectionIndexView`, or `CollectionEntryView`.

---

## 3. Blog Pagination & Interactive Filtering

- **Pagination (`src/libs/content/pagination.ts`)**: Uses `blog.postsPerPage` (`POSTS_PER_PAGE`), `getBlogPageHref(page, locale)`, `paginate()`, and `buildPageWindow()` (`PAGE_GAP` `…`).
- **Interactive Filtering (`BlogIndexView.astro` → `<CollectionBrowser collection="blog" />` + `blog.ts`)**: Default-open `<details open>` filter accordion (`m.collection_filters_title`), `toggleBlogCategory()`, `toggleBlogTag()`, reading time (`m.blog_read_time`), shared-taxonomy `getRelatedPosts()`, and multi-page JSON backed by `/api/collections/blog/<locale>.json`.

---

## 4. Feeds, Sitemap, OG Cards, JSON-LD, Redirects & Static Catalogs

- **Atom Feeds (`src/libs/content/feed.ts`)**: `/rss.xml` + `/rss/[locale].xml` (when `blog` enabled), plus `/rss/[type].xml` + `/rss/[type]/[locale].xml` for any enabled collection with `feed: true`.
- **Sitemap (`src/pages/sitemap.xml.ts`) & Manifest (`site.webmanifest.ts`)**: Multi-locale `hreflang` + `x-default`, `lastmod`, localized manifest/llms name (`resolveLocalizedSiteName()` uses `messages.<loc>.site_name` when `site.name` matches starter default).
- **Branded OG Cards (`src/pages/og/[...slug].png.ts` & `og-card.ts`)**: Deterministic `1200×630` RTL/LTR SVG→PNG via `@resvg/resvg-js` + `wawoff2` supporting `brand.socialCardMode` (`'branded' | 'artwork' | 'default'`), active locale bundled/custom `.woff2`/`.ttf`/`.otf` (`ogFontPath`), and `brand.logo`.
- **JSON-LD (`src/libs/content/schema.ts`)**: `buildOrganizationSchema()`, `buildServiceSchema()`, `buildPersonSchema()` / `resolveAuthorSchema()` (`site.authors`), `buildProductSchema()` / `buildProductListSchema()` (`IRT` → `IRR` × 10), injected by `BaseLayout`, `BlogPostView`, and `ProductShowcaseGrid`.
- **`.pages.yml` + `client/cms.json` & `/llms.txt`**: Keep synced via `npm run content:sync`; `llms.txt.ts` lists published routes, sitemap, and localized contacts.
- **Redirects (`src/libs/content/redirects.ts`, `scripts/lib/redirects.mjs`)**: Exact & wildcard `/*` → `:splat` rules emit `dist/_redirects`, `deploy/nginx-redirects.conf`, and `deploy/.htaccess-redirects`.
- **Static APIs (`src/pages/api/*.json.ts`)**: Build-time catalogs `/api/collections/[type]/[locale].json`, `/api/blog-posts[.locale].json`, and `/api/search-dev[.locale].json`.

---

## 5. Pagefind Search & Lazy Pure-SSG Forms

### 5.1 Persian-Aware Search (`scripts/index-pagefind.mjs`, `src/libs/search/`, `SearchModal.astro`)
- `scripts/index-pagefind.mjs` indexes `dist/**/*.html` in memory via Pagefind Node API, normalizing Arabic variants (`ي`/`ى` → `ی`, `ك` → `ک`), stripping tatweel/harakat, and hair-space padding Perso-Arabic punctuation (`«»،؛؟٪٬`) without altering HTML on disk, then logs categorized `dist/` sizes (`dist-assets.mjs`).
- `src/libs/search/persian.ts` normalizes queries, restores ZWNJ compounds (`applyPersianZwnjCompounds`), generates up to 4 query variants (`buildSearchQueryVariants`), and normalizes dev fallback matching (`matchesFallbackSearch`).
- `SearchModal.astro` lazily imports `@/libs/search/widget` on dialog open and binds a window `Escape` listener while `<dialog open>` so `Escape` closes the search modal even when `#search-input` contains text.

### 5.2 Lazy-Hydrated Forms & Privacy Analytics (`src/libs/api/`)
- **Off-Fold Lazy Hydration (`src/libs/api/lazy-hydrate.ts`)**: `ContactForm.astro`, `NewsletterBanner.astro`, and `AuthFormCard.astro` use `registerLazyHydration()` to defer `contact-form-runtime.ts`, `newsletter-banner-runtime.ts`, and `auth-card-runtime.ts` until approaching viewport (`IntersectionObserver`, `rootMargin: '200px 0px'`) or first user interaction (`focusin`, `pointerdown`, `submit`, `click`), keeping initial route JS `<= 180 KB`.
- **SSOT Form Endpoints (`defaults.ts` → `app.ts` / `client.ts`)**: Built-in forms and custom forms (`submitConfiguredForm()`, `submitExternalForm()`, `resolveConfiguredFormEndpoint()`, `readFormRuntimeConfig()`, `dispatchFormConversion()`) support `custom|web3forms|formspree|basin|webhook`, `endpoints.<key>`, `redirects.<key>`, `requirePrivacyConsent`, `PUBLIC_*` env overrides, Cloudflare Turnstile retry/reset, honeypot spam checks, and automatic `site.contactEmail` `mailto:` fallback when unconfigured (`doctor` / `handoff:report` validate alignment).
- **Analytics (`AnalyticsScripts.astro`)**: `ga4Id`, `gtmId`, `plausibleDomain`, `umamiWebsiteId`, `clarityId` gated on `CookieConsent.astro` (Consent Mode v2) unless `analytics.requireConsent: false` or `allowCookielessWithoutBanner: true` (Plausible/Umami).

---

## 6. Schema-Driven Content-Type Registry (`content.types`) & `<CollectionBrowser />`

Configure `content.types.<key>` in `client/config.json`:
- **Collection Options**: `enabled`, `base`, `index`, `paginated`, `perPage`, `feed`, `nav`, `icon`, `labels`, `descriptions`, `sortBy`, `sortOrder`, `hero.{index,entry}`, `fields[]`, `search`, `card` (`layout: 'grid'|'gallery'|'compact'`, `aspectRatio`, `badgeField`, `badgeLimit`, `metaFields`).
- **Declarative `fields[]`**: `string`, `text`, `number`, `boolean`, `date`, `url`, `image`, `enum` (requires `options[]`), `string[]`, `taxonomy[]`, with `filter` modes (`single`, `multi`, `select`, `toggle`, `range`), `group`/`groupLabels`, `icon`, `highlight`, `showOnCard`, `showOnEntry`, `cms: false`. `readConfig()` throws on reserved bases (`page`, `pagefind`, `_astro`, `api`, `rss`, `sitemap`, `robots`, `icons`, `site.webmanifest`, locale prefixes) or duplicate `filter.param`.
- **Live Locales**: Only locales with >= 1 published entry build collection index routes (`switcherAlternates` clamp pagination safely).
- **`<CollectionBrowser />`**: Embed anywhere (auto-injected in MDX) with `collection`, `columns`, `initialFilters`, `lockedFilters`, `syncUrl`, `contained`, `showSearch`, `showFilters`, `showPagination`. Backs multi-page filters with `/api/collections/<type>/<locale>.json` and calls `replayStaggerGrid()` on filter visibility updates.
- **Zero-Core Customization**: Use `client/CollectionHooks.astro` (`before-content`, `after-content`, `after-entry`, `sidebar`, `before-index`, `after-index`) or `CLIENT_COLLECTION_TEMPLATES` (`"<collection>:index"`, `"<collection>:entry"`, `"<collection>"`).

---

## 7. Authoring, Media & SEO Guardrails

- Keep unique localized `title` (~50–60 chars) & `description` (~140–160 chars), native localized `slug` (no `-fa`/`-en` placeholders), single `<h1>`, `author` (`site.authors` JSON-LD `Person`), `updatedAt`, and `<FaqAccordion />` / `<ProductShowcaseGrid />` rich results.
- Store all site/brand/content artwork in `src/assets/` (`computeWidths()` + `1280px`-capped `(min-width: 1280px) <px>` `sizes`; `pruneUnusedAstroRawAssets()` cleans unused raw duplicates from `dist/_astro/`).
- `noindex: true` excludes entries from `sitemap.xml`, `/llms.txt`, feeds, search, and emits `<meta name="robots" content="noindex, nofollow">` + `data-pagefind-ignore`; `STAGING_NOINDEX=true` / `site.robotsPolicy: 'staging-noindex'` protects staging sites (`doctor:handoff` blocks shipping while enabled).
