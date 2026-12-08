# Verification, Testing & QA Protocol Reference

This reference documents the complete quality-assurance suite (including Playwright real-browser checks and `preflight` bundles) and diagnostic troubleshooting for the Astro v7 starter.

---

## 1. Complete QA Verification Suite

Before committing code or delivering a client project, run `npm run preflight` (or `npm run preflight:full` to include headless Chromium Playwright + Lighthouse QA):

| Step | Command | Purpose & Assertion |
| :--- | :--- | :--- |
| **0. Quick Loop** | `npm run check:quick` | Fast development iteration check: compiles Paraglide messages, runs `tsc --noEmit`, and runs Vitest (`--no-isolate`) without Astro's full template pass. |
| **1. Lint** | `npm run lint` | Compiles Paraglide dictionaries, runs `astro check`, and checks strict types via `tsc --noEmit`. Must exit with 0 errors. |
| **2. Test** | `npm test` | Runs Vitest unit & `.astro` container tests: ICU formatters, URL normalization, navigation slots (incl. `ui.navigation` merge), pagination, content loaders, `media.test.ts` (`computeWidths`, `HERO_MEDIA_PRESETS` / `resolveHeroImagePreload`, & `pruneUnusedAstroRawAssets`), declarative collection schemas & filter rules, wildcard & exact redirects plus `X-Frame-Options: DENY` / `Content-Security-Policy-Report-Only` headers (`redirects.test.ts`), CLI helpers (`site:apply`, `upstream:sync`, `dist-assets` build size breakdown, `blocks:catalog`, `i18n:sync-keys`, `handoff:report`, nested `frontmatter`, expanded blueprints), Persian search & Pagefind normalization, serverless API client, cookie consent (`cookies.test.ts`), desktop-only idle Lenis (`lenis.test.ts`), reflow-batched navbar (`navbar.test.ts`), idle ChronoTrig v6.2.0 (`chronotrig.test.ts`), `TopLoadingBar`, `theme.ts`, SEO/staging `robots.txt`, custom OG fonts/cards, Schema.org builders, `buttonClasses()`, `SITE_ICONS`, composable block contracts & zero-`data-trig` Hero enforcement (`blocks.test.ts`), `app.ts` / `client.ts` (`astro-config.test.ts`), and `AstroContainer` `.astro` rendering. |
| **3. Audit** | `npm run audit:i18n` | 6-stage check across `src/` and `client/` (supports `--quiet` and `--json`): (1) locale configuration parity, (2) two-tier dictionary key/placeholder parity + used/dead keys, (3) content collection parity, (4) slug & route collision guard + strict `src/assets/*` vs `public/*` whitelist image guard (fatal error on disallowed `public/*` images or `/...` image paths in content/config/`client/`), (5) unextracted text scanner, (6) RTL logical property guard. |
| **4. Upstream & Sync** | `npm run upstream:check` & `npm run content:sync -- --check` & `npm run blocks:catalog -- --check` | Validates three-tier config merge, `client/locales.json`, dictionaries, extension hooks, `.pages.yml` / collection directories, and up-to-date `docs/BLOCKS-API.md` + `docs-client/BLOCKS-REFERENCE.md`. |
| **5. Build** | `npm run build` | Merges & compiles dictionaries, runs audit, builds production static SSG bundle to `dist/`, prunes unreferenced raw PNG/JPG duplicates from `dist/_astro/` (`pruneUnusedAstroRawAssets`), emits `dist/_redirects`, `dist/_headers` (`X-Frame-Options: DENY` + `Content-Security-Policy-Report-Only`), Nginx/Apache redirect & header files, indexes static content with `scripts/index-pagefind.mjs`, and prints a categorized `dist/` build size breakdown (`images`, `fonts`, `js`, `html`, `css`, `search`, `other` + largest files). |
| **6. Smoke** | `npm run smoke` | Inspects generated HTML files in `dist/` (supports `--quiet` and `--json`) to assert canonical tags, hreflang links, Open Graph cards, `site.socialImage.path` in `src/assets/*`, zero disallowed `public/*` image files or `/...` `<img>` `src` attributes, Atom feeds, `/llms.txt`, redirect & security header files outside/inside `dist/`, Pagefind bundle, H1 tags, and that neither `[TODO: …]` nor the localized scaffold sentence reached a built page. |
| **7. Knip** | `npm run knip` | Audits the project for dead code, unused exports, and orphaned dependencies. |
| **8. CLI Check** | `npm run verify:cli` | Clones the starter to an isolated temp sandbox and executes end-to-end assertions against CLI tools, including `--preset=landing`, `site:init --logo`, `--blueprint=catalog`, `site:reset`, `client:bootstrap`, `i18n:set-default`, `i18n:solo`, `starter:seed`, `upstream:check`, content-type toggling, `doctor --json`, `doctor --handoff --json`, `content:status --json`, and `link:check`. |
| **9. Doctor** | `npm run doctor` | No-build health check (runtime, lockfiles, 3-tier config, analytics IDs & GDPR cookie banner checks, custom OG fonts, commercial RTL font `@font-face`/`public/fonts/` setup, starter `ui.topBanner` placeholder copy, staging flag, redirects, content types, dictionaries, content, unregistered custom hero blocks in `CLIENT_BLOCKS` missing from `CLIENT_HERO_BLOCKS`, strict `public/*` root-icon whitelist & `src/assets/*` image enforcement, broken brand logos/images, `SITE_URL`). Errors exit 1; use `npm run doctor:handoff` (`--handoff`) to escalate warnings to blocking errors before client delivery. |
| **10. Links** | `npm run link:check` | Crawls `dist/` (supports `--quiet` and `--json`) and fails on any internal link or exact redirect target that does not resolve to a built file, and on any `#fragment` whose `id` is missing from the target page. |
| **11. Browser & Lighthouse QA** | `npm run qa:browser` & `npm run qa:lighthouse` | Launches headless Playwright Chromium (also in CI; supports `-- --quick` for fast home LTR/RTL light-mode checks) over `dist/` across routes, light/dark themes, and mobile/desktop viewports checking zero runtime errors, zero horizontal overflow, sticky header & banner clearance, non-overlapping `QuickContactWidget` vs `CookieConsent`, CLS budget (`<= 0.05`), `/_astro/*.js` payload budget (`<= 180 KB`), `<img>` `alt`/single `<h1>` semantics, `@axe-core/playwright` WCAG 2A/2AA violations, plus interactive Search modal, Mobile Drawer, `QuickContactWidget` toggle, and `ImageGallerySection` lightbox slides, followed by Lighthouse Performance/Accessibility/SEO assertions. |

> **Performance, DOM & Motion Sanity Check**: `blocks.test.ts` enforces pure-CSS motion (`.hero-enter-lcp` / `.hero-enter` and zero `data-trig` / `data-hero-immediate`) on all Hero components; `chronotrig.test.ts` / `lenis.test.ts` / `navbar.test.ts` guard against regressions to heavy `blur-3xl` / `blur-2xl` glows, global `scroll` listeners inside `UiProgress`, eager mobile Lenis activation, unbatched DOM reads+writes in `navbar.ts`, un-gated `ParallaxSection` scroll reads, and missing `56px` / `data-trig-once` contracts. Keep `.content-auto` on below-the-fold sections (`PageSection` / footers), inflate large closed modals lazily via `<template>` (preserving `< 700` live homepage body nodes), and keep `loading="lazy"` on below-the-fold `<Image>` tags.

---

## 2. Testing Invariants & Mocking Strategy

### Vitest Mocking (`src/test/astro-content-mock.ts`), Pure Helpers & `AstroContainer` Component Tests
Vitest splits tests cleanly into two workspace projects (`vitest.config.ts`):
- **`unit` project**: Runs fast Node tests (`*.test.ts`, excluding `*.astro.test.ts`), aliasing `astro:content` to `src/test/astro-content-mock.ts` and `astro:schema` (`zod-schema.ts` uses Astro Zod schema helpers). Pure configuration, schema, filtering, and formatting logic lives in Astro-free modules (`src/libs/content/schema-config.ts`, `src/libs/content/collection-filters.ts`, `src/libs/content/catalog-utils.ts`) so Vitest tests and Node CLI scripts import them directly without loading `astro:*` runtime virtual modules.
- **`astro` project**: Uses `getViteConfig` from `astro/config` to compile and render real `.astro` components directly in Vitest (`src/**/*.astro.test.ts`) via `experimental_AstroContainer` (`Seo.astro`, `FaqAccordion.astro`, `ProductShowcaseGrid.astro`), asserting exact HTML, SEO meta, and Schema.org JSON-LD.
- Content service tests mock `getPageUrl` or `getSiteRoutes` cleanly.
- Tests verify ICU pluralization (`blog_read_time`) and ordinal rules (`position_ordinal`) across active locales.

---

## 3. Diagnostic & Troubleshooting Playbook

### Issue: `TypeError: Unknown file extension ".astro"`
* **Cause**: Dev server started before `npm install` or stale Vite module graph.
* **Fix**: Stop the dev server (`astro dev stop`) and restart it fresh.

### Issue: Dictionary Key Parity Failure in `audit:i18n`
* **Cause**: A key was added to `client/messages/en.json` (or `messages/core/en.json`) without matching other active locales.
* **Fix**: Use `npm run i18n:add` or `npm run i18n:add-batch`, which automatically write fallback placeholders into `client/messages/*.json`.

### Issue: Duplicate Route Collision in `getSiteRoutes()`
* **Cause**: Two content entries generated the same canonical pathname.
* **Fix**: Ensure frontmatter `slug` values are unique per locale.

### Issue: Build fails with `[ContentTypes] …`
* **Cause**: `content.types` in `app.config.json` or `client/config.json` names an unknown type, reuses a route base, disables `pages`, or claims a reserved base (`page`, `api`, `rss`, `pagefind`, a locale prefix, …).
* **Fix**: Run `npm run content:list` / `npm run doctor` for the message, then correct the `base`/`enabled` flag. Never delete the collection to work around it.

### Issue: A section disappeared from the site
* **Cause**: Its content type is disabled, or its index has `nav: false`.
* **Fix**: `npm run content:list` shows the state; `npm run content:enable <type>` restores routes, sitemap entries and navigation links. `npm run link:check` reports any hand-written MDX links that still point at the removed section.

### Issue: Missing Hero Artwork Build Failure
* **Cause**: An entry's `image:` frontmatter references a file that does not exist.
* **Fix**: Ensure the image exists under `src/assets/` (for example `src/assets/content/<collection>/<group>/<group>.png`), or run `npm run assets:generate`.
