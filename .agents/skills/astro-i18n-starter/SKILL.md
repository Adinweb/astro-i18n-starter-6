---
name: "astro-i18n-starter"
description: "Workflows, architecture, multi-menu navigation, CLI automation commands, and RTL/LTR rules for developing, maintaining, and extending the Astro v7 i18n SSG starter template."
---

# Astro i18n Starter — Template Development Skill

Coordinates architecture, invariant enforcement, CLI/Studio tooling, and QA when **developing, maintaining, or extending** this Astro v7 multilingual (RTL/LTR) SSG starter template (`Tailwind v4`, `Paraglide JS`, `ChronoTrig v6.2.0`).

> **Note:** For building a client website on top of this starter without editing core, switch to the lean client kit via `npm run mode:client -- --yes` (managed under `docs-client/`).

---

## Core Architecture & Template Invariants

1. **Three-Tier Ownership (`Core` / `client/` / `starter-kit/`)**:
   - **Core (`src/`, `app.config.json`, `messages/core/`, `scripts/`)**: Must remain backward-compatible and extensible strictly via `client/` contracts (`npm run upstream:check`).
   - **Config Layer**: `app.config.json` ← `client/config.json` ← `client/cms.json` (`sanitizeCmsConfig()` / `mergeLayeredConfig()`) parsed once by `src/libs/config/app.ts`. Browser JS **must** import `src/libs/config/client.ts` + zero-import `src/libs/config/defaults.ts` (never `app.ts`, avoiding ~93 KB Zod bloat).
   - **Locales & Routing**: `client/locales.json` → `src/i18n/locales.ts`. `DEFAULT_LOCALE` is prefix-less (`/`, `/about/`); secondary locales are prefixed (`/fa/درباره-ما/`). All dynamic pages/collections dispatch through `src/pages/[...path].astro` → `src/views/` (`PageView`, `BlogIndexView`, `BlogPostView`, `CollectionIndexView`, `CollectionEntryView`). `/api/*.json` endpoints are static build-time catalogs only.
   - **Content, Self-Injecting MDX & Schema-Driven Collections**: `src/content.config.ts` generates Zod schemas for every `content.types.<key>` collection via `buildConfiguredCollectionSchema()` (`src/libs/content/zod-schema.ts`) plus bespoke `client/content.ts` overrides. `.pages.yml` syncs via `npm run content:sync`. `pages` default to `hero: 'none'`, `container: 'canvas'` (supporting `minimal|default|split` heroes + `heroBackground|heroBackdrop|heroSurface|heroOverlay|heroIcon`), `CLIENT_PAGE_TEMPLATES` / `CLIENT_COLLECTION_TEMPLATES`, and **two interoperable block composition modes**: declarative `sections: [{ block, props }]` (`SectionComposer.astro`) or **clean import-free MDX JSX** (`src/libs/ui/mdx-components.ts` auto-injects all 34 blocks, `CLIENT_BLOCKS`, `<PageSection>`, `<CollectionBrowser />`, and UI helpers alongside `locale`, sequential `<h1>`/`<h2>`, `"src/assets/..."`/`./` WebP resolution, and first-Hero `<head>` preload via `scripts/lib/mdx-sections.mjs`, with bidirectional Studio YAML ↔ MDX sync in `handlers-content.mjs`); collections customize index/entry top banners via `content.types.<key>.hero.{index,entry}` (`resolveViewHeroConfig()`).
   - **Strict `src/assets/*` Media & `public/*` Icon Whitelist**: All content, brand logo, social OG (`src/assets/og-default.png`), hero, and `client/` images MUST live in `src/assets/` (`"src/assets/..."` or `./` relative to content) so Astro optimizes them into WebP/AVIF `<picture>` sets. `public/` allows ONLY root web/PWA icons (`favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-*.png`) plus non-image assets (`_headers`, fonts, PDF downloads). Placing any other image in `public/` or referencing `<img src="/...">` / `/images/...` / `/brand/...` / `/uploads/...` is a hard error in `doctor`, `audit:i18n`, `smoke`, and Studio Health.
   - **Chrome, Hooks, Headers & Forms (Pure SSG)**: Never add SSR routes or backend servers. Forms (`src/libs/api/client.ts` + `form-dom.ts`) power built-in blocks (`ContactForm`, `NewsletterBanner`, `AuthFormCard`, Hero inline forms) and custom client forms (`submitExternalForm()`, `resolveConfiguredFormEndpoint()`) via SSOT `API_CONFIG`/`CLIENT_API_CONFIG` (`defaults.ts`), supporting `custom|web3forms|formspree|basin|webhook`, `endpoints.<key>`, `redirects.<key>`, `requirePrivacyConsent`, Turnstile, conversion events, and `site.contactEmail` `mailto:` fallback. `AnalyticsScripts.astro`, `CookieConsent.astro` (inflating modal body lazily from `<template data-cookie-modal-template>`), and `QuickContactWidget.astro` stay idle/interaction-gated (`ThemeToggle` keeps a single shared script). `astro.config.mjs` sets `prefetch: false` and bundles only active font presets in prod/dev by default (`DEV_ALL_FONTS=true` or lazy `virtual:brand-font-loaders` for dev preview; `bunfig.toml` sets `linker = "hoisted"`), while `scripts/lib/deploy-headers.mjs` + `public/_headers` enforce `X-Frame-Options: DENY` and `Content-Security-Policy-Report-Only`. `BaseLayout.astro` exposes `client/LayoutHooks.astro` slots, `SiteTopBanner` (`ui.topBanner`), `ui.navbar` (`ResizeObserver` with read-before-write batching), and `QuickContactWidget`.
   - **Search, OG & Redirects**: Build-time Pagefind (`scripts/index-pagefind.mjs`, which also logs the categorized `dist/` build size breakdown) + Perso-Arabic normalization & ZWNJ query expansion (`src/libs/search/persian.ts`); deterministic SVG→PNG OG cards (`src/libs/content/og-card.ts` via `@resvg/resvg-js` + `wawoff2`); JSON-LD builders (`src/libs/content/schema.ts`); `/llms.txt`; exact & `/*` → `:splat` redirects emitting `dist/_redirects`, `deploy/nginx-redirects.conf`, and `deploy/.htaccess-redirects`.
   - **UI, RTL & Icons**: Semantic OKLCH tokens (`src/styles/global.css` using zero-specificity `:where(...)` component classes, zero `!` utilities, `.media-placeholder-gradient`, `.surface-elevated-card*`, and `ui.surfaceStyle: 'editorial-flat'`), logical Tailwind CSS only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `rtl:bg-linear-l`), `<Button>` / `<IconButton>`, `69` core icons rendered via `/icons.svg` SVG sprite (`src/libs/ui/icons.ts` + `icon-sprite.ts` + `pages/icons.svg.ts`; clone `<template data-icon-template>` in JS, zero raw `<svg>`), reusable 11-mode `<BackdropLayer>` (`glow|grid|dots|orbital|wash|noise|net|aurora|stripes|spotlight|none`) across sections/heroes/headers, and `72` AST/contract-guarded components (`src/libs/ui/blocks.test.ts`: `34` composable sections [`8` heroes + `26` structural sections] + `38` UI primitives) plus `28` core and `3` chrome panels.
   - **ChronoTrig v6.2.0, Lenis & LCP Motion**: Above-the-fold Hero headlines, copy, and hero media use pure-CSS `.hero-enter-lcp` (`opacity: 1` from byte 0), `.hero-enter`/`.hero-delay-*`, `<UiProgress immediate />`, and aligned WebP `<link rel="preload" as="image" fetchpriority="high">` via `HERO_MEDIA_PRESETS` (zero `data-trig` in Hero blocks). Below the fold, all section reveals/staggers align with `ui.motion` SSOT (`smoothScroll: false`, `staggerMode: 'linear'` default), scoped under `.js [data-trig]` with `data-trig-once="true"`, logical `data-trig-direction="start|end"`, `.trig-delay-*` (never `data-trig-delay`), `.content-auto` via `PageSection` (`contentAuto = true`, skipped on `bleed`/top non-hero/parallax) + footers, `overflow-x: clip` for pins/timelines, `data-lenis-prevent` on scrollable modals, `.hero-glow-*` (never `blur-2xl`/`blur-3xl`), `loading="lazy"` below fold, desktop-only (`min-width: 768px`) idle Lenis, idle ChronoTrig init, compact live DOM (`< 700` homepage nodes), and `replayStaggerGrid(grid)` only when filter visibility changes (never on initial render or mounted tab switches).

---

## Domain Routing Table

Read only the reference module relevant to the subsystem you are modifying:

| Task / Subsystem | Reference File |
| :--- | :--- |
| **Content Layer, Collections, `<CollectionBrowser>`, SEO, Pagefind Search, Redirects & Pure SSG APIs** | `references/content-and-routing.md` |
| **Multi-Menu Navigation (`ui.navigation` + `client/navigation.ts`), Top Banner & Sticky Navbar** | `references/navigation.md` |
| **CLI Scaffolding, Provisioning (`site:apply`, `site:init`, `studio`), Content & Locale Automation** | `references/cli-automation.md` |
| **RTL Logical CSS, Semantic OKLCH Tokens, Bundled/Commercial Fonts & Tabler Icons** | `references/rtl-styling.md` |
| **ChronoTrig v6.2.0 Scroll Reveals, `ui.motion`, GPU Guardrails & Lenis Smooth Scroll** | `references/scroll-and-motion.md` |
| **Testing (`unit` + `AstroContainer`), Linting, `blocks:catalog`, `verify:cli`, Playwright & Lighthouse QA** | `references/verification.md` |
| **Compact Component Props & Defaults API (< 5 KB)** | `docs/BLOCKS-API.md` |

---

## Template-Dev Verification Loop

```bash
npm run check:quick                     # messages:compile + tsc --noEmit + Vitest (--no-isolate)
npm run blocks:catalog -- --check       # Verify docs/BLOCKS-API.md & docs-client/BLOCKS-REFERENCE.md match AST
npm run upstream:check                  # Verify 3-tier Core / client/ / starter-kit/ contracts
npm run upstream:sync -- --dry-run      # Preview conflict-free core updates from upstream remote
npm run content:sync -- --check         # Verify .pages.yml & collection directories stay synced
npm run audit:i18n -- --quiet           # 6-stage i18n, frontmatter & RTL parity audit
npm run doctor && npm run lint          # No-build health check + astro check + tsc
npm run build && npm run smoke -- --quiet && npm run link:check -- --quiet
npm run verify:cli                      # Isolated sandbox E2E test of CLI scripts
npm run preflight:full                  # Full gate incl. Playwright CLS/Axe QA & Lighthouse
```
