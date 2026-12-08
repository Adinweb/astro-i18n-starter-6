# AGENTS.md — Starter Template Engineering Manual

> **Scope:** Developing, maintaining & testing this Astro v7 SSG Multilingual (RTL/LTR) starter template (`Tailwind v4`, `Paraglide JS`, `ChronoTrig v6.2.0`).
> **Building a client website?** Switch root docs & skills with `npm run mode:client -- --dry-run` → `npm run mode:client -- --yes` (sources `/docs-client`). Always keep upstream PRs/commits in `template-dev` mode (`npm run mode:status`).

---

## 1. Prime Directive & 10 Non-Negotiable Core Contracts

1. **SSOT & Three-Tier Separation**:
   - **Core (`src/`, `app.config.json`, `messages/core/`, `scripts/`)**, **Client (`client/`)**, **Demo (`starter-kit/`)**. Keep all client overrides extensible through `client/` and guarded by `npm run upstream:check`.
   - Locales: `client/locales.json` → `src/i18n/locales.ts`. Formatting: `src/i18n/format.ts`. Paths: `src/i18n/paths.ts` (`localizeHref`, `localeHref`, `stripLocale`).
   - Config & Collections: `app.config.json` ← `client/config.json` ← `client/cms.json` (`sanitizeCmsConfig`/`mergeLayeredConfig`) flow through `src/libs/config/app.ts`; `src/content.config.ts` builds Zod schemas via `buildConfiguredCollectionSchema()` + `client/content.ts`. Never delete collections to hide sections (`npm run content:disable <type>`). Keep `.pages.yml` synced via `npm run content:sync`.
   - **Browser Bundle Guard**: Client scripts MUST import `src/libs/config/client.ts` + zero-import `src/libs/config/defaults.ts` instead of `app.ts` (prevents bundling Zod ~93 KB into client JS).
   - Navigation, Layout & Block Hooks: `ui.navigation` merges with `client/navigation.ts` in `src/libs/config/navigation.ts`. Support `client/LayoutHooks.astro`, `client/CollectionHooks.astro`, `CLIENT_LAYOUT_TEMPLATES` (`src/components/chrome/`), `CLIENT_BLOCKS`/`CLIENT_HERO_BLOCKS` (`client/blocks/index.ts`), `SiteTopBanner`, `ui.navbar` (`ResizeObserver`), `QuickContactWidget`, and `<CollectionBrowser />`.
   - Pure SSG APIs & Search: Never add SSR routes or backend servers. Forms (`src/libs/api/client.ts` + `form-dom.ts`) wire `ContactForm`, `NewsletterBanner`, `AuthFormCard`, `LandingHeroSplit`, `HeroInteractivePrompt`, and any custom forms (`submitExternalForm()`, `resolveConfiguredFormEndpoint()`) through SSOT `API_CONFIG`/`CLIENT_API_CONFIG` (`defaults.ts` + `PUBLIC_API_PROVIDER|PUBLIC_*`) supporting `custom|web3forms|formspree|basin|webhook`, `endpoints.<key>`, `redirects.<key>`, `requirePrivacyConsent`, Turnstile, and `site.contactEmail` `mailto:` fallback. `AnalyticsScripts.astro` is consent-gated (`CookieConsent.astro`). Search uses `scripts/index-pagefind.mjs` + `src/libs/search/persian.ts`.
   - Two-Tier i18n & Icons: Merge `messages/core/*.json` + `client/messages/*.json` → `@/paraglide/messages`. Core icons (`69`) live in `src/libs/ui/icons.ts` + `src/libs/ui/icon-sprite.ts` + `src/pages/icons.svg.ts` + `Icon.astro` using Tabler SVG sprite (`<use href="/icons.svg?v=...#tabler-..." />`) with `currentColor` light/dark support (never barrel-import `@tabler/icons-astro`!); clone `<template data-icon-template>` in JS; never embed raw `<svg>`.
2. **Lean Router Dispatcher**: Never create `src/pages/[lang].astro` or `[slug].astro`. All dynamic routes flow through `src/pages/[...path].astro` → `src/views/`. `/api/*.json` routes are static build-time catalogs only.
3. **Prefix-less Default Locale**: `DEFAULT_LOCALE` has **no prefix** (`/`, `/about/`); secondary locales use prefixes (`/fa/درباره-ما/`). Never hardcode `/en/` or `/fa/`.
4. **RTL-Native Discipline**: Use CSS logical classes ONLY (`ms-`, `me-`, `ps-`, `pe-`, `start-*`, `end-*`, `text-start`, `text-end`, `border-s-*`, `border-e-*`, `rounded-s-*`) and mirror horizontal gradients (`bg-linear-to-r rtl:bg-linear-l`, `print:bg-none print:text-fg`). Keep `<pre>`/`<code>`/`.math` LTR (`prose.css`).
5. **Untouchable Generated Code**: Never hand-edit `src/paraglide/` or `.paraglide-work/`. Edit `messages/core/*.json` or `client/messages/*.json` and run `npm run messages:compile`.
6. **Static Language Switching**: Always use `window.location.assign(target)` across locales so `<html lang dir>` and font stacks swap cleanly.
7. **Idempotent Client Scripts**: Guard `astro:page-load` DOM listeners with `if (el.dataset.bound === 'true') return; el.dataset.bound = 'true';` and clean up observers/Embla on `astro:before-swap`.
8. **Render-Time Message Invocation**: Call `m.<key>({}, { locale })` inside template/render execution — never at module top level.
9. **Visual System & Page Composition**:
   - Semantic OKLCH tokens (`primary`, `secondary`, `accent`, `neutral`, `info`, `success`, `warning`, `error` — zero hardcoded hex in components), `.layout-container` (`1280px`), `.glass-*`, `.cta`, `.btn-secondary`, and `.chip` live in `src/styles/global.css`. Always use `<Button>` (`buttonClasses()`) and `<IconButton>`.
   - `pages` default to `hero: 'none'`, `container: 'canvas'` (also supports `minimal`/`default`/`split` heroes, `heroBackground` `image-blur|image|backdrop|geometric|none`, `heroBackdrop`, `heroSurface`, `heroOverlay`, `heroIcon`, `contained`/`prose` containers, `flushTop`, `template`, and `sections: [{ block, props }]` / `ui.homeSections` via `src/components/core/SectionComposer.astro`). Collection top sections configure `content.types.<key>.hero.{index,entry}` (`resolveViewHeroConfig()` in `src/libs/ui/hero.ts`); reusable 11-mode `<BackdropLayer>` (`backdrop`) is shared across all 34 section blocks, `PageSection`, `PageHero`, and `PageHeader`. Never use MDX `layout:`. Every page must emit **exactly one `<h1>`**.
10. **ChronoTrig v6.2.0, Lenis, Runtime Perf & Security Headers**:
    - **Heroes stay pure-CSS (zero `data-trig`)**: Above-the-fold Hero blocks, `PageHero`, `PageHeader`, `HeroHeadline`, and `HeroCopy` MUST NOT use `data-trig`, `data-trig-stagger`, or `data-hero-immediate` (`blocks.test.ts` guards this). Use `.hero-enter-lcp` (keeps `opacity: 1` for `<h1>`/lead copy/hero media + `<link rel="preload" as="image">` via `HERO_MEDIA_PRESETS`), `.hero-enter`, `.hero-delay-100..250`, and `<UiProgress immediate />`.
    - Scope below-the-fold reveals under `.js [data-trig]` with `data-trig-once="true"`, logical `data-trig-direction="start|end"`, and additive `.trig-delay-*` (never `data-trig-delay`). Put `data-trig-stagger data-trig-once="true"` on parent grids and hover `transition` classes on inner child wrappers (never `[data-trig]` roots). `PageSection` defaults `contentAuto = true` (`.content-auto`, skipping `bleed`/first non-hero bands); pass `contentAuto={false}` on `ParallaxSection` and add `content-auto` to chrome footers.
    - Dynamic appends call `refreshChronoTrig()`; filter visibility changes call `replayStaggerGrid(grid)` from `@/scripts/chronotrig` (`data-trig-root-margin="0px"` below tall heroes) — never on initial render or mounted tab switches (`SwipeableTabs`, `FeatureTabsSection`).
    - `ui.motion` (`smoothScroll: false` default) drives `<html style>` CSS vars; `resolveMotion()` sets `html[data-motion]`. ChronoTrig initializes on `requestIdleCallback`, Lenis gates to desktop (`min-width: 768px`) on idle (`setExternalScroll(true)` + `sync()`), `astro.config.mjs` keeps `prefetch: false`, `navbar.ts` batches Phase 1 reads before Phase 2 root CSS var writes, heavy closed modals inflate lazily via `<template>` (`CookieConsent`, `< 700` live homepage nodes), and `deploy-headers.mjs` / `public/_headers` emit `X-Frame-Options: DENY` + `Content-Security-Policy-Report-Only`. Keep `overflow-x: clip` for pins/timelines, `data-lenis-prevent` on scrollable modals, `.hero-glow-*` instead of `blur-2xl`/`blur-3xl`, `loading="lazy"` below the fold, and `IntersectionObserver` + `data-motion="reduced"` gating on continuous motion.

---

## 2. Essential Commands (Core & Tooling Loop)

| Command | Purpose |
| :--- | :--- |
| `npm run check:quick` | Fast loop: `messages:compile` + `tsc --noEmit` + Vitest (`--no-isolate`) |
| `npm run lint` / `test` / `knip` | Full Astro+TS check / Vitest suite / unused exports audit |
| `npm run ui-kit -- <list\|search\|get\|docs\|inspect\|example>` | Low-token AI component discovery CLI (`--json`) & stdio MCP (`npm run ui-kit:mcp`) |
| `npm run blocks:catalog` | Regenerate `docs/BLOCKS-API.md` (< 5 KB) & `docs-client/BLOCKS-REFERENCE.md` (`--check`, `--json`) |
| `npm run mode:client` / `mode:template` / `mode:status` | Switch root docs & skills between `template-dev` and `client` (`/docs-client`) |
| `npm run audit:i18n` / `upstream:check\|diff\|sync` / `content:sync -- --check` | 6-stage i18n parity, 3-tier contract/sync & `.pages.yml` sync checks |
| `npm run doctor` / `doctor:handoff` / `handoff:report` | No-build workspace health, strict delivery gate & `HANDOFF-REPORT.md` |
| `npm run build` / `smoke` / `link:check` | Production SSG build + Pagefind / `dist/` HTML & SEO smoke / internal link crawl |
| `npm run qa:browser` / `qa:lighthouse` / `verify:cli` | Playwright CLS/WCAG QA / Lighthouse audit / isolated sandbox CLI E2E suite |
| `npm run preflight` / `preflight:full` | Complete core & delivery verification bundle |
| `npm run site:apply` / `site:init` / `site:reset` / `starter:seed` | Provisioning, branding, clean reset & optional `starter-kit/` demo seeding |
| `npm run new:page\|post` / `remove:page\|post` / `content:*` / `i18n:*` | Content & locale scaffolding/lifecycle (`--quiet`/`--json` supported on audits) |

---

## 3. Forbidden Anti-Patterns (Zero Tolerance)

| ❌ Forbidden | ✅ Use Instead |
| :--- | :--- |
| Hardcoded `/en/...` or `/fa/...`, or `/projects/...` | `localizeHref()`, `getPageUrl()`, `getContentTypeIndexHref()` |
| Deleting collection to hide section | `npm run content:disable <type>` |
| Physical CSS (`ml-*`, `pr-*`, `left-*`, `text-left`) or one-way `bg-linear-to-r` | Logical (`ms-*`, `pe-*`, `start-*`, `text-start`) & `rtl:bg-linear-l` |
| Hand-editing `src/paraglide/` or `.paraglide-work/`, or top-level `m.*()` | Edit `messages/core/*.json` or `client/messages/*.json`, compile, call inside render |
| Importing `app.ts` in browser scripts | Import `src/libs/config/client.ts` |
| `src/pages/[lang]/...` dynamic files, `layout:` in MDX, multiple `<h1>`s | `src/pages/[...path].astro` dispatcher, `container:` / `sections:`, single `<h1>` |
| Raw `<svg>`/`<path>`, barrel `@tabler/icons-astro` import, raw `<button><Icon>` | `<Icon>` (SVG sprite `/icons.svg`), `CLIENT_ICONS` / `client/ClientIcons.astro`, `<IconButton>` / `<Button>`, `<template data-icon-template>` |
| `navigate()` for language switch, unbound `astro:page-load` listeners | `window.location.assign(target)`, `el.dataset.bound = 'true'` guard |
| `display: none` / `opacity-0` reveals, `data-trig-delay`, `overflow-x: hidden` pins | `.js [data-trig]` (below fold), `.trig-delay-*`, `overflow-x: clip`, `data-lenis-prevent` |
| `data-trig` / `data-hero-immediate` in Hero blocks | Pure CSS `.hero-enter-lcp` / `.hero-enter` / `.hero-delay-*` + `<UiProgress immediate />` |
| Filter `hidden` without replay, `blur-2xl`/`blur-3xl`, eager below-fold `<Image>` | `replayStaggerGrid(grid)` (never on initial render/tabs), `.hero-glow-*`, `loading="lazy"`, `.content-auto` |

---

## 4. Deep References

- **Component & Props API (< 5 KB)**: `docs/BLOCKS-API.md`
- **Client-Build Kit (Swappable via `npm run mode:client`)**: `docs-client/` (`AGENTS.md`, `BLOCKS-REFERENCE.md`, `GUIDE-FA.md`, `skills/client-site-builder/`)
- **Directory Map & Playbooks**: `docs/PLAYBOOKS.md`
- **Template-Dev Skill Modules**: `.agents/skills/astro-i18n-starter/references/{cli-automation,navigation,content-and-routing,rtl-styling,scroll-and-motion,verification}.md`
- **Human & Historical Docs (non-agent)**: `docs-human/` (`GUIDE-FA.md`, `GUIDE-HOMEPAGE-FA.md`, `CONTENT-TYPES-FA.md`, `STUDIO-GUIDE-FA.md`, `ChronoTrig-GUIDE.en.md`, `TEMPLATE-AUDIT-FA.md`, `PRD.md`, `SPIKE_RESULTS.md`)
