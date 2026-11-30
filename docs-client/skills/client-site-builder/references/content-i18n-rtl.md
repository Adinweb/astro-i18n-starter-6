# Collections, i18n, RTL Styling & Icons

**Never read or edit** core content schemas, CSS files, core messages, or core icon files. Use the contracts below directly.

## 1. Built-In & Schema-Driven Collections (`content.types`)

### Built-In Frontmatter Keys
- **All collections**: `title`, `slug`, `description`, `image` (`"src/assets/..."`, `"./photo.jpg"`, `"/..."`, or URL), `author`, `publishedAt` (required on `blog`), `updatedAt`, `categories` (`[lowercase-hyphen]`), `tags` (`[lowercase-hyphen]`), `draft` (`boolean`), `noindex` (`boolean`), `template`.
- **`projects` extra keys**: `client` (`string`), `year` (`int 1990–2100`), `link` (`url`), `stack` (`string[]`).

### Custom Collections in `client/config.json` (`content.types.<key>`)
Declare `services`, `products`, `gallery`, `team`, etc. without editing code:
- **Collection options**: `enabled`, `base` (route segment), `index`, `paginated`, `perPage`, `feed`, `nav`, `schemaDriven`, `icon`, `sortBy`, `sortOrder` (`"asc"|"desc"`), `labels` (`{ en, fa }`), `descriptions` (`{ en, fa }`).
- **`fields[]`**: `{ name, type, required?, default?, options?, optionLabels?, min?, max?, labels?, searchable?, showOnCard?: true|false|"badge"|"meta"|"subtitle", showOnEntry?, cms?, filter?: { enabled, mode: "single"|"multi"|"select"|"toggle"|"range", sort?: "alpha"|"count"|"config", param?, labels?, allLabel? } }`.
  - Valid `type` values: `"string" | "text" | "number" | "boolean" | "date" | "url" | "image" | "enum" | "string[]" | "taxonomy[]"`.
- **`card`**: `{ layout: "grid"|"gallery"|"compact", aspectRatio: "video"|"square"|"portrait"|"auto", badgeField, badgeLimit, metaFields: string[] }`.
- **`search`**: `{ enabled, placeholder: { en, fa }, fields: string[] }`.

Workflow after updating `content.types`:
```bash
npm run content:sync          # updates .pages.yml & scaffolds src/content/<key>/
npm run i18n:sync-keys        # scaffolds nav_<key>, field & option keys in client/messages/
npm run content:new -- <key> <group> --title="Title" --publish
```
To hide a built-in collection (`blog` or `projects`), never delete files — run:
```bash
npm run content:disable -- projects
```
(Only use `client/content.ts` exporting `clientCollections` & `CLIENT_CONTENT_TYPES` if a custom Astro `defineCollection` schema is required beyond `content.types`.)

## 2. Scaffolding Pages, Posts & URL Discipline

- **Pages**: `npm run new:page -- <group> --title:en="About" --slug:en="about" --title:fa="درباره ما" --slug:fa="درباره-ما" --publish` (supports `--preset=standard|landing` where `landing` sets `hero: "none"`, `container: "canvas"`, `flushTop: true`; `--hero=none|minimal|default`; `--container=canvas|contained|prose`; `--flush-top` / `--no-flush-top`; `--template=<name>` / `--no-template`; `--add-to-nav --nav-icon=<name>`; `--noindex`).
- **Posts / Projects**: `npm run new:post -- <group> --title="..." --slug:fa="..." --publish` (supports `--collection=projects`, `--category="a,b"`, `--tags="x,y"`, `--date="YYYY-MM-DD"`, `--clone-from=<group>`, `--noindex`).
- **List/Remove**: `npm run content:list`, `npm run content:status`, `npm run remove:page -- <group>`, `npm run remove:post -- <group>`.
- Always use native localized slugs (never `-fa`/`-en`). Default locale has no URL prefix (`/`, `/about/`); secondary locales use `/<locale>/<slug>/`.
- Never hardcode `/en/` or `/fa/` in links or templates — use `localizeHref(path, locale)` (`@/i18n/paths`), `getPageUrl(group, locale)` or `getBlogIndexHref(locale)` (`@/libs/content/service`), or `getContentTypeIndexHref(type, locale)` (`@/libs/content/types`).

## 3. Two-Tier i18n, Calendars & Locale Modes

- **`client/locales.json`** holds `{ defaultLocale, locales: [...], metadata: { [loc]: { dir: "ltr"|"rtl", htmlLang, name, fontFamily, calendar } } }`.
- Never edit `messages/core/*.json`. Add/override keys (including taxonomy labels `blog_category_<key>`, `blog_tag_<key>`, `<collection>_category_<key>`, `<collection>_tag_<key>`) in `client/messages/<locale>.json`:
```bash
npm run i18n:sync-keys -- --dry-run
npm run i18n:sync-keys
npm run i18n:add-batch -- --file=translations.json
```
- **Default locale (prefix-less)**: `npm run i18n:set-default -- fa`
- **Add/Remove language**: `npm run i18n:add-lang -- ar --calendar=islamic-umalqura --with-content --from=en` (`calendar`: `persian | gregorian | islamic | islamic-umalqura`) / `npm run i18n:remove-lang -- ar --with-content --force`
- **Single-language site**: keep content clean and set `"ui": { "showLanguageSwitcher": false }` in `client/config.json` (or run `npm run i18n:solo -- fa --keep-content|--delete-content --force` to exclude secondary routes from `dist/`).
- In custom `.astro` templates, always call `m.<key>({}, { locale })` inside template markup (never top-level module scope), and switch languages via `window.location.assign(target)`.

## 4. RTL Logical CSS, OKLCH Tokens & Persian Fonts

- **Logical classes only**: `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s-`, `border-e-`, `rounded-s-`, `rounded-e-`. Never use `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`.
- Mirror horizontal gradients: `bg-linear-to-r rtl:bg-linear-l`. Keep `<pre>`/`<code>` LTR.
- **Tailwind semantic classes**: `bg-bg`, `bg-surface`, `bg-surface-hover`, `text-fg`, `text-muted`, `border-border`, `bg-primary`, `text-primary`, `text-primary-fg`, `bg-secondary`, `text-secondary-fg`, `bg-accent`, `text-accent-fg`, `bg-neutral`, `text-neutral-fg`, `bg-info`, `bg-success`, `bg-warning`, `bg-error`; layout/utility classes: `.layout-container`, `.cta`, `.btn-secondary`, `.chip`, `.glass-card`, `.hero-glow-primary`, `.hero-glow-accent`.
- **CSS token overrides (`client/styles.css`)**: Override inside `:root` and `:root[data-theme='dark']`:
  `--theme-bg`, `--theme-surface`, `--theme-surface-hover`, `--theme-fg`, `--theme-muted`, `--theme-border`, `--theme-primary`, `--theme-primary-fg`, `--theme-secondary`, `--theme-secondary-fg`, `--theme-accent`, `--theme-accent-fg`, `--theme-neutral`, `--theme-neutral-fg`, `--theme-info`, `--theme-info-fg`, `--theme-success`, `--theme-success-fg`, `--theme-warning`, `--theme-warning-fg`, `--theme-error`, `--theme-error-fg`, `--theme-hero-base`, `--theme-hero-fg`, `--theme-scrim`, `--theme-glass`, `--theme-glass-hover`, `--theme-glass-border`, `--theme-glass-control`, `--font-sans`, `--font-display`, `--font-fa`, `--font-ar`.
- **Commercial Persian fonts (`IRANSansX`, `Yekan Bakh`, `Peyda`)**: Put licensed `.woff2` files in `public/fonts/`, uncomment the matching `@font-face` block in `client/styles.css`, and set `brand.rtlFontPreset` (`"iransans"|"yekan-bakh"|"peyda"`) in `client/config.json`.

## 5. Built-In Core Icons (69) & Client Extensions

Use any of these 69 built-in icon names directly in `icon:` props, `ui.navigation`, `content.types`, or `<Icon name="..." />`:
`adjustments-horizontal`, `alert-circle`, `alert-triangle`, `arrow-right`, `award`, `bell`, `bolt`, `book-open`, `brand-github`, `brand-instagram`, `brand-linkedin`, `brand-telegram`, `brand-whatsapp`, `brand-x`, `building`, `calendar`, `check`, `chevron-down`, `chevron-left`, `chevron-right`, `chevron-up`, `circle-check`, `clock`, `close`, `cloud-computing`, `code`, `compass`, `copy`, `dots-vertical`, `external-link`, `eye`, `eye-off`, `file`, `filter`, `folder`, `globe`, `headset`, `heart`, `home`, `info`, `layers`, `layout-grid`, `lock`, `mail`, `map`, `map-pin`, `menu`, `minus`, `moon`, `newspaper`, `palette`, `phone`, `photo`, `player-play`, `quote`, `refresh`, `rocket`, `search`, `share`, `shield`, `shopping-bag`, `sparkles`, `star`, `star-filled`, `sun`, `tag`, `user`, `users`, `wand`.

To add extra Tabler icons beyond those 69:
1. Add icon name(s) to `CLIENT_ICONS` (and `CLIENT_DIRECTIONAL_ICONS` if directional) in `client/icons.ts`.
2. In `client/ClientIcons.astro`, import **only** the per-icon module `@tabler/icons-astro/dist/esm/icons/<name>.mjs` (never barrel-import `@tabler/icons-astro`) and map it in `ICONS`.
3. Render via `<Icon name="..." />`. Never paste raw `<svg>`.
