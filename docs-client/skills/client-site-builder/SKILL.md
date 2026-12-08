---
name: "client-site-builder"
description: "Token-efficient workflow for branding, provisioning, YAML page composition, custom header/page templates, declarative collections, i18n/RTL setup, and QA handoff when building client websites with this Astro v7 SSG starter."
---

# Client Site Builder Skill

Build and ship a production client website inside `client/`, `src/content/`, `src/assets/`, `public/`, and `.env`.

## Context, Core-Isolation & Capability-First Rules

- **NEVER read, grep, or edit locked UI/core layers**: `src/components/{ui,core,chrome,blocks}/`, `src/layouts/`, `src/views/`, `src/pages/`, `src/libs/`, `src/styles/`, `src/i18n/`, `src/scripts/`, `src/paraglide/`, `src/content.config.ts`, `app.config.json`, `astro.config.mjs`, `messages/core/`, or `scripts/`.
- **Do not browse `src/` or `scripts/`** to discover props or CLI flags — read `docs/BLOCKS-REFERENCE.md` and the single reference file needed for your active step.
- **Template-First Binding (Never Reinvent)**: Configure → Compose Built-ins → Extend in `client/`. Always use `brand.*` OKLCH palette/font presets, `ui.motion` + ChronoTrig v6.2.0 / Lenis, Paraglide `m.*()` + `@/i18n/format` (`formatDate`/`formatYear`/`formatNumber`), `<CollectionBrowser />`, `api.*` forms, and `@/components/ui/*` primitives (`SectionHeader`, `Card`, `Button`, `UiBadge`, `ResponsiveImage`, `Icon`). Never install GSAP, AOS, Swiper, i18next, moment, or duplicate icon/UI libraries.

## 5-Step Build Sequence

1. **Reset & Check Blocks**: Strip demo content (`npm run site:reset -- --clean-starter --yes`), then read `docs/BLOCKS-REFERENCE.md` before designing pages or writing YAML.
2. **Provision Site, Brand & Motion Config**: Apply a JSON spec via `npm run site:apply -- --spec=site-spec.json --dry-run` → `npm run site:apply -- --spec=site-spec.json` (pass `--skip-assets` while iterating), or run `npm run client:bootstrap` / `/__studio/` (`npm run dev`; set `DEV_ALL_FONTS=true` if previewing all font presets live). Set `brand.preset`/hex colors, `locale.typography` (per-locale `bodyPreset`, `displayPreset`, `lineHeight`, `letterSpacing`), `brand.logo.byLocale`, `ui.surfaceStyle`, `ui.motion` (ChronoTrig & Lenis defaults, `smoothScroll: false` default), `ui.topBanner`, `ui.navbar`, `ui.navigation`, `content.types.<key>.hero.{index,entry}` (`mode`, `background`, `backdrop`, `surface`, `overlay`, `image`, `icon`), `locale.calendar`, and `api.endpoints.<key>`.
3. **Compose Pages, Custom Blocks & Templates**: Author pages either as **clean import-free MDX JSX** (`<LandingHeroSplit image="src/assets/..." />`, `<FeatureCardGrid />`, `<CollectionBrowser />` — all 34 blocks, `CLIENT_BLOCKS`, `<PageSection>`, and public UI primitives are auto-injected with automatic `locale`, `<h1>`/`<h2>` order, WebP resolution, and first-Hero `<head>` preload) OR declaratively via `ui.homeSections` (`client/config.json`) / frontmatter `sections: [{ block, props }]` (bidirectional YAML ↔ MDX sync in Studio `/__studio/`). Alternate `surface: "default"` with `"surface"`/`"subtle"` (or `"editorial-flat"`) and apply reusable 11-mode `backdrop` presets (`glow | grid | dots | orbital | wash | noise | net | aurora | stripes | spotlight | none`). Customize top bands via `content.types.<key>.hero.{index,entry}` or frontmatter `hero: "none"|"minimal"|"default"|"split"` + `heroBackground` (incl. `"geometric"`) / `heroBackdrop` / `heroSurface` / `heroOverlay` / `heroIcon`. Build or override section blocks in `client/blocks/` (`CLIENT_BLOCKS` / `CLIENT_HERO_BLOCKS` in `client/blocks/index.ts`, updating upstream cleanly via `npm run upstream:diff` & `upstream:sync`), override header/drawer/footer via `CLIENT_LAYOUT_TEMPLATES` (`header`, `mobileDrawer`, `footer` with `content-auto`), override default/named page views via `CLIENT_PAGE_TEMPLATES` (`default`, `home`, `<name>`) and collections via `CLIENT_COLLECTION_TEMPLATES`, or inject `<CollectionBrowser />`, `client/LayoutHooks.astro`, `client/CollectionHooks.astro`, `client/styles.css`, and `client/icons.ts` + `client/ClientIcons.astro`. Above-the-fold custom Hero blocks (`CLIENT_HERO_BLOCKS`) must use pure-CSS `.hero-enter-lcp` (for `<h1>`, lead copy, and initial hero media matching `<link rel="preload" as="image">`) and `.hero-enter` (never `data-trig`), `<PageSection>` supplies `.content-auto` below the fold automatically, and heavy closed modals should inflate lazily from `<template>`. When porting HTML/JSX snippets, run `npm run block:adapt -- --file=...` to enforce RTL logical classes and OKLCH tokens.
4. **Sync Collections, Locales & Formatting**: Declare `content.types.<key>` → `npm run content:sync` → `npm run i18n:extract` / `npm run i18n:sync-keys` → translate `client/messages/*.json` (`npm run i18n:add-batch`). Render dynamic dates/numbers via `@/i18n/format`, ensure native `--slug:<locale>`, unique `description`, descriptive `imageAlt`, and production `SITE_URL` in `.env`.
5. **Verify & Deliver**: Iterate with `npm run check:quick`; gate delivery with `npm run upstream:check`, `npm run content:sync -- --check`, `npm run audit:i18n -- --quiet`, `npm run doctor:handoff`, `npm run build && npm run smoke -- --quiet && npm run link:check -- --quiet`, and `npm run handoff:report` (verifying `dist/_redirects`/`_headers` incl. `X-Frame-Options: DENY` & `Content-Security-Policy-Report-Only`, categorized `dist/` sizes, plus lean homepage DOM).

## Domain Routing Table

Load ONLY the single reference needed for your current step:

| Task / Area | Reference File |
| :--- | :--- |
| **Branding (`brand.*`), `ui.motion` (ChronoTrig/Lenis), `site:apply`, Navigation, Top Banner, Forms & `.env`** | `references/provisioning-and-config.md` |
| **YAML Composition, Custom Blocks (`CLIENT_BLOCKS`), Design Primitives, ChronoTrig v6.2.0 Motion, Custom Header/Footer & Templates** | `references/page-composition.md` |
| **Collections, Two-Tier i18n, `@/i18n/format` Calendars, RTL CSS, OKLCH Design Grammar, Fonts & Icons** | `references/content-i18n-rtl.md` |
| **Fast Checks, Production Smoke Validation & Handoff Gates** | `references/delivery-qa.md` |
| **Full Block Props, Nested Item Schemas & YAML Examples** | `docs/BLOCKS-REFERENCE.md` |
