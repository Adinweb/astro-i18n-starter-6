# AGENTS.md — Client Website Build Manual

> **Scope:** Build & ship a client website on Astro v7 SSG (Multilingual RTL/LTR, Tailwind v4, Paraglide JS).
> **Strict Read/Write Boundary:** Edit ONLY `client/`, `src/content/`, `src/assets/`, `public/`, and `.env`. **NEVER read, search, or edit locked UI/core layers** (`src/components/{ui,core,chrome,blocks}/`, `src/layouts/`, `src/views/`, `src/pages/`, `src/libs/`, `src/styles/`, `src/i18n/`, `src/scripts/`, `src/paraglide/`, `src/content.config.ts`, `app.config.json`, `astro.config.mjs`, `messages/core/`, `scripts/`). Everything you need is in `docs/BLOCKS-REFERENCE.md` and `.agents/skills/client-site-builder/`.

---

## 1. Client Customization Ladder (Design in `client/`, Never Edit Core/UI)

| Need | Edit / Run |
| :--- | :--- |
| **Reset starter demo** | `npm run site:reset -- --clean-starter --yes` (`--keep-client-code` preserves `client/blocks/`, `client/templates/`, `content.ts`, `icons.ts`; add `--clean-uploads --clean-messages` for a blank slate) |
| **Brand, theme, palette, fonts, logos (`byLocale`, `adaptiveDarkBacking`), SEO, analytics, motion, banner, navbar** | Sparse JSON in `client/config.json` (`brand.preset`, `primaryColor`, `accentColor`, `defaultTheme`, `fontPreset`, `rtlFontPreset`, `ui.surfaceStyle`) + `:root`/`:root[data-theme='dark']` in `client/styles.css` |
| **Menus, header/drawer/footer/legal & CTA** | `ui.navigation` & `ui.ctaPage` in `client/config.json`, or `client/navigation.ts` |
| **Default header / drawer / footer design override** | Export `CLIENT_LAYOUT_TEMPLATES: { header, mobileDrawer, footer }` in `client/templates/index.ts` (see `references/page-composition.md`) |
| **Home page, default page template & custom page layouts** | `ui.homeSections` (`client/config.json`), MDX `sections:` (`docs/BLOCKS-REFERENCE.md`, with `surface`, `flat`, & `backdrop` presets), or `CLIENT_PAGE_TEMPLATES` (`default`, `home`, `<name>`) in `client/templates/index.ts` |
| **Top hero & backdrops of pages/collections** | `content.types.<key>.hero.{index,entry}` (`mode: "default"\|"minimal"\|"split"\|"none"`, `background` incl. `"geometric"`, `backdrop`, `surface`, `overlay`, `image`, `icon`) in `client/config.json`, or entry frontmatter `hero`, `heroBackground`, `heroBackdrop`, `heroSurface`, `heroOverlay` |
| **Custom or overridden section blocks** | Run `npm run block:override -- <BlockName>` or author `.astro` blocks in `client/blocks/`, registered in `client/blocks/index.ts` (`CLIENT_BLOCKS` / `CLIENT_HERO_BLOCKS`); track updates via `npm run upstream:diff` |
| **Custom collections, fields, filters & views** | `content.types.<key>` in `client/config.json` (incl. `fields[].{group, groupLabels, icon, highlight}` dashboard cards) → `npm run content:sync` → `npm run content:new`; optional `client/content.ts` & `CLIENT_COLLECTION_TEMPLATES` |
| **Shared layout or post/collection slot injections** | `client/LayoutHooks.astro` & `client/CollectionHooks.astro` |
| **UI strings, locales & calendars** | `npm run i18n:sync-keys`, `npm run i18n:add-batch` (`client/messages/*.json`); `i18n:add-lang`, `i18n:set-default`, `ui.showLanguageSwitcher: false` (`client/locales.json`) |
| **Custom CSS, light/dark surfaces, Persian `@font-face` & extra icons** | `client/styles.css`; register Tabler slugs in `client/icons.ts` (`CLIENT_ICONS`, bundled into `/icons.svg` sprite) or custom SVGs in `client/ClientIcons.astro` |

---

## 2. Capability-First Hierarchy (Do Not Reinvent Template Features)

Always resolve client requirements in strict order: **1) Config First (`client/config.json` / `site:apply`)** → **2) Built-In Blocks & Primitives (`docs/BLOCKS-REFERENCE.md`)** → **3) `client/` Extensions (`client/blocks/`, `client/templates/`, `client/styles.css`)**. **NEVER install external UI, animation, slider, form, i18n, or date/calendar packages** (e.g. GSAP, AOS, Swiper, i18next, moment/jalali-moment):

- **Design, Theme, Backdrops & Tokens**: Configure palette (`brand.preset` or `brand.primaryColor`/`accentColor` — OKLCH + WCAG `*-fg` derived automatically), `brand.defaultTheme`, `brand.fontPreset`/`rtlFontPreset`, `brand.logo.byLocale`, and `npm run assets:generate -- --brand-only` first; override `:root` and `:root[data-theme='dark']` surfaces (`--theme-bg`, `--theme-surface`, `--theme-fg`, `--theme-border`, `--theme-glass`, etc.) in `client/styles.css` as needed (defaults never override your CSS). All 29 built-in section blocks, `<PageSection>`, `<PageHero>`, `<PageHeader>`, and `<BackdropLayer>` share 11 reusable OKLCH `backdrop` presets (`glow`, `grid`, `dots`, `orbital`, `wash`, `noise`, `net`, `aurora`, `stripes`, `spotlight`, `none`). Compose custom markup strictly with semantic tokens (`bg-bg`, `bg-surface`, `text-fg`, `text-primary`, `border-border`), `.layout-container`, `.glass-surface`, `<Button>`, `<IconButton>`, and `<Icon>` (run `npm run block:adapt -- --file=...` if porting HTML/JSX snippets). Never hardcode hex colors inside components or paste raw `<svg>`.
- **Animation & Scroll (`ui.motion` + ChronoTrig v6.2.0 + Lenis)**: Tune timing, distance, easing, stagger step, mobile mode, and Lenis smooth scroll via `ui.motion` in `client/config.json`. Prefer built-in motion blocks (`parallaxImage` Heroes, `ParallaxSection`, `CarouselSection`, `FeatureTabsSection`, `BentoGrid`, `TestimonialMarquee`) before writing custom JS. Above-the-fold Hero sections use pure-CSS `.hero-enter-lcp` / `.hero-enter` / `.hero-delay-*` (zero `data-trig` at LCP); below the fold in `client/blocks/` or `client/templates/`, use ChronoTrig attributes (`data-trig`, `data-trig-stagger`, `data-trig-once="true"`, `data-trig-direction="start|end"`, `.trig-delay-*`, `.trig-duration-*`, `.trig-ease-*`). Lenis smooth scroll auto-gates to desktop (`min-width: 768px`) on idle (`requestIdleCallback`) with zero mobile bundle/listener cost — see `references/page-composition.md`.
- **i18n, Calendars & RTL**: Store copy in `client/messages/<locale>.json` (`m.<key>({}, { locale })` inside render), route links via `localizeHref`/`localeHref` (`@/i18n/paths`) or `getPageUrl`/`getContentTypeIndexHref`, and format ALL dates/numbers/years via `@/i18n/format` (`formatDate`, `formatDateTime`, `formatNumber`, `formatYear` — honors `client/locales.json` `calendar`: `persian` Jalali, `islamic`, `islamic-umalqura`, `gregorian`). Run `npm run i18n:extract` to move inline strings into Paraglide keys.

---

## 3. Non-Negotiable Client Rules

1. **Never Read Core Files**: Do not inspect `src/components/`, `src/layouts/`, `src/views/`, `src/libs/`, or `scripts/` — read `docs/BLOCKS-REFERENCE.md` and `.agents/skills/client-site-builder/references/page-composition.md` for all block props, header/footer contracts, and page template APIs.
2. **Pure SSG (Zero Backend)**: Never add SSR routes or custom route files. Forms (`ContactForm`, `NewsletterBanner`, `AuthFormCard`, Hero inline forms) use `api` config in `client/config.json` + `.env` (`provider`: `custom|web3forms|formspree|basin|webhook`, `endpoints.<key>`, `redirects.<key>`, `requirePrivacyConsent`, Turnstile) or fall back to `site.contactEmail` `mailto:`.
3. **Prefix-less Default Locale**: Default locale (`client/locales.json`) has no URL prefix (`/`, `/about/`); secondary locales are prefixed (`/fa/درباره-ما/`). Never hardcode `/en/` or `/fa/` in links or templates.
4. **RTL-Native Logical CSS**: Use logical Tailwind classes only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s-*`, `rounded-s-*`) and mirror horizontal gradients (`bg-linear-to-r rtl:bg-linear-l`). Keep `<pre>`/`<code>` LTR and wrap inline ASCII tokens in `<bdi dir="ltr">`.
5. **Single `<h1>`, LCP Hero Motion, Performance & DOM Budget**: Every page emits **exactly one `<h1>`** (the first Hero block in `sections:` or `CLIENT_HERO_BLOCKS` becomes `<h1>` automatically). **Never** put `data-trig` or `data-trig-stagger` in above-the-fold Hero components — use `.hero-enter-lcp` (keeps `opacity: 1` for `h1`/lead copy), `.hero-enter`, `.hero-delay-100..250`, and `<UiProgress immediate />`. Below the fold, add `data-trig-once="true"` on custom `[data-trig]`/`[data-trig-stagger]` elements, `.trig-delay-*` (never `data-trig-delay`), hover `transition` classes on inner child wrappers (never `[data-trig]` roots), `content-auto` on footers (`<PageSection>` applies `.content-auto` automatically except `bleed`/parallax/top bands), `loading="lazy"` on images, `overflow-x: clip` for sticky/pins, and `.hero-glow-*` (never `blur-2xl`/`blur-3xl`). Keep homepage live DOM compact (`< 700` live body nodes: skip redundant wrapper `<div>`s, inflate heavy closed modals lazily from `<template>`), avoid forced reflows in client scripts (batch DOM reads before writes), and keep custom embeds/scripts compatible with `X-Frame-Options: DENY` and `Content-Security-Policy-Report-Only`.
6. **Render-Time i18n & Idempotent Scripts**: Call `m.<key>({}, { locale })` inside template render (never module top level). Guard `astro:page-load` listeners with `if (el.dataset.bound === 'true') return; el.dataset.bound = 'true';`. Switch locales with `window.location.assign(target)`.

---

## 4. Commands & References

- **Provision**: `site:reset -- --clean-starter --yes` · `site:apply -- --spec=site-spec.json [--dry-run]` · `client:bootstrap` · `site:init` · `studio` (`/__studio/` in `dev`)
- **Content, Design & i18n**: `new:page` · `new:post` · `content:new` · `content:sync` · `content:enable|disable` · `block:adapt` · `block:override` · `upstream:diff` · `i18n:extract` · `i18n:sync-keys` · `i18n:add-batch` · `i18n:set-default` · `i18n:add-lang|remove-lang|solo`
- **Verify & Ship**: `check:client` · `check:quick` · `upstream:check` · `content:sync -- --check` · `audit:i18n -- --quiet` · `doctor:handoff` · `handoff:report` · `build` · `smoke -- --quiet` · `link:check -- --quiet`
- **References**: `docs/BLOCKS-REFERENCE.md` (blocks & props) · `.agents/skills/client-site-builder/SKILL.md` (workflow & references) · `docs/GUIDE-FA.md` (human Persian guide)
