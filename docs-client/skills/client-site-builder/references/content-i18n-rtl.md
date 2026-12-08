# Collections, i18n, RTL Styling & Icons

**Never read or edit** core content schemas, CSS files, core messages, or core icon files. Use the contracts below directly.

## 1. Built-In & Schema-Driven Collections (`content.types`)

### Built-In Frontmatter Keys
- **All collections**: `title`, `slug`, `description`, `image` (`"src/assets/..."`, `"./photo.jpg"`, `"/..."` disallowed — only relative or `src/assets/`), `author`, `publishedAt` (required on `blog`), `updatedAt`, `categories` (`[lowercase-hyphen]`), `tags` (`[lowercase-hyphen]`), `hero` (`"none"|"minimal"|"default"|"split"`), `heroBackground` (`"image-blur"|"image"|"backdrop"|"geometric"|"none"`), `heroBackdrop` (`"glow"|"grid"|"dots"|"orbital"|"wash"|"noise"|"net"|"aurora"|"stripes"|"spotlight"|"none"`), `heroSurface` (`"hero"|"default"|"surface"|"subtle"`), `heroOverlay` (`"hero"|"gradient"|"dark"|"subtle"`), `heroIcon` (`string` Tabler slug), `draft` (`boolean`), `noindex` (`boolean`), `template`.
- **`projects` extra keys**: `client` (`string`), `year` (`int 1990–2100`), `link` (`url`), `stack` (`string[]`).

### Custom Collections in `client/config.json` (`content.types.<key>`)
Declare `services`, `products`, `gallery`, `team`, etc. with zero core edits:
- **Options**: `enabled`, `base`, `index`, `paginated`, `perPage`, `feed`, `nav`, `schemaDriven`, `icon`, `sortBy`, `sortOrder` (`"asc"|"desc"`), `labels` (`{ en, fa }`), `descriptions` (`{ en, fa }`).
- **`hero`**: `{ index?: HeroSlot, entry?: HeroSlot }` where each slot configures `{ mode?, background?, backdrop?, surface?, overlay?, image?, icon? }`.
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
Hide a built-in collection without deleting files: `npm run content:disable -- projects`. (Use `client/content.ts` exporting `clientCollections` & `CLIENT_CONTENT_TYPES` only when bespoke Astro Zod transforms are needed.)

## 2. Scaffolding Pages, Posts & URL Discipline

- **Pages**: `npm run new:page -- <group> --title:en="About" --slug:en="about" --title:fa="درباره ما" --slug:fa="درباره-ما" --publish`
  - Supports `--desc:<locale>="..."`, `--preset=standard|landing` (`landing`: `hero: "none"`, `container: "canvas"`, `flushTop: true`), `--hero=none|minimal|default|split`, `--hero-background=image-blur|image|backdrop|geometric|none`, `--hero-backdrop=<11 variants>`, `--hero-surface=hero|default|surface|subtle`, `--hero-overlay=hero|gradient|dark|subtle`, `--container=canvas|contained|prose`, `--flush-top|--no-flush-top`, `--template=<name>|--no-template`, `--add-to-nav --nav-icon=<name>`, `--no-nav|--skip-nav`, `--noindex`.
- **Posts / Projects**: `npm run new:post -- <group> --title="..." --slug:fa="..." --publish` (`--collection=projects`, `--category="a,b"`, `--tags="x,y"`, `--date="YYYY-MM-DD"`, `--clone-from=<group>`, `--noindex`).
- **List/Remove**: `npm run content:list`, `npm run content:status`, `npm run remove:page -- <group>`, `npm run remove:post -- <group>`.
- Always use native localized slugs (never `-fa`/`-en`). Default locale has no URL prefix (`/`, `/about/`); secondary locales use `/<locale>/<slug>/`.
- Never hardcode `/en/` or `/fa/` in templates — use `localizeHref(path, locale)` (`@/i18n/paths`), `getPageUrl(group, locale)` / `getBlogIndexHref(locale)` (`@/libs/content/service`), or `getContentTypeIndexHref(type, locale)` (`@/libs/content/types`). In clean `.mdx` pages, internal link props (`href`, `primaryHref`, `secondaryHref`, `ctaHref`) localize automatically.

## 3. Two-Tier i18n, Calendars, Formatting & Locale Modes

- **`client/locales.json`**: `{ defaultLocale, locales: [...], metadata: { [loc]: { dir: "ltr"|"rtl", htmlLang, name, fontFamily, calendar, typography } } }`.
- Never edit `messages/core/*.json`. Add/override keys (incl. `blog_category_<key>`, `blog_tag_<key>`, `<collection>_category_<key>`, `<collection>_tag_<key>`) in `client/messages/<locale>.json`:
```bash
npm run i18n:extract -- --target=client/blocks/MyBlock.astro --key=my_block_cta --auto-add --replace
npm run i18n:sync-keys -- --dry-run
npm run i18n:sync-keys
npm run i18n:add-batch -- --file=translations.json
```
- **Locale-Aware Dates & Numbers (`@/i18n/format`)**: Never install `moment`, `date-fns`, or `jalali-moment`. Built-in helpers honor `calendar` (`persian` Jalali, `islamic`, `islamic-umalqura`, `gregorian`) and native numerals:
  - `formatDate(date, locale, monthStyle?: 'short'|'long', calendarOverride?)`
  - `formatDateTime(date, locale, calendarOverride?)`
  - `formatNumber(value, locale)`
  - `formatYear(year, locale)` (no grouping separator: `۲۰۲۶` vs `2026`)
- **Locale CLI**:
  - Prefix-less default: `npm run i18n:set-default -- fa`
  - Add/Remove: `npm run i18n:add-lang -- ar --calendar=islamic-umalqura --with-content --from=en` / `npm run i18n:remove-lang -- ar --with-content --force`
  - Single-language: set `"ui": { "showLanguageSwitcher": false }` in `client/config.json` (or `npm run i18n:solo -- fa --keep-content|--delete-content --force` to omit secondary routes from `dist/`).
- In custom `.astro` templates, call `m.<key>({}, { locale })` inside template markup (never module top level), and switch locales via `window.location.assign(target)`.

## 4. RTL Logical CSS, Bidi Safety, Design Grammar & OKLCH Tokens

- **Logical classes only**: `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s-`, `border-e-`, `rounded-s-`, `rounded-e-`. Never use `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`.
- **Mirroring & Bidi isolation**: Mirror horizontal gradients (`bg-linear-to-r rtl:bg-linear-l`). Cursive RTL scripts (`fa`, `ar`) enforce `letter-spacing: 0` and keep `<pre>`/`<code>`/`.math` LTR; wrap inline Latin codes/emails/versions in `<bdi dir="ltr">...</bdi>` and set `dir="ltr"` + `text-start rtl:text-end` on email/tel/URL inputs.
- **Auto-Adapt HTML/JSX Snippets**: `npm run block:adapt -- --file=client/blocks/MyBlock.astro` (`--dry-run` first).
- **Tailwind Semantic Tokens & Shared Classes** (avoid `!` modifiers):
  - Colors: `bg-bg`, `bg-surface`, `bg-surface-hover`, `text-fg`, `text-muted`, `border-border`, `bg-primary`, `text-primary`, `text-primary-fg`, `bg-secondary`, `text-secondary-fg`, `bg-accent`, `text-accent-fg`, `bg-neutral`, `text-neutral-fg`, `bg-info`, `bg-success`, `bg-warning`, `bg-error`.
  - Utilities: `.layout-container`, `.glass-surface`, `.glass-control`, `.ghost-control`, `.cta`, `.btn-secondary`, `.btn-hero-secondary`, `.chip`, `.hero-badge`, `.section-kicker`, `.hero-glow-primary`, `.hero-glow-accent`, `.media-placeholder-gradient`, `.surface-elevated-card`, `.surface-elevated-card-muted`.
- **CSS Theme & Surface Overrides (`client/styles.css`)**: Three-tier precedence (`src/styles/global.css` `:where()` defaults → `brand.*` → `:root` / `:root[data-theme='dark']` in `client/styles.css`), plus global `ui.surfaceStyle: "editorial-flat"`. Overridable CSS variables: `--theme-bg`, `--theme-surface`, `--theme-surface-hover`, `--theme-fg`, `--theme-muted`, `--theme-border`, `--theme-primary`, `--theme-primary-fg`, `--theme-secondary`, `--theme-secondary-fg`, `--theme-accent`, `--theme-accent-fg`, `--theme-neutral`, `--theme-neutral-fg`, `--theme-info`, `--theme-info-fg`, `--theme-success`, `--theme-success-fg`, `--theme-warning`, `--theme-warning-fg`, `--theme-error`, `--theme-error-fg`, `--theme-hero-base`, `--theme-hero-fg`, `--theme-scrim`, `--theme-glass`, `--theme-glass-hover`, `--theme-glass-border`, `--theme-glass-control`, `--font-sans`, `--font-display`, `--font-mono`, `--leading-body`, `--tracking-display`.
- **Fonts & Commercial Persian Typography (`IRANSansX`, `Yekan Bakh`, `Peyda`)**: Production bundles ONLY each active locale's configured `typography` preset (`DEV_ALL_FONTS=true` for live dev preview across all presets; `bunfig.toml` sets `linker = "hoisted"`). For commercial Persian fonts, place `.woff2` files in `public/fonts/`, uncomment the `@font-face` block in `client/styles.css`, and set `bodyPreset` (`"iransans"|"yekan-bakh"|"peyda"`) in `client/locales.json`.

## 5. Built-In Core Icons (69) & Client Extensions

Use any of the 69 built-in names in `icon:` props, `ui.navigation`, `content.types`, or `<Icon name="..." />`:
`adjustments-horizontal`, `alert-circle`, `alert-triangle`, `arrow-right`, `award`, `bell`, `bolt`, `book-open`, `brand-github`, `brand-instagram`, `brand-linkedin`, `brand-telegram`, `brand-whatsapp`, `brand-x`, `building`, `calendar`, `check`, `chevron-down`, `chevron-left`, `chevron-right`, `chevron-up`, `circle-check`, `clock`, `close`, `cloud-computing`, `code`, `compass`, `copy`, `dots-vertical`, `external-link`, `eye`, `eye-off`, `file`, `filter`, `folder`, `globe`, `headset`, `heart`, `home`, `info`, `layers`, `layout-grid`, `lock`, `mail`, `map`, `map-pin`, `menu`, `minus`, `moon`, `newspaper`, `palette`, `phone`, `photo`, `player-play`, `quote`, `refresh`, `rocket`, `search`, `share`, `shield`, `shopping-bag`, `sparkles`, `star`, `star-filled`, `sun`, `tag`, `user`, `users`, `wand`.

Extend via `client/icons.ts` (`CLIENT_ICONS`, `CLIENT_DIRECTIONAL_ICONS` — auto-bundled into `/icons.svg` sprite) or non-Tabler custom SVGs in `client/ClientIcons.astro` (`ICONS`, `CLIENT_ICON_TABLER_MAP`). Query all active core + client sprite icons or inspect `<Button>` / `<Icon>` props anytime via `npm run ui-kit -- list icons` / `npm run ui-kit -- options --kind=icons --query=<term>` / `npm run ui-kit -- inspect button`. Always render via `<Icon name="..." />`; never paste raw `<svg>`.
