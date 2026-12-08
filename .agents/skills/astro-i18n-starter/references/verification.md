# Verification, Testing & QA Protocol Reference

Documents the complete QA suite (`preflight`, Vitest, `ci-matrix.mjs`, Playwright, Lighthouse) and troubleshooting playbooks for the Astro v7 starter.

---

## 1. Complete QA Verification Suite

Run `npm run preflight` before commits/handoff, `npm run preflight:full` for browser/Lighthouse audits, or `node scripts/ci-matrix.mjs` for full 4-profile release verification:

| Step | Command | Purpose & Assertion |
| :--- | :--- | :--- |
| **0. Quick Loop** | `npm run check:quick` | Compiles Paraglide + `tsc --noEmit` + Vitest (`--no-isolate`). |
| **1. Lint** | `npm run lint` | `messages:compile` + `astro check` + strict `tsc --noEmit`. |
| **2. Test** | `npm test` | Vitest (`unit` + `astro` `AstroContainer`): ICU formatters, URL paths, `ui.navigation` slots, pagination, content loaders, `media.test.ts` (`computeWidths`, `HERO_MEDIA_PRESETS`, `pruneUnusedAstroRawAssets`), declarative schemas & filters, redirects + security headers (`redirects.test.ts`), CLI helpers (`site:apply`, `upstream:sync`, `dist-assets`, `blocks:catalog`, `ui-kit.test.ts` CLI & stdio MCP, `i18n:sync-keys`, `handoff:report`, `frontmatter`, `blueprints`), Persian search & Pagefind normalization, serverless API client & `lazy-hydrate`, cookies, desktop-only idle Lenis, reflow-batched navbar, ChronoTrig v6.2.0, `TopLoadingBar`, `theme.ts`, SEO/staging `robots.txt`, custom OG cards, Schema.org builders, `buttonClasses()`, `SITE_ICONS`, composable block contracts & zero-`data-trig` Hero enforcement (`blocks.test.ts`), `app.ts` / `client.ts` (`astro-config.test.ts`), and `AstroContainer` renders. |
| **3. Audit** | `npm run audit:i18n` | 6-stage check (`--quiet`, `--json`): (1) locale parity, (2) two-tier dictionary key/placeholder parity, (3) collection parity, (4) slug/route collisions + `src/assets/*` vs `public/*` whitelist, (5) unextracted text scanner, (6) RTL logical CSS guard. (Pair with `npm run ui-kit -- validate --mdx-file=...` for fast per-page JSX/prop/asset checks.) |
| **4. Sync & Catalog** | `npm run upstream:check`<br>`npm run content:sync -- --check`<br>`npm run blocks:catalog -- --check` | Validates 3-tier config merge, `client/locales.json`, hooks, `.pages.yml` + collection dirs, and up-to-date `docs/BLOCKS-API.md` (< 5 KB) & `docs-client/BLOCKS-REFERENCE.md`. |
| **5. Build** | `npm run build` | Compiles dictionaries → `audit:i18n` → `astro build` → prunes unused raw PNG/JPGs in `dist/_astro/` → writes `dist/_redirects`, `dist/_headers` (`X-Frame-Options: DENY` + `Content-Security-Policy-Report-Only`), Nginx/Apache snippets → Pagefind index (`scripts/index-pagefind.mjs`) → prints categorized `dist/` size report (`scripts/lib/dist-assets.mjs`). |
| **6. Smoke** | `npm run smoke` | Validates `dist/` (`--quiet`, `--json`): canonical, `hreflang`, OG cards, localized `site.name` (`llms.txt`, `site.webmanifest`), `src/assets/*` compliance, zero disallowed `public/*` images or `/...` `<img>` `src`s, Atom feeds, redirects & headers, Pagefind bundle, single `<h1>`, and zero `[TODO: ...]` or scaffold placeholder text. |
| **7. Knip** | `npm run knip` | Audits dead code, unused exports, and orphaned dependencies. |
| **8. CLI Sandbox** | `npm run verify:cli` | Clones starter to temp sandbox and tests CLI tools (`--preset=landing`, `site:init`, `--blueprint=catalog`, `site:reset`, `client:bootstrap`, `i18n:set-default`, `i18n:solo`, `starter:seed`, `upstream:check`, `content:enable|disable`, `doctor --json`, `doctor --handoff --json`, `content:status --json`, `link:check`). |
| **9. Doctor** | `npm run doctor`<br>`npm run doctor:handoff` | No-build check: Node engine, lockfile, 3-tier config, analytics IDs & GDPR consent, OG/commercial Persian fonts, starter banner/placeholder copy, staging `noindex`, unregistered custom heroes missing from `CLIENT_HERO_BLOCKS`, `public/*` whitelist & `/downloads/*` references (`download-links.mjs`), broken images, `SITE_URL`, and Paraglide freshness. `--handoff` (`--strict`) promotes warnings to errors. |
| **10. Links** | `npm run link:check` | Crawls `dist/` (`--quiet`, `--json`, `--dir=...`, `--limit=...`) checking every internal `href`, `src`, `poster`, `srcset`, `/downloads/*` (`download-links.mjs`), non-wildcard redirect target, and `#fragment` target `id`/`name`. |
| **11. Browser QA** | `npm run qa:browser` | Playwright Chromium (`--quick` for fast home LTR/RTL light; `--strict` / `--require-browser` to fail if Chromium missing instead of non-fatal skip unless `QA_DISABLE_BROWSER_FALLBACK=1`) across mobile/desktop & light/dark: zero console/page errors, zero horizontal overflow, header/banner clearance, non-overlapping `QuickContactWidget` vs `CookieConsent`, **CLS `<= 0.05`**, **tracked `/_astro/*.js` `<= 180 KB`**, single `<h1>`/`alt`, zero critical/serious `@axe-core/playwright` violations, plus Search modal (incl. `Escape` close with text), Mobile Drawer, `QuickContactWidget`, and gallery lightbox checks. |
| **12. Lighthouse** | `npm run qa:lighthouse` | Headless Chrome Lighthouse over `dist/` asserting defaults: **Performance `>= 90`**, **Accessibility `>= 95`**, **Best Practices `>= 95`**, **SEO `>= 95`**, **CLS `<= 0.05`** (overridable via `QA_LH_PERFORMANCE`, `QA_LH_ACCESSIBILITY`, `QA_LH_BEST_PRACTICES`, `QA_LH_SEO`, `QA_CLS_BUDGET`). |
| **13. Release CI Matrix** | `node scripts/ci-matrix.mjs` | Runs all 6 lifecycle stages (`audit:i18n`, `lint`, `vitest run --no-isolate`, `build`, `smoke`, `link:check`) in isolated sandboxes across 4 profiles: `default-en-fa` (`en+fa`), `multi-de-en-fr-es-ar` (no `fa`, `editorial`/`outfit` italic+opsz, standalone `ar`), `solo-de` (LTR solo), and `solo-fa` (RTL solo). Supports `--profile=<name>|all`, `--in-place`, `--json`. |

> **Motion & DOM Guardrails**: `blocks.test.ts` enforces pure-CSS hero motion (`.hero-enter-lcp` / `.hero-enter`, zero `data-trig` / `data-hero-immediate`); `chronotrig.test.ts`, `lenis.test.ts`, `navbar.test.ts`, and `lazy-hydrate` guard against `blur-2xl`/`blur-3xl` glows, global scroll listeners in `UiProgress`, eager mobile Lenis, unbatched DOM reads+writes in `navbar.ts`, un-gated parallax reads, `< 700` live homepage DOM nodes, and off-fold lazy form/search/modal hydration.

---

## 2. Testing Invariants & Mocking (`vitest.config.ts`)

Vitest splits tests cleanly into two workspace projects:
- **`unit` project**: Fast Node tests (`*.test.ts`, excluding `*.astro.test.ts`) aliasing `astro:content` → `src/test/astro-content-mock.ts` and `astro:schema`. Pure config/schema/filter helpers stay Astro-free (`schema-config.ts`, `collection-filters.ts`, `catalog-utils.ts`) so Vitest and Node CLI scripts share them directly.
- **`astro` project**: Uses `getViteConfig` from `astro/config` to render real `.astro` components (`src/**/*.astro.test.ts`) via `experimental_AstroContainer`, asserting exact HTML, SEO meta, and JSON-LD.
- Content tests mock `getPageUrl` / `getSiteRoutes` cleanly and verify ICU plurals (`blog_read_time`) and ordinals (`position_ordinal`).

---

## 3. Diagnostic & Troubleshooting Playbook

- **`TypeError: Unknown file extension ".astro"`**: Dev server started before `npm install` or stale Vite graph → stop & restart `npm run dev`.
- **Dictionary parity failure in `audit:i18n`**: Key added to one locale without others → use `npm run i18n:add`, `npm run i18n:add-batch`, or `npm run i18n:sync-keys`.
- **Duplicate route collision in `getSiteRoutes()`**: Two entries generate the same pathname → give every entry a unique localized `slug`.
- **Build fails with `[ContentTypes] ...`**: `content.types` names an unknown key, disables `pages`, shares a `base`, or claims a reserved route (`page`, `api`, `rss`, `pagefind`, locale prefix) → inspect with `npm run content:list` / `npm run doctor`.
- **A section disappeared from the site**: Collection `enabled: false` or `nav: false` → inspect with `npm run content:list` and restore via `npm run content:enable <type>`.
- **Missing Hero artwork error**: Entry `image:` points to a missing path → ensure the file exists under `src/assets/` (e.g. `src/assets/content/<collection>/<group>/<group>.png`) or run `npm run assets:generate`.
