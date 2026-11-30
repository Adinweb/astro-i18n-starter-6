# AGENTS.md — Client Website Build Manual

> **Scope:** Building & shipping a client website on Astro v7 SSG (Multilingual RTL/LTR, Tailwind v4, Paraglide JS).
> **Prime Rule:** Never modify core files (`src/`, `app.config.json`, `messages/core/`, `scripts/`). All client work belongs in `client/`, `src/content/`, `public/`, and `.env`.

---

## 1. Client Customization Ladder (Lowest Impact First)

| Need | Edit / Run This ✅ | Never Touch ❌ |
| :--- | :--- | :--- |
| **Reset starter demo** | `npm run site:reset -- --clean-starter --yes` (or `npm run client:bootstrap`) | Leaving demo posts/branding |
| **Brand, theme, fonts, SEO, business, forms, analytics, redirects, motion, banner, navbar** | Sparse JSON in `client/config.json` (or `site:apply` / `site:init`); CMS toggles in `client/cms.json` | `app.config.json`, `src/libs/config/*`, `BaseLayout.astro` |
| **Menus, header/drawer/footer/legal & CTA** | `ui.navigation` & `ui.ctaPage` in `client/config.json`, or `client/navigation.ts` | `src/components/NavMenu.astro`, `BaseLayout.astro` |
| **Home page & static pages** | `ui.homeSections` (`client/config.json`), MDX `sections: [{ block, props }]` (`docs/BLOCKS-REFERENCE.md`), or `client/templates/index.ts` | `src/views/PageView.astro`, `src/pages/[...path].astro` |
| **Custom collections, fields, filters & views** | `content.types.<key>` in `client/config.json` → `npm run content:sync` → `content:new`; optional `client/content.ts` & `CLIENT_COLLECTION_TEMPLATES` | `src/content.config.ts`, `src/views/Collection*.astro` |
| **Shared layout or post/collection UI slots** | `client/LayoutHooks.astro` & `client/CollectionHooks.astro` | `src/layouts/BaseLayout.astro`, `src/views/BlogPostView.astro` |
| **UI strings & locales** | `npm run i18n:sync-keys`, `i18n:add-batch` (`client/messages/*.json`); `i18n:add-lang`, `i18n:set-default`, `ui.showLanguageSwitcher: false` (`client/locales.json`) | `messages/core/*.json`, `src/paraglide/`, `src/i18n/locales.ts` |
| **Custom CSS, Persian `@font-face` & extra icons** | `client/styles.css`; register icons in `client/icons.ts` + per-icon `@tabler/icons-astro/dist/esm/icons/<name>.mjs` in `client/ClientIcons.astro` | `src/styles/global.css`, barrel icon imports, raw `<svg>` |

---

## 2. Non-Negotiable Client Rules

1. **Read `docs/BLOCKS-REFERENCE.md` First**: Check full props, nested item schemas, and YAML `sections:` snippets before opening `.astro` files.
2. **Pure SSG (Zero Backend)**: Never add SSR routes or `src/pages/[lang]/...` files. Built-in forms (`ContactForm`, `NewsletterBanner`, `AuthFormCard`, Hero inline forms) and custom client forms (`submitExternalForm()` + `CLIENT_API_CONFIG`) use SSOT config (`api.provider` / `PUBLIC_API_PROVIDER`: `custom|web3forms|formspree|basin|webhook`, `api.endpoints.<key>`, `api.redirects.<key>`, `api.requirePrivacyConsent`, Turnstile) or fall back to `site.contactEmail` `mailto:`.
3. **Prefix-less Default Locale & URL Helpers**: Default locale (`client/locales.json`) has no prefix (`/`, `/about/`); secondary locales are prefixed (`/fa/درباره-ما/`). Never hardcode `/en/` or `/fa/` — use `localizeHref()`, `getPageUrl()`, or `getContentTypeIndexHref()`.
4. **RTL-Native Logical CSS**: Use logical Tailwind utilities only (`ms-`, `me-`, `ps-`, `pe-`, `start-*`, `end-*`, `text-start`, `text-end`, `border-s-*`, `rounded-s-*`) and mirror horizontal gradients (`bg-linear-to-r rtl:bg-linear-l`). Keep `<pre>`/`<code>` LTR.
5. **Semantic OKLCH Tokens & UI Primitives**: Never hardcode hex colors inside components. Use `<Button>`, `<IconButton>`, and `<Icon>` (no raw `<svg>` or `<button><Icon>`).
6. **Single `<h1>` & ChronoTrig Motion**: Every page emits **exactly one `<h1>`** (`SectionComposer` assigns `h1` to the first Hero block automatically). Add `data-trig-once="true"` on custom `[data-trig]` elements, use `.trig-delay-*` (never `data-trig-delay`), keep `loading="lazy"` below the fold, and avoid `blur-2xl`/`blur-3xl`.
7. **Render-Time i18n & Idempotent Scripts**: Call `m.<key>({}, { locale })` inside render templates (never module top level). Guard `astro:page-load` listeners with `if (el.dataset.bound === 'true') return; el.dataset.bound = 'true';`. Switch locales with `window.location.assign(target)`.

---

## 3. Command Quick Reference

- **Provision**: `site:reset -- --clean-starter --yes` · `site:apply -- --spec=site-spec.json [--dry-run]` · `client:bootstrap` · `site:init` · `studio` (`/__studio/` during `npm run dev`)
- **Content & i18n**: `new:page` · `new:post` · `content:new` · `content:sync` · `content:enable|disable` · `i18n:sync-keys` · `i18n:add-batch` · `i18n:set-default` · `i18n:add-lang|remove-lang|solo`
- **Verify & Ship**: `check:quick` · `upstream:check` · `content:sync -- --check` · `audit:i18n -- --quiet` · `doctor:handoff` · `handoff:report` · `build` · `smoke -- --quiet` · `link:check -- --quiet` · `preflight`

---

## 4. Client References

- **Component Props & YAML Examples**: `docs/BLOCKS-REFERENCE.md` (regenerate via `npm run blocks:catalog`)
- **Site Spec JSON Schema**: `scripts/schemas/site-spec.schema.json` (for `npm run site:apply`)
- **Active Agent Skill**: `.agents/skills/client-site-builder/SKILL.md` (and `references/`)
- **Human Agency Guide (non-agent, Persian)**: `docs/GUIDE-FA.md` · template/developer human docs in `docs-human/`
