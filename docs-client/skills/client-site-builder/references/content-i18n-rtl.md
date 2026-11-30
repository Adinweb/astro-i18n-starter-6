# Declarative Collections, i18n, RTL & Client Styling

## 1. Schema-Driven Collections (`content.types`)

Declare custom collections (`services`, `products`, `gallery`, `team`, etc.) directly inside `client/config.json` -> `content.types.<key>` — no edits to `src/content.config.ts` required:

- Supported field types: `string`, `text`, `number`, `boolean`, `date`, `url`, `image`, `enum`, `string[]`, `taxonomy[]`.
- Supported filter modes: `single`, `multi`, `select`, `toggle`, `range`.
- Supported card config: `layout` (`grid`, `gallery`, `compact`), `aspectRatio` (`video`, `square`, `portrait`, `auto`), `badgeField`, `badgeLimit`, `metaFields`.

Workflow after editing `content.types`:
```bash
npm run content:sync          # updates .pages.yml & creates src/content/<key>/
npm run i18n:sync-keys        # scaffolds nav_<key>, field & option keys in client/messages/
npm run content:new <key> <group> -- --title="Title" --publish
```
To hide a built-in section (`blog` or `projects`), never delete files — run:
```bash
npm run content:disable projects
```

## 2. Pages, Blog Posts & URL Discipline

- Scaffold pages: `npm run new:page <group> -- --title:en="About" --slug:en="about" --title:fa="درباره ما" --slug:fa="درباره-ما" [--add-to-nav --nav-icon=<name>]`
- Scaffold posts: `npm run new:post <group> -- --title:en="..." --slug:en="..."`
- Never use placeholder slugs like `-fa` or `-en`; always provide native slugs per locale.
- Default locale has no URL prefix (`/`, `/about/`); secondary locales are prefixed (`/fa/درباره-ما/`).
- Never hardcode `/en/` or `/fa/` in links or templates — use `localizeHref()`, `getPageUrl()`, or `getContentTypeIndexHref()`.

## 3. Two-Tier UI Copy & Locale Modes

- Never edit `messages/core/*.json` or `src/paraglide/`.
- Sync missing keys automatically and batch-translate into `client/messages/<locale>.json`:
```bash
npm run i18n:sync-keys -- --dry-run
npm run i18n:sync-keys
npm run i18n:add-batch -- --file=translations.json
```
- Swap default (prefix-less) language: `npm run i18n:set-default fa`
- Add/remove languages: `npm run i18n:add-lang -- ar --with-content --from=en` / `npm run i18n:remove-lang -- ar --with-content --force`
- **Single-language site (recommended)**: keep content intact and set `"ui": { "showLanguageSwitcher": false }` in `client/config.json` (optionally run `npm run i18n:solo <locale>` to exclude alternate routes from `dist/`).
- In Astro templates, always call `m.<key>({}, { locale })` inside the template/render body — never at top-level module scope.

## 4. RTL Logical CSS & Semantic OKLCH Tokens

- Always use logical Tailwind properties: `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s-`, `rounded-s-`.
- Never use physical `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`.
- Mirror horizontal gradients: `bg-linear-to-r rtl:bg-linear-l`.
- Never hardcode hex colors inside components; use semantic tokens (`bg-bg`, `bg-surface`, `text-fg`, `text-muted`, `text-primary`, `bg-primary`, `text-primary-fg`, `border-border`).
- Keep code blocks (`<pre>`, `<code>`) LTR.

## 5. Custom CSS, Persian Commercial Fonts & Extra Icons

- **Client CSS & Fonts (`client/styles.css`)**: Add brand token overrides or uncomment `@font-face` blocks for `IRANSansX`, `Yekan Bakh`, or `Peyda` (place `.woff2` files in `public/fonts/` and set `brand.rtlFontPreset` in `client/config.json`).
- **Extra Icons (`client/icons.ts` + `client/ClientIcons.astro`)**:
  1. Add the icon name to `CLIENT_ICONS` (and `CLIENT_DIRECTIONAL_ICONS` if it points along reading direction) in `client/icons.ts`.
  2. Import ONLY the individual `.mjs` module (`@tabler/icons-astro/dist/esm/icons/<name>.mjs` — never barrel import!) inside `client/ClientIcons.astro`.
  3. Render via `<Icon name="..." />`. Never paste raw `<svg>` markup.
