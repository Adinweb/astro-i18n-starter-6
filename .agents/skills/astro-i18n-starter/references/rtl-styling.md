# RTL Discipline, Design System & Icons Reference

Documents mandatory CSS logical properties, font bundling, prose bidi isolation, semantic OKLCH tokens, and the `/icons.svg` SVG sprite system.

---

## 1. CSS Logical Properties (Mandatory)

Never use physical directional utilities or one-way horizontal gradients:

| Physical (FORBIDDEN ❌) | Logical (REQUIRED ✅) | CSS Equivalent |
| :--- | :--- | :--- |
| `ml-*`, `mr-*` | `ms-*`, `me-*` | `margin-inline-start`, `margin-inline-end` |
| `pl-*`, `pr-*` | `ps-*`, `pe-*` | `padding-inline-start`, `padding-inline-end` |
| `left-*`, `right-*` | `start-*`, `end-*` | `inset-inline-start`, `inset-inline-end` |
| `text-left`, `text-right` | `text-start`, `text-end` | `text-align: start`, `text-align: end` |
| `border-l-*`, `border-r-*` | `border-s-*`, `border-e-*` | `border-inline-start`, `border-inline-end` |
| `rounded-l-*`, `rounded-r-*` | `rounded-s-*`, `rounded-e-*` | `border-start-*-radius`, `border-end-*-radius` |
| Directional icons | `rtl:rotate-180` / `rotate-180 rtl:rotate-0` | Mirrors icon when `dir="rtl"` |
| `bg-linear-to-r` | `bg-linear-to-r rtl:bg-linear-l` | Mirrors horizontal gradient in RTL |
| `data-trig-direction="left\|right"` | `data-trig-direction="start\|end"` | Mirrors viewport reveal direction |

---

## 2. Bidirectional Typography & Selective Font Bundling

Fonts use self-hosted variable `@fontsource-variable/*` packages (`plus-jakarta-sans`, `manrope`, `outfit`, `dm-sans`, `fraunces`, `vazirmatn`, `noto-sans-arabic`) plus commercial Persian `@font-face` slots in `client/styles.css`, configured per locale in `client/locales.json` (`metadata.<loc>.typography`: `bodyPreset`, `displayPreset`, `weights`, `italic`, `opsz`, `lineHeight`, `letterSpacing`, `ogFontPath`).
- **Selective bundling (`astro.config.mjs` `virtual:brand-fonts`)**: Bundles ONLY active locale font presets in build & dev (`DEV_ALL_FONTS=true` preloads all presets; `DevThemePreview.astro` lazy-loads via `virtual:brand-font-loaders`). `injectFontPreloadsIntoDist()` injects route-matched `<link rel="preload" as="font">` for each page's `<html lang>`.
- **Presets**:
  - **Persian (`fa`)**: `vazirmatn` or commercial `iransans`, `yekan-bakh`, `peyda` (`letterSpacing: "zero"`, `lineHeight: 1.75`).
  - **Arabic (`ar`)**: `noto-arabic` (`letterSpacing: "zero"`, `lineHeight: 1.8`).
  - **Latin (`en`, `de`, `fr`, `es`, …)**: `system`, `jakarta`, `manrope`, `outfit`, `editorial` (`latin-ext`, `opsz`, `italic` auto-loaded; `letterSpacing: "natural"`).
- **Cascade Safety & RTL Letter-Spacing Lock**: `buildLocaleTypographyCss()` emits `:where(:lang(...))` inside `@layer base` so utility classes (`leading-none`, `tracking-tight`) never lose priority. Cursive RTL scripts lock `letter-spacing: 0` so joined glyphs never disconnect.

---

## 3. Bidi Isolation (`prose.css` & Inputs)

- Code and math (`pre, code, .math` in `src/styles/prose.css`) enforce `direction: ltr !important; text-align: left !important; unicode-bidi: isolate;`.
- Wrap inline Latin codes/versions/emails in `<bdi dir="ltr">...</bdi>`.
- Give LTR-format inputs (`email`, `tel`, `url`, `datetime-local`) `dir="ltr"` + `text-start rtl:text-end`.

---

## 4. Semantic OKLCH Palette & Surface System (`src/styles/global.css`)

All colors clear **WCAG AA (4.5:1)** against their `-fg` partners in light & dark mode via Tailwind v4 `@theme static inline`:
- **Tokens**: `--color-bg`, `--color-surface`, `--color-surface-hover`, `--color-fg`, `--color-muted`, `--color-border`, `--color-primary`/`-fg`, `--color-secondary`/`-fg`, `--color-accent`/`-fg`, `--color-neutral`/`-fg`, `--color-info`/`-fg`, `--color-success`/`-fg`, `--color-warning`/`-fg`, `--color-error`/`-fg`, `--color-hero-base`/`-fg`, `--color-scrim`, `--color-glass`/`-border`, `--shadow-glass`.
- **Shared Classes (`@layer components` zero-specificity `:where(...)`, zero `!` utilities)**: `.layout-container` (`max-w-7xl` / `1280px`), `.prose-wide` (`prose.css`), `.glass-surface`, `.glass-control`, `.ghost-control`, `.cta`, `.btn-secondary`, `.btn-hero-secondary` (via `<Button>`/`buttonClasses()`), `.chip` (`aria-selected`/`aria-current`), `.hero-badge`, `.section-kicker`, `.hero-glow-primary`, `.hero-glow-accent`, `.media-placeholder-gradient`, `.surface-elevated-card`, `.surface-elevated-card-inverted` (flattening under `ui.surfaceStyle: 'editorial-flat'` or `[data-flat='true']`).
- **Page Shells & Backdrops**: `BackdropLayer.astro` (11 OKLCH modes: `glow|grid|dots|orbital|wash|noise|net|aurora|stripes|spotlight|none`), `PageSection.astro`, `PageHeader.astro`, `PageHero.astro` (`background: 'image-blur' | 'image' | 'backdrop' | 'geometric' | 'none'`).
- **Theme Presets & Overrides (`src/libs/config/theme.ts` + `client/styles.css`)**: Supports 6 OKLCH presets (`indigo`, `cobalt`, `emerald`, `amber`, `slate`, `rose`), custom hex (`primaryColor`, `accentColor`, `strictBrandColor`), `brand.radiusPreset` (`pill|soft|sharp`), and `brand.surfaces.{light,dark}.{bg,surface,surfaceHover,fg,muted,border,heroBase}` (with auto-matched `--theme-glass*`). `DevThemePreview.astro` (`import.meta.env.DEV`-only, 0 bytes in `dist/`) provides live theme/font preview; client CSS overrides live in `client/styles.css`.

---

## 5. Icon Catalog (`/icons.svg` SVG Sprite + `client/icons.ts`)

Never embed raw `<svg><path ...></svg>` or import the `@tabler/icons-astro` barrel (6,258+ exports).
- Core icons (`69`) live in `src/libs/ui/icons.ts` (`CORE_SITE_ICONS`); client additions register in `client/icons.ts` (`CLIENT_ICONS`, `CLIENT_DIRECTIONAL_ICONS`) or custom SVGs in `client/ClientIcons.astro`.
- `src/libs/ui/icon-sprite.ts` + `src/pages/icons.svg.ts` compile only active icons into cached `/icons.svg`.
- Components use `<Icon name="..." />` or `<IconButton icon="..." label="..." />` (`<use href="/icons.svg?v=...#tabler-..." />` inheriting `currentColor`). Dynamically inserted client controls clone `<template data-icon-template="...">` from the DOM.
- Buttons use `<Button variant="primary|secondary|hero|ghost|glass" size="sm|md|lg|auto" />` (`src/libs/ui/button.ts`), auto-mirroring `arrow-right` / `chevron-left` / `chevron-right` in RTL. Query active icons, surfaces, backdrops, and presets anytime via `npm run ui-kit -- options --kind=icons|surfaces|backdrops|brandPresets` (or `ui_kit_options` MCP).

**69 Core Icons**: `adjustments-horizontal`, `alert-circle`, `alert-triangle`, `arrow-right`, `award`, `bell`, `bolt`, `book-open`, `brand-github`, `brand-instagram`, `brand-linkedin`, `brand-telegram`, `brand-whatsapp`, `brand-x`, `building`, `calendar`, `check`, `chevron-down`, `chevron-left`, `chevron-right`, `chevron-up`, `circle-check`, `clock`, `close`, `cloud-computing`, `code`, `compass`, `copy`, `dots-vertical`, `external-link`, `eye`, `eye-off`, `file`, `filter`, `folder`, `globe`, `headset`, `heart`, `home`, `info`, `layers`, `layout-grid`, `lock`, `mail`, `map`, `map-pin`, `menu`, `minus`, `moon`, `newspaper`, `palette`, `phone`, `photo`, `player-play`, `quote`, `refresh`, `rocket`, `search`, `share`, `shield`, `shopping-bag`, `sparkles`, `star`, `star-filled`, `sun`, `tag`, `user`, `users`, `wand` (unknown names fall back to `file`; `getContentTypeIcon(key)` defaults custom types to `layers`).
