# AGENTS.md — Client Website Build Manual

> **Scope:** Build & ship a client website on Astro v7 SSG (Multilingual RTL/LTR, Tailwind v4, Paraglide JS).
> **Strict Read/Write Boundary:** Edit ONLY `client/`, `src/content/`, `src/assets/`, `public/`, and `.env`. **NEVER read, search, or edit locked UI/core layers** (`src/components/{ui,core,chrome,blocks}/`, `src/layouts/`, `src/views/`, `src/pages/`, `src/libs/`, `src/styles/`, `src/i18n/`, `src/scripts/`, `src/paraglide/`, `src/content.config.ts`, `app.config.json`, `astro.config.mjs`, `messages/core/`, `scripts/`). Query components, props, and options via `ui-kit` CLI/MCP (`npm run ui-kit -- ...`), `docs/BLOCKS-REFERENCE.md`, and `.agents/skills/client-site-builder/`.

---

## 1. Client Customization Ladder (Design in `client/`, Never Edit Core/UI)

| Need | Edit / Run |
| :--- | :--- |
| **Reset starter demo** | `npm run site:reset -- --clean-starter --yes` (`--keep-client-code` keeps `client/blocks/`, `templates/`, `content.ts`, `icons.ts`; add `--clean-uploads --clean-messages` for a blank slate) |
| **Brand, palette, fonts, logos, SEO, analytics, motion, banner, navbar** | Sparse JSON in `client/config.json` (`brand.preset`, `primaryColor`, `accentColor`, `defaultTheme`, `ui.surfaceStyle`) + `client/locales.json` (`typography`) + `client/styles.css` |
| **Menus, header/drawer/footer/legal & CTA** | `ui.navigation` & `ui.ctaPage` in `client/config.json`, or `client/navigation.ts` |
| **Default header / drawer / footer override** | Export `CLIENT_LAYOUT_TEMPLATES: { header, mobileDrawer, footer }` in `client/templates/index.ts` (`references/page-composition.md`) |
| **Home page, default & custom page layouts** | `ui.homeSections`, clean import-free MDX JSX / `sections:` (`ui-kit` CLI/MCP or `docs/BLOCKS-REFERENCE.md`), or `CLIENT_PAGE_TEMPLATES` (`default`, `home`, `<name>`) |
| **Top hero & backdrops of pages/collections** | `content.types.<key>.hero.{index,entry}` (`mode`, `background` incl. `"geometric"`, `backdrop`, `surface`, `overlay`, `image`, `icon`) or entry frontmatter `hero*` |
| **Custom or overridden section blocks** | `npm run block:override -- <BlockName>` or `client/blocks/index.ts` (`CLIENT_BLOCKS` / `CLIENT_HERO_BLOCKS`); sync updates via `upstream:diff` & `upstream:sync` |
| **Custom collections, fields, filters & views** | `content.types.<key>` in `client/config.json` → `npm run content:sync` → `npm run content:new`; optional `client/content.ts` & `CLIENT_COLLECTION_TEMPLATES` |
| **Layout or post/collection slot injections** | `client/LayoutHooks.astro` & `client/CollectionHooks.astro` |
| **UI strings, locales & calendars** | `i18n:sync-keys`, `i18n:add-batch` (`client/messages/*.json`); `i18n:add-lang`, `i18n:set-default`, `ui.showLanguageSwitcher: false` (`client/locales.json`) |
| **Custom CSS, light/dark surfaces, Persian `@font-face` & icons** | `client/styles.css`; register Tabler slugs in `client/icons.ts` (`CLIENT_ICONS` → `/icons.svg` sprite) or custom SVGs in `client/ClientIcons.astro` |

---

## 2. Capability-First Hierarchy (Do Not Reinvent Template Features)

Resolve client needs in strict order: **1) Config First (`client/config.json` / `site:apply`)** → **2) Built-In Blocks & Primitives (`ui-kit` CLI/MCP or `docs/BLOCKS-REFERENCE.md`)** → **3) `client/` Extensions (`client/blocks/`, `client/templates/`, `client/styles.css`)**. **NEVER install external UI, animation, slider, form, i18n, or date/calendar packages**:

- **Design, Theme & Backdrops**: Configure `brand.preset` or `brand.primaryColor`/`accentColor` (OKLCH + WCAG `*-fg` derived automatically), `brand.defaultTheme`, `metadata.<loc>.typography` (`DEV_ALL_FONTS=true` previews all fonts in dev; `bunfig.toml` uses `linker = "hoisted"`), `brand.logo.byLocale`, and `npm run assets:generate -- --brand-only`. Override `--theme-*` vars in `client/styles.css`. All `34` section blocks, `<PageSection>`, `<PageHero>`, `<PageHeader>`, and `<BackdropLayer>` share 11 OKLCH `backdrop` presets. Compose with semantic tokens (`bg-bg`, `bg-surface`, `text-fg`, `text-primary`, `border-border`), `.layout-container`, `.glass-surface`, `<Button>`, `<IconButton>`, and `<Icon>` (`block:adapt` converts HTML/JSX snippets).
- **Motion & Scroll (`ui.motion` + ChronoTrig v6.2.0 + Lenis)**: Tune via `ui.motionPreset` / `ui.motion` (`smoothScroll: false` default) and built-in motion blocks before custom JS. Above-the-fold Heroes use pure CSS `.hero-enter-lcp` / `.hero-enter` (zero `data-trig`); below the fold use `data-trig data-trig-once="true"`, `data-trig-direction="start|end"`, `.trig-delay-*`, `.trig-duration-*`, `.trig-ease-*`. Lenis auto-gates to desktop (`min-width: 768px`) on idle when enabled.
- **i18n, Calendars & RTL**: Store copy in `client/messages/<locale>.json` (`m.<key>({}, { locale })` inside render), route links via `localizeHref`/`localeHref` or `getPageUrl`/`getContentTypeIndexHref` (clean MDX auto-localizes internal link props and injects `locale` — omit redundant `locale="..."` props), and format dates/numbers/years via `@/i18n/format` (`formatDate`, `formatDateTime`, `formatNumber`, `formatYear`).

---

## 3. Non-Negotiable Client Rules

1. **Never Read Core Files**: Never inspect `src/components/`, `src/layouts/`, `src/views/`, `src/libs/`, or `scripts/`. Query components via **`ui-kit` CLI / MCP** (`npm run ui-kit -- list|search|get|docs|inspect|example`) or read `docs/BLOCKS-REFERENCE.md` and `.agents/skills/client-site-builder/references/page-composition.md`.
2. **Pure SSG (Zero Backend)**: Never add SSR routes. Forms (`ContactForm`, `NewsletterBanner`, `AuthFormCard`, Hero inline forms — lazily hydrated when scrolled near/focused) use `api` config + `.env` or fall back to `site.contactEmail` `mailto:`.
3. **Prefix-less Default Locale**: Default locale has no URL prefix (`/`, `/about/`); secondary locales are prefixed (`/fa/درباره-ما/`). Never hardcode `/en/` or `/fa/`.
4. **RTL-Native Logical CSS**: Use logical Tailwind utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s-*`, `rounded-s-*`) and mirror horizontal gradients (`bg-linear-to-r rtl:bg-linear-l`). Keep `<pre>`/`<code>` LTR and wrap inline ASCII tokens in `<bdi dir="ltr">`.
5. **Single `<h1>`, LCP Motion, Perf & Payload Budgets**: One `<h1>` per page. Never put `data-trig` in Hero blocks (use `.hero-enter-lcp` + `.hero-enter` + `<UiProgress immediate />`). Below fold: `data-trig-once="true"`, `.trig-delay-*` (never `data-trig-delay`), hover transitions on inner wrappers, `content-auto` on footers, `loading="lazy"`, `overflow-x: clip`, `.hero-glow-*` (never `blur-2xl`/`blur-3xl`), `< 700` live homepage DOM nodes (inflate closed dialogs lazily via `<template>`), **`<= 180 KB` tracked `/_astro/*.js`**, read-before-write batching, and CSP/frame compatibility (`X-Frame-Options: DENY`, `Content-Security-Policy-Report-Only`).
6. **Strict `src/assets/*` Media & Idempotent Scripts**: Call `m.<key>({}, { locale })` inside render. Keep all content/logo/OG (`src/assets/og-default.png`) artwork in `src/assets/` (`public/` allows ONLY `favicon.*`, `apple-touch-icon.png`, `icon-*.png`, `_headers`, fonts, `/downloads/*`). Guard `astro:page-load` with `dataset.bound` and switch locales via `window.location.assign(target)`.

---

## 4. Commands & References

- **Component Discovery (`ui-kit` CLI / MCP)**: `ui-kit list|search|get|docs|inspect|example|options|validate` (`npm run ui-kit -- ... --json` · `npm run ui-kit:mcp`)
- **Provision**: `site:reset -- --clean-starter --yes` · `site:apply -- --spec=site-spec.json [--dry-run]` · `client:bootstrap` · `site:init` · `studio` (`/__studio/`)
- **Content & i18n**: `new:page` · `new:post` · `content:new` · `content:sync` · `content:enable|disable` · `block:adapt` · `block:override` · `upstream:diff` · `upstream:sync` · `i18n:extract` · `i18n:sync-keys` · `i18n:add-batch` · `i18n:set-default` · `i18n:add-lang|remove-lang|solo`
- **Verify & Ship**: `check:client` · `check:quick` · `upstream:check` · `content:sync -- --check` · `audit:i18n -- --quiet` · `doctor:handoff` · `handoff:report` · `build` · `smoke -- --quiet` · `link:check -- --quiet` · `qa:browser` · `qa:lighthouse`
- **References**: `ui-kit` CLI/MCP (preferred) · `docs/BLOCKS-REFERENCE.md` (blocks & props) · `.agents/skills/client-site-builder/SKILL.md` (workflow & references) · `docs/GUIDE-FA.md` (human Persian guide)
