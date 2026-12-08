# Collections, i18n, RTL Styling & Icons

**Never read or edit** core content schemas, CSS files, core messages, or core icon files. Use the contracts below directly.

## 1. Built-In & Schema-Driven Collections (`content.types`)

### Built-In Frontmatter Keys
- **All collections**: `title`, `slug`, `description`, `image` (`"src/assets/..."`, `"./photo.jpg"`, `"/..."`, or URL), `author`, `publishedAt` (required on `blog`), `updatedAt`, `categories` (`[lowercase-hyphen]`), `tags` (`[lowercase-hyphen]`), `hero` (`"none"|"minimal"|"default"|"split"`), `heroBackground` (`"image-blur"|"image"|"backdrop"|"geometric"|"none"`), `heroBackdrop` (`"glow"|"grid"|"dots"|"orbital"|"wash"|"noise"|"net"|"aurora"|"stripes"|"spotlight"|"none"`), `heroSurface` (`"hero"|"default"|"surface"|"subtle"`), `heroOverlay` (`"hero"|"gradient"|"dark"|"subtle"`), `heroIcon` (`string`, Tabler icon slug), `draft` (`boolean`), `noindex` (`boolean`), `template`.
- **`projects` extra keys**: `client` (`string`), `year` (`int 1990–2100`), `link` (`url`), `stack` (`string[]`).

### Custom Collections in `client/config.json` (`content.types.<key>`)
Declare `services`, `products`, `gallery`, `team`, etc. without editing code:
- **Collection options**: `enabled`, `base` (route segment), `index`, `paginated`, `perPage`, `feed`, `nav`, `schemaDriven`, `icon`, `sortBy`, `sortOrder` (`"asc"|"desc"`), `labels` (`{ en, fa }`), `descriptions` (`{ en, fa }`).
- **`hero`**: `{ index?: HeroSlot, entry?: HeroSlot }` where each slot customizes the top band independently for listing (`index`) and detail (`entry`) pages: `{ mode?: "default"|"minimal"|"split"|"none", background?: "image-blur"|"image"|"backdrop"|"geometric"|"none", backdrop?: "<BackdropVariant>", surface?: "hero"|"default"|"surface"|"subtle", overlay?: "hero"|"gradient"|"dark"|"subtle", image?: "src/assets/...", icon?: string }`.
- **`fields[]`**: `{ name, type, required?, default?, options?, optionLabels?, min?, max?, labels?, searchable?, showOnCard?: true|false|"badge"|"meta"|"subtitle", showOnEntry?, group?, groupLabels?, icon?, highlight?, cms?, filter?: { enabled, mode: "single"|"multi"|"select"|"toggle"|"range", sort?: "alpha"|"count"|"config", param?, labels?, allLabel? } }`.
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

- **Pages**: `npm run new:page -- <group> --title:en="About" --slug:en="about" --title:fa="درباره ما" --slug:fa="درباره-ما" --publish` (supports `--preset=standard|landing` where `landing` sets `hero: "none"`, `container: "canvas"`, `flushTop: true`; `--hero=none|minimal|default|split`; `--hero-background=image-blur|image|backdrop|none`; `--hero-backdrop=glow|grid|dots|orbital|wash|noise|net|aurora|stripes|spotlight|none`; `--hero-surface=hero|default|surface|subtle`; `--hero-overlay=hero|gradient|dark|subtle`; `--container=canvas|contained|prose`; `--flush-top` / `--no-flush-top`; `--template=<name>` / `--no-template`; `--add-to-nav --nav-icon=<name>`; `--noindex`).
- **Posts / Projects**: `npm run new:post -- <group> --title="..." --slug:fa="..." --publish` (supports `--collection=projects`, `--category="a,b"`, `--tags="x,y"`, `--date="YYYY-MM-DD"`, `--clone-from=<group>`, `--noindex`).
- **List/Remove**: `npm run content:list`, `npm run content:status`, `npm run remove:page -- <group>`, `npm run remove:post -- <group>`.
- Always use native localized slugs (never `-fa`/`-en`). Default locale has no URL prefix (`/`, `/about/`); secondary locales use `/<locale>/<slug>/`.
- Never hardcode `/en/` or `/fa/` in links or templates — use `localizeHref(path, locale)` (`@/i18n/paths`), `getPageUrl(group, locale)` or `getBlogIndexHref(locale)` (`@/libs/content/service`), or `getContentTypeIndexHref(type, locale)` (`@/libs/content/types`).

## 3. Two-Tier i18n, Calendars, Formatting & Locale Modes

- **`client/locales.json`** holds `{ defaultLocale, locales: [...], metadata: { [loc]: { dir: "ltr"|"rtl", htmlLang, name, fontFamily, calendar } } }`.
- Never edit `messages/core/*.json`. Add/override keys (including taxonomy labels `blog_category_<key>`, `blog_tag_<key>`, `<collection>_category_<key>`, `<collection>_tag_<key>`) in `client/messages/<locale>.json`:
```bash
npm run i18n:extract -- --target=client/blocks/MyBlock.astro --key=my_block_cta --auto-add --replace
npm run i18n:sync-keys -- --dry-run
npm run i18n:sync-keys
npm run i18n:add-batch -- --file=translations.json
```
- **Locale-Aware Dates, Numbers & Years (`@/i18n/format`)**: Never install `moment`, `date-fns`, or `jalali-moment`. Import built-in Intl helpers honoring `client/locales.json` `calendar` (`persian` Jalali, `islamic`, `islamic-umalqura`, `gregorian`) and native digits (`۱۲۳` / `١٢٣` / `123`):
  - `formatDate(date, locale, monthStyle?: 'short'|'long', calendarOverride?)` — UTC publication/content date
  - `formatDateTime(date, locale, calendarOverride?)` — local date & time
  - `formatNumber(value, locale)` — counts & metrics with locale grouping/numerals
  - `formatYear(year, locale)` — calendar years without comma separators (`۲۰۲۶` vs `2026`)
- **Default locale (prefix-less)**: `npm run i18n:set-default -- fa`
- **Add/Remove language**: `npm run i18n:add-lang -- ar --calendar=islamic-umalqura --with-content --from=en` (`calendar`: `persian | gregorian | islamic | islamic-umalqura`) / `npm run i18n:remove-lang -- ar --with-content --force`
- **Single-language site**: keep content clean and set `"ui": { "showLanguageSwitcher": false }` in `client/config.json` (or run `npm run i18n:solo -- fa --keep-content|--delete-content --force` to exclude secondary routes from `dist/`).
- In custom `.astro` templates, always call `m.<key>({}, { locale })` inside template markup (never top-level module scope), and switch languages via `window.location.assign(target)`.

## 4. RTL Logical CSS, Bidi Safety, Design Grammar & OKLCH Tokens

- **Logical classes only**: `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s-`, `border-e-`, `rounded-s-`, `rounded-e-`. Never use `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`.
- **Mirroring & Bidi isolation**: Mirror horizontal gradients (`bg-linear-to-r rtl:bg-linear-l`). Cursive RTL scripts (`fa`, `ar`, etc.) automatically enforce `letter-spacing: 0` and keep `<pre>`/`<code>`/`.math` LTR; wrap inline Latin codes, emails, SKUs, or version tags in `<bdi dir="ltr">...</bdi>` and set `dir="ltr"` + `text-start rtl:text-end` on email/tel/URL inputs.
- **Adapt external HTML/JSX snippets automatically**: Run `npm run block:adapt -- --file=client/blocks/MyBlock.astro` (`--dry-run` first) to convert physical `ml-`/`left-`/`text-left` classes and common raw colors into RTL-logical Tailwind & semantic tokens.
- **Tailwind semantic classes & Design Grammar**: Configure palette first via `brand.preset` or `brand.primaryColor`/`accentColor` in `client/config.json`, then compose using:
  - Colors: `bg-bg`, `bg-surface`, `bg-surface-hover`, `text-fg`, `text-muted`, `border-border`, `bg-primary`, `text-primary`, `text-primary-fg`, `bg-secondary`, `text-secondary-fg`, `bg-accent`, `text-accent-fg`, `bg-neutral`, `text-neutral-fg`, `bg-info`, `bg-success`, `bg-warning`, `bg-error`
  - Shared UI classes: `.layout-container`, `.glass-surface`, `.glass-control`, `.ghost-control`, `.cta`, `.btn-secondary`, `.btn-hero-secondary`, `.chip`, `.hero-badge`, `.section-kicker`, `.hero-glow-primary`, `.hero-glow-accent`, `.media-placeholder-gradient`, `.surface-elevated-card`, `.surface-elevated-card-muted`. Avoid Tailwind `!` important modifiers in custom markup (`@layer` / `:where()` precedence keeps overrides clean without `!`).
- **CSS Theme & Surface Overrides (`client/styles.css`)**: Three-tier token precedence is guaranteed (`src/styles/global.css` base defaults use zero-specificity `:where()` → `brand.*` in `client/config.json` → `:root` / `:root[data-theme='dark']` in `client/styles.css`), or enable `ui.surfaceStyle: "editorial-flat"` globally in `client/config.json`. Override any light/dark surface, background, glass, border, radius, or color role cleanly inside `:root` and `:root[data-theme='dark']`:
  `--theme-bg`, `--theme-surface`, `--theme-surface-hover`, `--theme-fg`, `--theme-muted`, `--theme-border`, `--theme-primary`, `--theme-primary-fg`, `--theme-secondary`, `--theme-secondary-fg`, `--theme-accent`, `--theme-accent-fg`, `--theme-neutral`, `--theme-neutral-fg`, `--theme-info`, `--theme-info-fg`, `--theme-success`, `--theme-success-fg`, `--theme-warning`, `--theme-warning-fg`, `--theme-error`, `--theme-error-fg`, `--theme-hero-base`, `--theme-hero-fg`, `--theme-scrim`, `--theme-glass`, `--theme-glass-hover`, `--theme-glass-border`, `--theme-glass-control`, `--font-sans`, `--font-display`, `--font-mono`, `--leading-body`, `--tracking-display`.
- **Fonts & Commercial Persian Typography (`IRANSansX`, `Yekan Bakh`, `Peyda`)**: Production builds bundle only each active locale's configured `typography` profile in `client/locales.json` (`metadata.<loc>.typography`: `bodyPreset`, `displayPreset`, `weights`, `italic`, `opsz`, `lineHeight`, `letterSpacing`: `"zero" | "natural"`, `ogFontPath`) — pass `DEV_ALL_FONTS=true` in `dev` if live-switching presets in Dev Theme Studio; `bunfig.toml` configures `linker = "hoisted"` for Bun users. For commercial Persian fonts, put licensed `.woff2` files in `public/fonts/`, uncomment the matching `@font-face` block in `client/styles.css`, and set `metadata.<loc>.typography.bodyPreset` (`"iransans"|"yekan-bakh"|"peyda"`) in `client/locales.json`.

## 5. Built-In Core Icons (69) & Client Extensions

Use any of these 69 built-in icon names directly in `icon:` props, `ui.navigation`, `content.types`, or `<Icon name="..." />`:
`adjustments-horizontal`, `alert-circle`, `alert-triangle`, `arrow-right`, `award`, `bell`, `bolt`, `book-open`, `brand-github`, `brand-instagram`, `brand-linkedin`, `brand-telegram`, `brand-whatsapp`, `brand-x`, `building`, `calendar`, `check`, `chevron-down`, `chevron-left`, `chevron-right`, `chevron-up`, `circle-check`, `clock`, `close`, `cloud-computing`, `code`, `compass`, `copy`, `dots-vertical`, `external-link`, `eye`, `eye-off`, `file`, `filter`, `folder`, `globe`, `headset`, `heart`, `home`, `info`, `layers`, `layout-grid`, `lock`, `mail`, `map`, `map-pin`, `menu`, `minus`, `moon`, `newspaper`, `palette`, `phone`, `photo`, `player-play`, `quote`, `refresh`, `rocket`, `search`, `share`, `shield`, `shopping-bag`, `sparkles`, `star`, `star-filled`, `sun`, `tag`, `user`, `users`, `wand`.

To add extra Tabler icons beyond those 69:
1. Add the Tabler icon slug(s) to `CLIENT_ICONS` (and `CLIENT_DIRECTIONAL_ICONS` if directional) in `client/icons.ts` — they are automatically bundled into `/icons.svg` and rendered via `<use>` by `client/ClientIcons.astro`.
2. For custom non-Tabler SVG components (or custom semantic aliases via `CLIENT_ICON_TABLER_MAP`), extend `client/ClientIcons.astro` (`ICONS`).
3. Render via `<Icon name="..." />`. Never paste raw `<svg>`.
