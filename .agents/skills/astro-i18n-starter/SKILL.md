---
name: "astro-i18n-starter"
description: "Workflows, architecture, multi-menu navigation, CLI automation commands, and RTL/LTR rules for developing, maintaining, and extending the Astro v7 i18n SSG starter template."
---

# Astro i18n Starter — Template Development Skill

Coordinates architecture, invariant enforcement, CLI/Studio tooling, and QA when **developing, maintaining, or extending** this Astro v7 multilingual (RTL/LTR) SSG starter (`Tailwind v4`, `Paraglide JS`, `ChronoTrig v6.2.0`).

> **Building a client website without touching core?** Switch to the lean client kit under `docs-client/` via `npm run mode:client -- --yes`.

---

## Core Architecture & Template Invariants

1. **Three-Tier Ownership (`Core` / `client/` / `starter-kit/`)**
   - Keep `src/`, `app.config.json`, `messages/core/`, and `scripts/` backward-compatible and extensible strictly via `client/` contracts (`npm run upstream:check`).
   - **Layered Config**: `app.config.json` ← `client/config.json` ← `client/cms.json` (`sanitizeCmsConfig()` / `mergeLayeredConfig()`) parsed once by `src/libs/config/app.ts`.
   - **Browser Bundle Guard**: Client scripts **must** import `src/libs/config/client.ts` + zero-import `src/libs/config/defaults.ts` (never `app.ts`, preventing ~93 KB Zod bloat).

2. **Locales, Prefix-Less Routing & Content Layer**
   - `client/locales.json` → `src/i18n/locales.ts`. `DEFAULT_LOCALE` is prefix-less (`/`, `/about/`); secondary locales are prefixed (`/fa/درباره-ما/`).
   - Dynamic routes dispatch through `src/pages/[...path].astro` → `src/views/` (`PageView`, `BlogIndexView`, `BlogPostView`, `CollectionIndexView`, `CollectionEntryView`). `/api/*.json` routes are static build-time catalogs only.
   - `src/content.config.ts` generates Zod schemas per `content.types.<key>` via `buildConfiguredCollectionSchema()` (`src/libs/content/zod-schema.ts`) + bespoke `client/content.ts` overrides; `.pages.yml` syncs via `npm run content:sync`.

3. **Dual-Mode Pages, Self-Injecting MDX & Link Localization**
   - `pages` default to `hero: 'none'`, `container: 'canvas'` (supporting `minimal|default|split` heroes, `heroBackground|heroBackdrop|heroSurface|heroOverlay|heroIcon`, and `CLIENT_PAGE_TEMPLATES` / `CLIENT_COLLECTION_TEMPLATES`); collections configure index/entry top bands via `content.types.<key>.hero.{index,entry}` (`resolveViewHeroConfig()`).
   - Compose pages either declaratively (`sections: [{ block, props }]` via `SectionComposer.astro` + `ui.homeSections`) OR as **clean import-free MDX JSX** (`src/libs/ui/mdx-components.ts` auto-injects all `34` section blocks, `CLIENT_BLOCKS`, `<PageSection>`, `<CollectionBrowser />`, and UI helpers; strips manual imports, injects page `locale`, assigns sequential `<h1>`/`<h2>`, localizes internal link props `href|primaryHref|secondaryHref|ctaHref` via `localizeMdxHref()`, resolves `"src/assets/..."`/`./`/`../` WebP paths, and extracts first-Hero `<head>` preloads via `parseMdxSections()`, synced bidirectionally in Dev Studio `handlers-content.mjs`).

4. **Strict `src/assets/*` Media & `public/*` Whitelist**
   - Content, brand logos, social OG (`src/assets/og-default.png`), hero, and `client/` artwork MUST live in `src/assets/` (`"src/assets/..."` or `./`) for Astro WebP/AVIF `<picture>` optimization (`pruneUnusedAstroRawAssets()` cleans unused raw `.png`/`.jpg` duplicates in `dist/_astro/`).
   - `public/` allows ONLY root icons (`favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-*.png`) plus non-image files (`_headers`, fonts, `/downloads/*` verified via `scripts/lib/download-links.mjs`). Any other `public/*` image or `/images/...` path fails `doctor`, `audit:i18n`, and `smoke`.

5. **Pure SSG Chrome, Forms, Lazy Hydration & Headers**
   - Zero SSR routes or backend servers. Forms (`ContactForm`, `NewsletterBanner`, `AuthFormCard`, Hero inline forms, plus custom `submitConfiguredForm()`/`submitExternalForm()`) resolve via SSOT `API_CONFIG`/`CLIENT_API_CONFIG` (`defaults.ts`), supporting `custom|web3forms|formspree|basin|webhook`, `endpoints.<key>`, `redirects.<key>`, Turnstile, privacy consent, and `site.contactEmail` `mailto:` fallback.
   - **Lazy Client Hydration**: `ContactForm`, `NewsletterBanner`, and `AuthFormCard` use `registerLazyHydration()` (`src/libs/api/lazy-hydrate.ts`, hydrating `*-runtime.ts` on `IntersectionObserver` or first interaction); `SearchModal.astro` lazily imports `@/libs/search/widget` on open and closes on global `Escape` even when `#search-input` has text; `CookieConsent.astro` inflates `<template data-cookie-modal-template>` lazily; `AnalyticsScripts.astro` and `QuickContactWidget.astro` stay idle/consent-gated.
   - `astro.config.mjs` sets `prefetch: false` and bundles only active font presets (`DEV_ALL_FONTS=true` for all presets in dev; `bunfig.toml` uses `linker = "hoisted"`). `deploy-headers.mjs` + `public/_headers` emit `X-Frame-Options: DENY` and `Content-Security-Policy-Report-Only`. `BaseLayout.astro` wires `client/LayoutHooks.astro`, `SiteTopBanner`, `ui.navbar` (`ResizeObserver` read-before-write batching), and `QuickContactWidget`.

6. **Search, OG Cards, Redirects & Component Counts**
   - Build-time Pagefind (`scripts/index-pagefind.mjs`, logging categorized `dist/` sizes) + Perso-Arabic normalization & ZWNJ expansion (`src/libs/search/persian.ts`); deterministic RTL/LTR SVG→PNG OG cards (`src/libs/content/og-card.ts` via `@resvg/resvg-js` + `wawoff2`); JSON-LD (`src/libs/content/schema.ts`); `/llms.txt`; exact & `/*` → `:splat` redirects (`dist/_redirects`, `deploy/nginx-redirects.conf`, `deploy/.htaccess-redirects`).
   - **104 cataloged components (`ui-kit` CLI/MCP & `docs/BLOCKS-API.md`)**: `34` blocks (`8` Heroes + `26` structural sections) + `29` core (`SectionComposer` + `28` core components) + `3` chrome + `38` UI primitives. Query props, variants, slots, tokens, and source on demand via `npm run ui-kit -- list|search|get|docs|inspect|example|options|validate` (`--json` · `npm run ui-kit:mcp` MCP `ui_kit_*`) without reading `.md` or `.astro` files; `src/libs/ui/blocks.test.ts` guards `72` composable blocks & UI primitives.
   - Semantic OKLCH tokens (`src/styles/global.css` zero-specificity `:where(...)`, zero `!` utilities, `ui.surfaceStyle: 'editorial-flat'`), logical CSS only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `rtl:bg-linear-l`), `<Button>`/`<IconButton>`, `69` core icons via cached `/icons.svg` SVG sprite (clone `<template data-icon-template>` in JS, zero raw `<svg>`), and 11-mode `<BackdropLayer>`.

7. **ChronoTrig v6.2.0, Lenis & LCP Budget**
   - Above-the-fold Hero blocks, `PageHero`, `PageHeader`, `HeroHeadline`, and `HeroCopy` MUST NOT use `data-trig` (`blocks.test.ts` enforces this). Use pure-CSS `.hero-enter-lcp` (`opacity: 1` from byte 0), `.hero-enter`/`.hero-delay-*`, `<UiProgress immediate />`, and `HERO_MEDIA_PRESETS` WebP preloads.
   - Below the fold: `ui.motion` SSOT (`smoothScroll: false`, `staggerMode: 'linear'`), `.js [data-trig]` + `data-trig-once="true"`, `data-trig-direction="start|end"`, `.trig-delay-*` (never `data-trig-delay`), `.content-auto` (`PageSection` + footers), `overflow-x: clip` for pins, `data-lenis-prevent` on scrollable modals, `.hero-glow-*` (never `blur-2xl`/`blur-3xl`), `loading="lazy"` below fold, desktop-only (`min-width: 768px`) idle Lenis, `< 700` live homepage DOM nodes, `<= 180 KB` `/_astro/*.js` payload, and `replayStaggerGrid(grid)` only on filter visibility changes.

---

## Domain Routing Table

Load only the reference needed for your active task:

| Task / Subsystem | Reference File |
| :--- | :--- |
| **Content Layer, `<CollectionBrowser>`, SEO, Pagefind, Redirects & Lazy SSG APIs** | `references/content-and-routing.md` |
| **Multi-Menu Navigation (`ui.navigation` + `client/navigation.ts`), Banner & Navbar** | `references/navigation.md` |
| **CLI Provisioning (`site:apply`, `site:init`, `studio`), Content & Locale Automation** | `references/cli-automation.md` |
| **RTL Logical CSS, OKLCH Tokens, Bundled/Commercial Fonts & `/icons.svg` Sprite** | `references/rtl-styling.md` |
| **ChronoTrig v6.2.0 Motion, `ui.motion`, GPU Guardrails & Lenis Smooth Scroll** | `references/scroll-and-motion.md` |
| **Vitest/`AstroContainer`, CI Matrix (`ci-matrix.mjs`), `verify:cli`, Playwright & Lighthouse** | `references/verification.md` |
| **Live Component Discovery, Props API & MDX Validation (No `.md` read)** | `npm run ui-kit -- <cmd>` / `ui_kit_*` MCP |
| **Compact Component Props & Defaults API (< 5 KB)** | `docs/BLOCKS-API.md` |

---

## Template-Dev Verification Loop

```bash
npm run ui-kit -- validate --mdx-file=<page.mdx>   # Pre-validate MDX JSX, props, icons & assets
npm run check:quick                     # messages:compile + tsc --noEmit + Vitest (--no-isolate)
npm run blocks:catalog -- --check       # Verify docs/BLOCKS-API.md & docs-client/BLOCKS-REFERENCE.md
npm run upstream:check                  # Verify 3-tier Core / client/ / starter-kit/ contracts
npm run content:sync -- --check         # Verify .pages.yml & collection folders stay synced
npm run audit:i18n -- --quiet           # 6-stage i18n, frontmatter, src/assets/* & RTL audit
npm run doctor && npm run lint          # No-build health check + astro check + tsc
npm run build && npm run smoke -- --quiet && npm run link:check -- --quiet
npm run verify:cli                      # Isolated sandbox E2E test of CLI scripts
node scripts/ci-matrix.mjs              # 4-profile release matrix (en+fa, de+en+fr+es+ar, solo-de, solo-fa)
npm run preflight:full                  # Full gate incl. Playwright CLS/Axe/JS-budget & Lighthouse
```
