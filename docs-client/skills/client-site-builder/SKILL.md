---
name: "client-site-builder"
description: "Token-efficient workflow for branding, provisioning, YAML/MDX page composition, custom header/page templates, declarative collections, i18n/RTL setup, and QA handoff when building client websites with this Astro v7 SSG starter."
---

# Client Site Builder Skill

Build and ship a production client website inside `client/`, `src/content/`, `src/assets/`, `public/`, and `.env`.

## Context, Core-Isolation & Capability-First Rules

- **NEVER read, grep, or edit locked UI/core layers**: `src/components/{ui,core,chrome,blocks}/`, `src/layouts/`, `src/views/`, `src/pages/`, `src/libs/`, `src/styles/`, `src/i18n/`, `src/scripts/`, `src/paraglide/`, `src/content.config.ts`, `app.config.json`, `astro.config.mjs`, `messages/core/`, or `scripts/`.
- **Do not browse `src/` or `scripts/`** for props or CLI flags — query components on demand via **`ui-kit` CLI or `ui_kit_*` MCP tools** (`npm run ui-kit -- list|search|get|docs|inspect|example`, `--json`), or check the single reference file needed for your active step.
- **Template-First Binding (Never Reinvent)**: Configure → Compose Built-ins → Extend in `client/`. Use `brand.*` OKLCH presets, `ui.motion` + ChronoTrig v6.2.0 / Lenis, Paraglide `m.*()` + `@/i18n/format`, `<CollectionBrowser />`, `api.*` forms, and `@/components/ui/*` primitives. Never install GSAP, AOS, Swiper, i18next, moment, or duplicate icon/UI libraries.

## 5-Step Build Sequence

1. **Reset & Discover Blocks**
   - Strip demo content (`npm run site:reset -- --clean-starter --yes`), then discover blocks, UI primitives, design tokens, and sprite icons interactively via `npm run ui-kit -- list|search|get|docs|inspect|example|options` (or `ui_kit_*` MCP tools) before writing pages (`docs/BLOCKS-REFERENCE.md` is an optional static fallback).

2. **Provision Site, Brand & Motion Config**
   - Apply a JSON spec: `npm run site:apply -- --spec=site-spec.json --dry-run` → `npm run site:apply -- --spec=site-spec.json` (`--skip-assets` while iterating), or run `npm run client:bootstrap` / `/__studio/` (`npm run dev`; `DEV_ALL_FONTS=true` previews all fonts live).
   - Configure `brand.*` colors/logos (`byLocale`), `locale.typography`, `ui.surfaceStyle`, `ui.motion` (`smoothScroll: false` default), `ui.topBanner`, `ui.navbar`, `ui.navigation`, `content.types.<key>.hero.{index,entry}`, `locale.calendar`, and `api.endpoints.<key>`.

3. **Compose Pages, Custom Blocks & Templates**
   - **Dual-Mode Composition**: Author pages as **clean import-free MDX JSX** (all `34` blocks, `CLIENT_BLOCKS`, `<PageSection>`, `<CollectionBrowser />`, and UI helpers are auto-injected with zero `import` lines, automatic `locale` — omit redundant `locale="..."` props, auto-localized internal links, sequential `<h1>`/`<h2>`, WebP resolution, and first-Hero `<head>` preload) OR declaratively via `ui.homeSections` / frontmatter `sections: [{ block, props }]` (bidirectional sync in `/__studio/`).
   - **Visual Rhythm & Top Bands**: Alternate `surface: "default"` / `"surface"` / `"subtle"` (or `ui.surfaceStyle: "editorial-flat"`), apply 11-mode `backdrop` presets (`glow|grid|dots|orbital|wash|noise|net|aurora|stripes|spotlight|none`), and customize page/collection headers via `content.types.<key>.hero.{index,entry}` or frontmatter `hero`, `heroBackground` (incl. `"geometric"`), `heroBackdrop`, `heroSurface`, `heroOverlay`, `heroIcon`.
   - **Extensions in `client/`**: Custom/overridden blocks in `client/blocks/` (`CLIENT_BLOCKS` / `CLIENT_HERO_BLOCKS`; `npm run block:adapt -- --file=...` for HTML/JSX porting, `npm run upstream:diff|sync` for template updates); header/drawer/footer via `CLIENT_LAYOUT_TEMPLATES`; page/collection views via `CLIENT_PAGE_TEMPLATES` (`default`, `home`, `<name>`) and `CLIENT_COLLECTION_TEMPLATES`; hooks in `client/LayoutHooks.astro` / `client/CollectionHooks.astro`; CSS in `client/styles.css`; icons in `client/icons.ts` + `client/ClientIcons.astro`.
   - **LCP & Perf**: Custom `CLIENT_HERO_BLOCKS` must use pure-CSS `.hero-enter-lcp` + `.hero-enter` (never `data-trig`). `<PageSection>` supplies `.content-auto` automatically below the fold; inflate heavy closed modals lazily from `<template>`.

4. **Sync Collections, Locales & Formatting**
   - Declare `content.types.<key>` → `npm run content:sync` → `npm run i18n:extract` / `npm run i18n:sync-keys` → translate `client/messages/*.json` (`npm run i18n:add-batch`).
   - Format dates/numbers via `@/i18n/format`; ensure native `--slug:<locale>`, unique `description`, descriptive `imageAlt`, and production `SITE_URL` in `.env`.

5. **Verify & Deliver**
   - Validate sections/MDX before build via `npm run ui-kit -- validate --mdx-file=<page.mdx>` (`--json`), and iterate with `npm run check:client` / `npm run check:quick`.
   - Gate delivery with `npm run upstream:check`, `npm run content:sync -- --check`, `npm run audit:i18n -- --quiet`, `npm run doctor:handoff`, `npm run build && npm run smoke -- --quiet && npm run link:check -- --quiet`, `npm run qa:browser` (verifies `CLS <= 0.05`, tracked `/_astro/*.js <= 180 KB`, WCAG AA, `< 700` live homepage DOM nodes), and `npm run handoff:report` (checks `dist/_redirects`, `dist/_headers` incl. `X-Frame-Options: DENY` & CSP report-only).

## Domain Routing Table

Load ONLY the single reference needed for your active step:

| Task / Area | Reference File |
| :--- | :--- |
| **Component Search, Docs, Props API, Examples, Options & Pre-Validation** | `npm run ui-kit -- <cmd>` / `ui_kit_*` MCP |
| **Branding (`brand.*`), `ui.motion`, `site:apply`, Navigation, Banner, Forms & `.env`** | `references/provisioning-and-config.md` |
| **YAML/MDX Composition, Custom Blocks (`CLIENT_BLOCKS`), ChronoTrig v6.2.0 & Templates** | `references/page-composition.md` |
| **Collections, Two-Tier i18n, `@/i18n/format`, RTL CSS, OKLCH Tokens, Fonts & Icons** | `references/content-i18n-rtl.md` |
| **Fast Checks, `dist/` Budgets, Playwright/Lighthouse QA & Handoff Gates** | `references/delivery-qa.md` |
| **Full Block Props, Nested Item Schemas & YAML Examples (Static Fallback)** | `docs/BLOCKS-REFERENCE.md` |
