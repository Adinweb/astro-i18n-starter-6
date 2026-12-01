# AGENTS.md — Client Website Build Manual

> **Scope:** Build & ship a client website on Astro v7 SSG (Multilingual RTL/LTR, Tailwind v4, Paraglide JS).
> **Strict Read/Write Boundary:** Edit ONLY `client/`, `src/content/`, `src/assets/`, `public/`, and `.env`. **NEVER read, search, or edit locked UI/core layers** (`src/components/{ui,core,chrome,blocks}/`, `src/layouts/`, `src/views/`, `src/pages/`, `src/libs/`, `src/styles/`, `src/i18n/`, `src/scripts/`, `src/paraglide/`, `src/content.config.ts`, `app.config.json`, `astro.config.mjs`, `messages/core/`, `scripts/`). Everything you need is in `docs/BLOCKS-REFERENCE.md` and `.agents/skills/client-site-builder/`.

---

## 1. Client Customization Ladder (Design in `client/`, Never Edit Core/UI)

| Need | Edit / Run |
| :--- | :--- |
| **Reset starter demo** | `npm run site:reset -- --clean-starter --yes` (`--keep-client-code` preserves `client/blocks/`, `client/templates/`, `content.ts`, `icons.ts`; add `--clean-uploads --clean-messages` for a blank slate) |
| **Brand, theme, fonts, logos (`byLocale`), SEO, business, forms, analytics, redirects, motion, banner, navbar** | Sparse JSON in `client/config.json` (or `npm run site:apply`); CMS toggles in `client/cms.json` |
| **Menus, header/drawer/footer/legal & CTA** | `ui.navigation` & `ui.ctaPage` in `client/config.json`, or `client/navigation.ts` |
| **Default header / drawer / footer design override** | Export `CLIENT_LAYOUT_TEMPLATES: { header, mobileDrawer, footer }` in `client/templates/index.ts` (see `references/page-composition.md`) |
| **Home page, default page template & custom page layouts** | `ui.homeSections` (`client/config.json`), MDX `sections:` (`docs/BLOCKS-REFERENCE.md`), or `CLIENT_PAGE_TEMPLATES` (`default`, `home`, `<name>`) in `client/templates/index.ts` |
| **Custom or overridden section blocks** | Author `.astro` blocks in `client/blocks/` and register `CLIENT_BLOCKS` / `CLIENT_HERO_BLOCKS` in `client/blocks/index.ts` (works in `sections:`, `ui.homeSections`, & `site:apply`) |
| **Custom collections, fields, filters & views** | `content.types.<key>` in `client/config.json` → `npm run content:sync` → `npm run content:new`; optional `client/content.ts` & `CLIENT_COLLECTION_TEMPLATES` |
| **Shared layout or post/collection slot injections** | `client/LayoutHooks.astro` & `client/CollectionHooks.astro` |
| **UI strings, locales & calendars** | `npm run i18n:sync-keys`, `npm run i18n:add-batch` (`client/messages/*.json`); `i18n:add-lang`, `i18n:set-default`, `ui.showLanguageSwitcher: false` (`client/locales.json`) |
| **Custom CSS, Persian `@font-face` & extra icons** | `client/styles.css`; register icons in `client/icons.ts` + per-icon `@tabler/icons-astro/dist/esm/icons/<name>.mjs` in `client/ClientIcons.astro` |

---

## 2. Non-Negotiable Client Rules

1. **Never Read Core Files**: Do not inspect `src/components/`, `src/layouts/`, `src/views/`, `src/libs/`, or `scripts/` — read `docs/BLOCKS-REFERENCE.md` and `.agents/skills/client-site-builder/references/page-composition.md` for all block props, header/footer contracts, and page template APIs.
2. **Pure SSG (Zero Backend)**: Never add SSR routes or custom route files. Forms (`ContactForm`, `NewsletterBanner`, `AuthFormCard`, Hero inline forms) use `api` config in `client/config.json` + `.env` (`provider`: `custom|web3forms|formspree|basin|webhook`, `endpoints.<key>`, `redirects.<key>`, `requirePrivacyConsent`, Turnstile) or fall back to `site.contactEmail` `mailto:`.
3. **Prefix-less Default Locale**: Default locale (`client/locales.json`) has no URL prefix (`/`, `/about/`); secondary locales are prefixed (`/fa/درباره-ما/`). Never hardcode `/en/` or `/fa/` in links or templates.
4. **RTL-Native Logical CSS**: Use logical Tailwind classes only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s-*`, `rounded-s-*`) and mirror horizontal gradients (`bg-linear-to-r rtl:bg-linear-l`). Keep `<pre>`/`<code>` LTR.
5. **Semantic OKLCH Tokens & Helpers**: Never hardcode hex colors inside components. Use `<Button>`, `<IconButton>`, and `<Icon>` (no raw `<svg>` or `<button><Icon>`).
6. **Single `<h1>` & ChronoTrig Motion**: Every page emits **exactly one `<h1>`** (the first Hero block in `sections:` becomes `<h1>` automatically). Add `data-trig-once="true"` on custom `[data-trig]` elements, use `.trig-delay-*` (never `data-trig-delay`), keep `loading="lazy"` below the fold, and avoid `blur-2xl`/`blur-3xl`.
7. **Render-Time i18n & Idempotent Scripts**: Call `m.<key>({}, { locale })` inside template render (never module top level). Guard `astro:page-load` listeners with `if (el.dataset.bound === 'true') return; el.dataset.bound = 'true';`. Switch locales with `window.location.assign(target)`.

---

## 3. Commands & References

- **Provision**: `site:reset -- --clean-starter --yes` · `site:apply -- --spec=site-spec.json [--dry-run]` · `client:bootstrap` · `site:init` · `studio` (`/__studio/` in `dev`)
- **Content & i18n**: `new:page` · `new:post` · `content:new` · `content:sync` · `content:enable|disable` · `i18n:sync-keys` · `i18n:add-batch` · `i18n:set-default` · `i18n:add-lang|remove-lang|solo`
- **Verify & Ship**: `check:quick` · `upstream:check` · `content:sync -- --check` · `audit:i18n -- --quiet` · `doctor:handoff` · `handoff:report` · `build` · `smoke -- --quiet` · `link:check -- --quiet`
- **References**: `docs/BLOCKS-REFERENCE.md` (blocks & props) · `.agents/skills/client-site-builder/SKILL.md` (workflow & references) · `docs/GUIDE-FA.md` (human Persian guide)
