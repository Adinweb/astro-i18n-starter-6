# AI Playbooks & Architectural Reference

This document holds the full directory layout and step-by-step verified playbooks moved out of `AGENTS.md` to keep the root agent manual lightweight (`< 12 KB`).

---

## Directory Layout & Architectural Map

```text
/
├── .agents/skills/            # Agent skills (astro-i18n-starter/SKILL.md + references/)
├── .pages.yml                 # Pages CMS schema for client content + client/cms.json editing
├── app.config.json            # Upstream core defaults (site, brand, business, analytics, content types, redirects, blog, cookies, API, server)
├── client/                    # Client-owned workspace (survives upstream merges cleanly):
│   ├── config.json            # Agency/CLI sparse overrides merged onto app.config.json (incl. ui.navigation, ui.homeSections, content.types)
│   ├── cms.json               # Pages CMS non-technical settings layer (sanitized + merged atop client/config.json)
│   ├── locales.json           # SSOT for active locales, defaultLocale, and metadata (dir, font, htmlLang)
│   ├── messages/              # Client translation overrides & new keys (<locale>.json)
│   ├── navigation.ts          # CLIENT_PAGE_ITEMS + custom primary extras, footer columns & legal links (merged with ui.navigation)
│   ├── content.ts             # Custom Astro contentCollections & CLIENT_CONTENT_TYPES UI metadata
│   ├── icons.ts & ClientIcons.astro # Extra client Tabler icons merged into <Icon />
│   ├── LayoutHooks.astro      # Custom `top-banner`, `<head>`, and `<body>`-end slots inside BaseLayout
│   ├── CollectionHooks.astro  # Custom `before-content`, `after-content`, `after-entry`, `sidebar`, `before-index`, `after-index` hooks for collections & pages
│   ├── styles.css             # Client CSS tokens & @font-face commercial Persian font slots (@source "../../client")
│   ├── blocks/index.ts        # `CLIENT_BLOCKS` & `CLIENT_HERO_BLOCKS` custom/overridden SectionComposer blocks
│   └── templates/index.ts     # `CLIENT_LAYOUT_TEMPLATES`, `CLIENT_PAGE_TEMPLATES`, & `CLIENT_COLLECTION_TEMPLATES`
├── deploy/                    # Build-generated server redirect configs (`nginx-redirects.conf`, `.htaccess-redirects`; outside `dist/`)
├── docs/
│   ├── BLOCKS-API.md          # Auto-generated < 5 KB component & Props catalog (`npm run blocks:catalog`)
│   └── PLAYBOOKS.md           # This file: directory map + operational AI agent playbooks
├── docs-client/               # Swappable client-build docs, AGENTS.md, BLOCKS-REFERENCE.md & skill (`npm run mode:client`)
├── docs-human/                # Human guides & historical project docs (Persian guides, ChronoTrig guide, PRD, spike/audit logs)
├── messages/core/             # Upstream core UI dictionaries (en.json, fa.json)
├── starter-kit/               # Optional demo pages, blog posts, projects & 6 industry blueprints (`npm run starter:seed`)
├── public/                    # Static root icons & headers ONLY (_headers, favicon.*, apple-touch-icon.png, icon-*.png, fonts/, downloads) — all content/brand/OG artwork lives in src/assets/
├── bunfig.toml                # Bun `linker = "hoisted"` dependency resolution
├── scripts/                   # Developer CLI, QA, health check, sync, mode-switch, handoff-report, Pagefind, `external/chronotrig.min.js` & upstream tools
│   ├── site-apply.mjs         # One-shot declarative site provisioner (`--spec=<path>`, `--dry-run`, `--skip-assets`, `--clear-cms`, `--json`)
│   ├── mode-switch.mjs        # Dual-mode switcher (`npm run mode:client` / `mode:template` / `mode:status`)
│   ├── handoff-report.mjs     # Client delivery handoff markdown/JSON summary (`HANDOFF-REPORT.md`)
│   ├── blocks-catalog.mjs     # Auto-generates `docs/BLOCKS-API.md` & `docs-client/BLOCKS-REFERENCE.md` (`--check`, `--json`, `--quiet`)
│   ├── ui-kit.mjs             # Token-efficient AI discovery CLI (`list|search|get|docs|inspect|example|options|validate`)
│   ├── ui-kit-mcp.mjs         # Zero-dependency local stdio MCP server exposing `ui_kit_*` tools
│   ├── i18n-sync-keys.mjs     # Scans static `m.*()`, `content.types`, nav & frontmatter to fill missing dictionary keys
│   ├── schemas/               # JSON Schemas (e.g. `site-spec.schema.json` for `npm run site:apply`)
│   └── lib/                   # Shared modules (config, blueprints, blocks-catalog, docs-mode, site-apply, i18n-sync, frontmatter, redirects, ...)
├── src/
│   ├── assets/hero/hero-0.jpg # Shared hero photograph fallback
│   ├── components/
│   │   ├── ui/                # 38 guarded UI primitives (`Button`, `Icon`, `IconButton`, `UiInput`, `SectionHeader`, ...)
│   │   ├── core/              # 29 core system & layout components (`SectionComposer` + 28 core: `CollectionBrowser`, `AnalyticsScripts`, `SiteTopBanner`, `QuickContactWidget`, `PageSection`, `PageHero`, `PageHeader`, `Seo`, `TopLoadingBar`, ...)
│   │   ├── chrome/            # 3 default BaseLayout chrome panels (`DefaultHeader`, `DefaultMobileDrawer`, `DefaultFooter`)
│   │   └── blocks/            # 34 composable blocks: 8 heroes (`HomeHero`, `LandingHeroSplit`, ...) + 26 structural sections (`BentoGrid`, `SwipeableTabs`, `TestimonialMarquee`, `LatestPostsCarousel`, ...)
│   ├── content/               # Symmetrical content collections:
│   │   ├── pages/<group>/     # Static pages (<locale>.mdx per active locale + hero artwork; optional `sections: [{ block, props }]`)
│   │   ├── blog/<group>/      # Blog posts with localized slugs (+ cover artwork)
│   │   └── projects/<group>/  # Case studies/portfolio entries + any declarative client collections (`gallery`, `products`, …)
│   ├── i18n/                  # Core i18n engine (`locales.ts`, `format.ts`, `paths.ts`)
│   ├── layouts/               # BaseLayout.astro
│   ├── libs/                  # Core services (`api/client.ts`, `config/{app,client,defaults,theme,navigation}.ts`, `content/*`, `cookies/`, `search/`, `ui/{button,icons,sections}.ts`)
│   ├── pages/                 # Minimal physical pages (`[...path].astro`, `404.astro`, `og/`, `llms.txt.ts`, `rss*`, `sitemap.xml.ts`, `robots.txt.ts`, `api/*.json.ts`)
│   ├── paraglide/             # AUTO-GENERATED compiled messages (DO NOT EDIT)
│   ├── scripts/               # Client modules (`navbar.ts`, `chronotrig.ts`, `lenis.ts`)
│   ├── styles/                # `global.css`, `prose.css`, `chronotrig.css`
│   ├── types/                 # `tabler-icons-astro.d.ts`
│   └── views/                 # Presentation views (`PageView`, `BlogIndexView`, `BlogPostView`, `CollectionIndexView`, `CollectionEntryView` + `pages/HomePageTemplate`)
```

---

## Playbook 1: Swapping the Default Locale & Single-Language Mode

To switch the primary default (prefix-less) language of the site (e.g. from English to Persian `fa`):

```bash
npm run i18n:set-default fa
```

1. **What it updates automatically**:
   - Sets `defaultLocale` and reorders `locales` in `client/locales.json` (which `src/i18n/locales.ts` re-exports).
   - Merges dictionaries and updates `.paraglide-work/project.inlang/settings.json` (`baseLocale`) on compile.
   - Recompiles Paraglide dictionaries (`src/paraglide/`).
2. **Verify**:
   ```bash
   npm run check:quick && npm run audit:i18n && npm run build && npm run smoke
   ```
3. **Expected Outcome**:
   - Persian (`fa`) routes to prefix-less URLs (`/`, `/درباره-ما/`, `/blog/...`).
   - English (`en`) routes to prefixed URLs (`/en/`, `/en/about/`, `/en/blog/first-post/`).
   - Hreflang `x-default`, canonical URLs, and sitemap update automatically.

### Single-Language Client Sites
* **Recommended (zero structural changes)**: Set `"showLanguageSwitcher": false` under `"ui"` in `client/config.json` (plus `npm run i18n:set-default <locale>` if the root `/` site should use another locale). Both desktop `<LanguageSwitcher>` and the mobile drawer language grid hide cleanly while keeping all files intact.
* **Optional strict solo archive (`i18n:solo`)**: Run `npm run i18n:solo <locale>` if you want alternate locale routes excluded from `dist/` and `sitemap.xml` (archives inactive dictionaries and `.mdx` files under `.locale-archive/`).

---

## Playbook 2: Content Types — Toggling, Adding & Managing Collections

Which collections are built is decided by merged `app.config.json` + `client/config.json` → `content.types`. `pages` owns the root and cannot be disabled; `blog` and `projects` ship enabled.

### 1. Toggle an existing type
```bash
npm run content:list                 # state, route base, entry counts
npm run content:disable projects     # writes sparse override to client/config.json; routes, sitemap & nav links disappear
npm run content:enable projects      # they come back
npm run build && npm run smoke
```
* Disabling never deletes content; it removes the index/entry routes, sitemap entries, header/drawer/footer link, and home-page CTA. Enabled external feeds/catalogs such as `/api/collections/<type>/<locale>.json`, `/api/blog-posts.json`, and `/rss.xml` keep working whenever `blog` remains enabled so external consumers do not break.

### 2. Inspect what is ready
```bash
npm run content:status                      # group × locale matrix
npm run content:status -- --write=docs/STATUS.md
npm run doctor                              # setup health, with a fix hint per finding
npm run upstream:check                      # verifies core vs client/ separation
```

### 3. Add a declarative collection (e.g. `gallery` or `services`) — Zero Core Edits
1. **Config-First Definition (`client/config.json`)** — declare `content.types.<key>` directly (or apply an industry blueprint via `site:init --blueprint=...` / `site:apply`, which injects domain `content.types` and runs `content:sync` without sample entries): `base`, `labels`/`descriptions`, `sortBy`/`sortOrder`, `hero` (`{ index?, entry? }` controlling `mode`, `background`, `backdrop`, `surface`, `overlay`, `image`, `icon`), `fields[]` (`type`, `filter: { mode: 'single' | 'multi' | 'select' | 'toggle' | 'range', param, ... }`, `showOnCard`, `showOnEntry`, optional dashboard card grouping `group`, `groupLabels`, `icon`, `highlight`), `search`, and `card` (`layout`, `aspectRatio`).
2. **Sync CMS & Folders** — run `npm run content:sync` so `.pages.yml` and `src/content/<key>/` match `content.types`.
3. **Sync Missing Keys** — run `npm run i18n:sync-keys` to generate any missing `nav_<key>`, `<key>_index_description`, or field/option keys into `client/messages/*.json` and compile Paraglide.
4. **Scaffold, embed, and verify**:
```bash
npm run content:new gallery studio-shot -- --title="Studio Shot" --publish
npm run assets:generate
npm run content:sync -- --check
npm run check:quick && npm run upstream:check && npm run doctor && npm run build && npm run smoke && npm run link:check
```

---

## Playbook 3: Composable Blocks, Blueprints & Declarative Composition

1. **Query via `ui-kit` CLI/MCP or `docs/BLOCKS-API.md` First (`npm run ui-kit` / `npm run blocks:catalog`)**:
   Before reading source `.astro` or `.md` files, query `npm run ui-kit -- list|search|get|docs|inspect|example|options|validate` (or `ui_kit_*` MCP tools) or check `docs/BLOCKS-API.md` (< 5 KB) for exact Props & defaults across all **8 heroes**, **26 structural sections + `SectionComposer`**, **3 chrome**, **28 core**, and **38 UI primitives**.
2. **Industry Blueprints (`corporate`, `agency`, `portfolio`, `medical`, `catalog`, `legal`)**:
   Every blueprint in `scripts/lib/blueprints.mjs` configures palette, font pairing, enabled built-ins (`blog`/`projects`), and **domain `content.types`**, automatically invoking `content:sync` without seeding dummy entries.
3. **Dual-Mode Page Composition — Self-Injecting MDX & Declarative `sections:`**:
   Pages support two interoperable ways to compose sections through one unified Astro rendering pipeline:
   - **Self-Injecting MDX JSX (Human IDE Authoring — Zero `import` Lines)**: Write any of the **34 built-in section/hero blocks**, `CLIENT_BLOCKS`, `<PageSection>`, `<CollectionBrowser />`, or public UI helpers directly inside `src/content/pages/<group>/<locale>.mdx` without `import` statements or redundant `locale="..."` attributes (`src/libs/ui/mdx-components.ts` auto-injects them). String paths (`"src/assets/..."`, `"./hero.jpg"`) resolve to Astro-optimized WebP automatically, internal link props (`href`, `primaryHref`, `secondaryHref`, `ctaHref`) localize automatically via `localizeMdxHref()`, sequential Heroes receive `<h1>` then `<h2>`, `contained` / top `contentAuto={false}` apply automatically, and a first-band Hero in a clean MDX body emits `<link rel="preload" as="image">` in `<head>`:
     ```mdx
     ---
     title: "Services"
     slug: "services"
     hero: "none"
     container: "canvas"
     flushTop: true
     ---
     <LandingHeroSplit title="Precision Engineering" image="src/assets/uploads/hero.jpg" />
     <FeatureCardGrid surface="surface" />
     <CtaBanner />
     ```
   - **Declarative `sections:` / `ui.homeSections` (`SectionComposer.astro`)**: For machine-generated specs (`site:apply`, `client/config.json`) or YAML-first editing, pass declarative `sections: [{ block, props }]` in frontmatter or `ui.homeSections` (`client/config.json`).
4. **One-Shot Provisioning (`npm run site:apply`)**:
   Apply brand, config, blueprint, `ui.navigation`, `ui.homeSections`, pages (`sections`), collection entries, localized messages, locale modes, `i18n:sync-keys`, and brand assets in one declarative JSON pass (validated against `scripts/schemas/site-spec.schema.json`):
   ```bash
   npm run site:apply -- --spec=site-spec.json --dry-run
   npm run site:apply -- --spec=site-spec.json
   ```
   Use `--skip-assets` during quick iterations, `--clear-cms` to reset active `client/cms.json` Layer 3 overrides, or `--json` for structured output.
5. **Visual Setup & Control Panel (`npm run studio` or `/__studio/` in `npm run dev`)**:
   Open `http://localhost:3000/__studio/` while `npm run dev` runs (or run standalone `npm run studio`) for a bilingual RTL/LTR GUI covering the New Site Wizard (`site:apply`), `client/config.json` & `ui.navigation` editor (including `brand.radiusPreset`, `brand.strictBrandColor`, `brand.surfaces`, `ui.headerVariant`, `ui.motionPreset`, `ui.surfaceStyle`), visual Page Section Editor (reads both YAML `sections:` and clean MDX-authored pages via `scripts/lib/mdx-sections.mjs`, switches cleanly between YAML and clean import-free MDX while refusing to overwrite custom manual prose/expressions), locale/dictionary management (`i18n:sync-keys`), live site health diagnostics (`/api/health`), and allow-listed CLI checks. Disabled automatically in `npm run build` so `dist/` remains 100% pure SSG.
6. **Tailwind RTL, Flat Editorial & Button Rules**:
   Use `npm run block:adapt -- --file=...`, `npm run block:override -- <BlockName> [--hero] [--force]`, `npm run upstream:diff`, `npm run upstream:sync -- --source=... --dry-run`, `npm run i18n:extract -- --target=...`, `<Button>` (`src/components/ui/Button.astro` / `buttonClasses()`), `<IconButton>`, and `<Icon>` (custom client icons in `client/icons.ts` + `client/ClientIcons.astro`). Set `"ui": { "surfaceStyle": "editorial-flat" }` for global clean flat surfaces alongside per-block `flat: true` overrides and `HeroHeadline` `accentStyle: "solid"`.

---

## Playbook 4: Adding Languages, Content & Config-First Navigation

### 1. Config-First Navigation (`ui.navigation` + `client/navigation.ts`)
You can declare/override primary page links and footer columns right inside `client/config.json` under `ui.navigation`:
```json
{
  "ui": {
    "ctaPage": "contact",
    "navigation": {
      "pages": [
        { "group": "services", "icon": "sparkles", "labels": { "en": "Services", "fa": "خدمات" } }
      ],
      "footerColumns": [
        {
          "key": "company",
          "titles": { "en": "Company", "fa": "شرکت" },
          "items": [{ "group": "about" }]
        }
      ]
    }
  }
}
```
Items from `ui.navigation` **merge cleanly** with `client/navigation.ts` (`group`/`key` matches override; new items append). Prefer `ui.navigation` when adding simple links or wiring pages via `site:apply`, and keep `client/navigation.ts` for complex dynamic dropdowns.

### 2. Adding a Language & Syncing Keys (`i18n:add-lang`, `i18n:sync-keys`)
```bash
npm run i18n:add-lang -- ar --with-content --from=en
npm run i18n:sync-keys -- --dry-run   # preview missing keys
npm run i18n:sync-keys                # fill baseLocale with humanized English & others with [TODO: <locale>] <English> + compile
```
Always use `--from`, `--title:<locale>`, `--slug:<locale>`, `npm run new:page`, `npm run new:post`, and `npm run i18n:add-batch` for batch copy updates.

---

## Playbook 5: Removing Languages & Content (Clean Lifecycle)
* `npm run i18n:remove-lang -- ar --with-content --force` (guards `DEFAULT_LOCALE`, cleans `client/locales.json`, `client/messages/`, optional `.mdx` files, recompiles Paraglide).
* `npm run remove:post <slug> [--locale=de] -- --force`
* `npm run remove:page <page-key> [--locale=de] -- --force` (cleans `nav_<key>` and prunes `{ group }` from `client/config.json` `ui.navigation`, warning on remaining code references).

---

## Playbook 6: Working with the Paginated Blog Index
* Configure page size via `"blog": { "postsPerPage": 9 }` (`POSTS_PER_PAGE`).
* Build URLs exclusively with `getBlogPageHref(page, locale)` and math with `paginate()` / `buildPageWindow()` (`src/libs/content/pagination.ts`).
* Multi-page category, tag, and search filtering via `<CollectionBrowser collection="blog" />` (with its default-open collapsible `<details open>` filter accordion) loads static `/api/collections/blog/<locale>.json` catalogs (while `/api/blog-posts/<locale>.json` remains available) and emits `rel="prev"` / `rel="next"`.

---

## Playbook 7: Viewport Reveals, Staggered Grids & ChronoTrig v6.2.0 Motion
* Scoped under `.js [data-trig]` (`src/styles/chronotrig.css`) with `data-trig-once="true"` (`ui.motion` defaults: `staggerMode: "linear"`, `smoothScroll: false`) so ChronoTrig unobserves after animation and releases `will-change: auto`. Blocks accept an optional `staggerMode` prop when overriding the global stagger rhythm.
* Logical horizontal vectors only: `data-trig-direction="start|end"`, `.clipStart`. Additive delays use `.trig-delay-*` (never `data-trig-delay`).
* `[data-trig-stagger data-trig-once="true"]` on parent grid/list containers; put hover `transition` classes on inner child wrappers, never `[data-trig]` roots. Filter updates call `replayStaggerGrid(grid)` from `@/scripts/chronotrig` (`data-trig-root-margin="0px"` below tall heroes); dynamic appends call `refreshChronoTrig()`. Never refresh on mounted tab switches (`SwipeableTabs`, `FeatureTabsSection`).
* Pinned sections (`[data-trig-pin]`, `[data-trig-timeline]`) require `overflow-x: clip` (never `overflow-x: hidden`). Add `data-lenis-prevent` on scrollable modals/drawers (`overflow-y-auto`). Avoid `blur-2xl`/`blur-3xl` glow layers (use `.hero-glow-*`) and nested `backdrop-blur`, set `loading="lazy"` below the fold, and gate scrubbers/counters/marquees (`ParallaxSection`, `UiProgress`, `TestimonialMarquee`) via `IntersectionObserver` + `data-motion="reduced"`. See `.agents/skills/astro-i18n-starter/references/scroll-and-motion.md`.

---

## Playbook 8: Page Layouts, Top Banner, Serverless Forms & Production Artifacts
* **Layouts, Heroes & Collection Top Sections (`pages`, `content.types`)**: Schema defaults `hero: "none"`, `container: "canvas"`. Built-in page/collection top modes include `hero: "minimal"` (`PageHeader`), `hero: "default"` (`PageHero` band), and `hero: "split"` (`PageHero` split with framed image), plus `heroBackground` (`image-blur | image | backdrop | geometric | none`), `heroBackdrop` (11 `<BackdropLayer>` modes), `heroSurface`, `heroOverlay`, `heroIcon`, `container: "contained" | "prose"`, `flushTop: true`, `template: "<name>"`, or declarative `sections: [...]`. `PageView.astro` and `BaseLayout.astro` also inject `<link rel="preload" as="image" imagesrcset=... fetchpriority="high">` for split/image heroes via `HERO_MEDIA_PRESETS`. Collections configure defaults cleanly in `content.types.<key>.hero.{index,entry}` (`resolveViewHeroConfig()`, plus optional `icon` watermark). Never use `layout:` in MDX frontmatter.
* **Top Banner, Adaptive Navbar & Quick Contact**: Configure `ui.topBanner` (scheduled strips, session/persistent dismiss, or stacked `items[]`), `<LayoutHooks slot="top-banner" />`, `ui.navbar` (`ResizeObserver` banner clearance), and `ui.quickContact`.
* **Pure SSG External APIs & Privacy**: Configure `api.provider` (`custom | web3forms | formspree | basin | webhook`, or `PUBLIC_API_PROVIDER`), `baseUrl`, `turnstileSiteKey`, `requirePrivacyConsent`, `endpoints.<key>`, `redirects.<key>`, `business` (`Organization` / `LocalBusiness` JSON-LD), and consent-gated `analytics` (`CookieConsent.astro`, Consent Mode v2). Built-in off-fold forms (`ContactForm`, `NewsletterBanner`, `AuthFormCard`) hydrate lazily via `registerLazyHydration()` (`src/libs/api/lazy-hydrate.ts`), and `SearchModal` lazily imports `@/libs/search/widget` while closing on `Escape` even when the search field contains text. Use `submitConfiguredForm()` (or `submitExternalForm()` + `resolveConfiguredFormEndpoint()`) for custom client forms (`API_CONFIG` / `CLIENT_API_CONFIG` SSOT); unconfigured forms fall back to `site.contactEmail` `mailto:`.
* **Redirects, `/llms.txt` & QA**: Exact and `/*` -> `:splat` redirects emit `dist/_redirects`, `deploy/nginx-redirects.conf`, and `deploy/.htaccess-redirects`. Verify with `npm run check:quick`, `npm run audit:i18n -- --quiet`, `npm run build`, `npm run smoke -- --quiet`, `npm run link:check -- --quiet`, `npm run doctor:handoff`, `npm run handoff:report`, `npm run qa:browser`, and `node scripts/ci-matrix.mjs`.

---

## Playbooks A–H Quick Lookup

* **Playbook A (Add Nav Link)**: Create page (`new:page <key> -- --add-to-nav --nav-icon=<name>`), or manually add `{ group, icon, labels }` in `ui.navigation.pages` (`client/config.json`) / `CLIENT_PAGE_ITEMS` (`client/navigation.ts`), then run `i18n:sync-keys` + `check:quick`.
* **Playbook B (Swap Default / Single-Language)**: `npm run i18n:set-default fa` + `"ui": { "showLanguageSwitcher": false }` (or optional `i18n:solo fa`).
* **Playbook C (Canvas Pages & Heroes)**: Use `hero: "none"`, `container: "canvas"`, optional `flushTop: true`, declarative `sections: [{ block, props }]` (`SectionComposer.astro`), or `template: "<name>"`; keep **exactly one `<h1>`**.
* **Playbook D (Add Icon)**: Add Tabler icon slug(s) in `client/icons.ts` (`CLIENT_ICONS`, automatically emitted into `/icons.svg` sprite) or map custom non-Tabler components in `client/ClientIcons.astro`. Never import barrel or paste raw `<svg>`. Clone `<template data-icon-template>` in JS.
* **Playbook E (Blog Pagination)**: Set `blog.postsPerPage` in `client/config.json`; use `getBlogPageHref` + `paginate()`.
* **Playbook F (ChronoTrig & Lenis)**: See Playbook 7 & `references/scroll-and-motion.md`.
* **Playbook G (Content Types)**: Declare `content.types.<key>` -> `npm run content:sync` -> `npm run i18n:sync-keys` -> `npm run content:new` -> `<CollectionBrowser collection="<key>" />`.
* **Playbook H (UI/Core/Chrome/Blocks Architecture — 104 Components)**: Query via `npm run ui-kit -- ...` (`ui_kit_*` MCP) or `docs/BLOCKS-API.md` (`npm run blocks:catalog`); compose via `SectionComposer` (`sections` / `ui.homeSections`) or clean import-free MDX, and customize client blocks or chrome cleanly via `client/blocks/index.ts` (`CLIENT_BLOCKS`) and `client/templates/index.ts` (`CLIENT_LAYOUT_TEMPLATES`).
