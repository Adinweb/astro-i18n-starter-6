# AGENTS.md — Client Website Build Manual

> **Scope:** Building & shipping a client website on Astro v7 SSG (Multilingual RTL/LTR, Tailwind v4, Paraglide JS).
> **Strict Black-Box Boundary:** **Never read or edit core files** (`src/components/`, `src/layouts/`, `src/views/`, `src/pages/`, `src/libs/`, `src/styles/`, `src/i18n/`, `app.config.json`, `messages/core/`, `scripts/`, `docs-human/`). Work exclusively in `client/`, `src/content/`, `src/assets/`, `public/`, and `.env`.

---

## 1. Client Workspace Map

| Need | Edit / Run This ✅ |
| :--- | :--- |
| **Reset starter demo** | `npm run site:reset -- --clean-starter --yes` (or `npm run client:bootstrap`) |
| **Brand, theme, fonts, SEO, business, forms, analytics, redirects, banner, navbar, motion, blog** | Sparse JSON in `client/config.json` (or `site:apply` / `site:init`); client CMS overrides in `client/cms.json` (`--clear-cms` to reset) |
| **Menus (header, drawer, footer, legal) & CTA** | `ui.navigation` & `ui.ctaPage` in `client/config.json`, or `client/navigation.ts` |
| **Home page & static pages** | `sections: [{ block, props }]` in page `.mdx` (or `ui.homeSections` in `client/config.json`), or `client/templates/index.ts` |
| **Custom collections, fields, filters & views** | `content.types.<key>` in `client/config.json` → `npm run content:sync` → `npm run content:new`; optional `client/content.ts` & `client/templates/index.ts` |
| **Shared layout or entry/index UI slots** | `client/LayoutHooks.astro` & `client/CollectionHooks.astro` |
| **UI copy & locales** | `npm run i18n:sync-keys` → `npm run i18n:add-batch` (`client/messages/*.json`); `i18n:add-lang`, `i18n:set-default`, `ui.showLanguageSwitcher: false` (`client/locales.json`) |
| **Custom CSS, Persian fonts & extra icons** | `client/styles.css`; register icons in `client/icons.ts` + per-icon `.mjs` imports in `client/ClientIcons.astro` |

---

## 2. Non-Negotiable Rules

1. **Use `docs/BLOCKS-REFERENCE.md`, Never Read Core Components**: All 29 section blocks, 4 showcases, `<CollectionBrowser />`, and 8 public UI helpers are documented with exact props and YAML snippets in `docs/BLOCKS-REFERENCE.md`.
2. **Pure SSG (Zero Backend)**: Never add SSR routes or `src/pages/*` files. Forms submit via `api.provider` (`custom|web3forms|formspree|basin|webhook`) + Turnstile, or fall back to `site.contactEmail` `mailto:`.
3. **Prefix-less Default Locale & Native Slugs**: Default locale (`client/locales.json`) has no URL prefix (`/`, `/about/`); secondary locales are prefixed (`/fa/درباره-ما/`). Always provide native localized slugs (no `-fa`/`-en`). In custom templates, never hardcode `/en/` or `/fa/` — use `localizeHref()`, `getPageUrl()`, or `getContentTypeIndexHref()`.
4. **RTL-Native Logical CSS & Semantic Tokens**: Use logical Tailwind classes only (`ms-`, `me-`, `ps-`, `pe-`, `start-*`, `end-*`, `text-start`, `text-end`, `border-s-*`, `rounded-s-*`) and mirror horizontal gradients (`bg-linear-to-r rtl:bg-linear-l`). Keep `<pre>`/`<code>` LTR. Never hardcode hex colors inside components; use semantic tokens (`bg-bg`, `bg-surface`, `text-fg`, `text-primary`, etc.).
5. **No Raw `<svg>` & Use Public UI Helpers**: In custom `client/` markup, always use `<Button>`, `<IconButton>`, and `<Icon name="..." />` (never raw `<svg>` or `<button><Icon>`).
6. **Single `<h1>`, Surface Rhythm & Optimized Images**: Every page must emit **exactly one `<h1>`** (the first Hero block in `sections:` gets `h1` automatically). Alternate `surface: "default"` with `"surface"`/`"subtle"`. Store images in `src/assets/` (or beside `.mdx` as `"./photo.jpg"`) — avoid unoptimized `.png`/`.jpg` in `public/uploads/`.
7. **Custom Template/Script Safety**: Call `m.<key>({}, { locale })` inside template markup (never at module top level). Switch locales via `window.location.assign(target)`. Guard `astro:page-load` listeners with `if (el.dataset.bound === 'true') return; el.dataset.bound = 'true';`. Use `data-trig-once="true"`, `.trig-delay-*`, `loading="lazy"` below the fold, `.hero-glow-*` (never `blur-2xl`/`blur-3xl`), and never import `@/libs/config/app` in browser `<script>`s.

---

## 3. Commands & References

- **Build & Assets**: `site:reset -- --clean-starter --yes` · `site:apply -- --spec=site-spec.json [--dry-run]` · `client:bootstrap` · `site:init` · `studio` (`/__studio/` during `npm run dev`) · `assets:generate -- --brand-only` · `media:optimize`
- **Content & i18n**: `new:page` · `new:post` · `content:new` · `content:sync` · `content:enable|disable` · `i18n:sync-keys` · `i18n:add-batch` · `i18n:set-default` · `i18n:add-lang|remove-lang|solo`
- **Verify**: `check:quick` · `blocks:catalog -- --check --quiet` · `upstream:check` · `content:sync -- --check` · `audit:i18n -- --quiet` · `doctor:handoff` · `handoff:report` · `build` · `smoke -- --quiet` · `link:check -- --quiet`
- **References**: `docs/BLOCKS-REFERENCE.md` (block props & YAML) · `.agents/skills/client-site-builder/SKILL.md` (workflow & self-contained specs) · `docs/GUIDE-FA.md` (Persian human guide)
