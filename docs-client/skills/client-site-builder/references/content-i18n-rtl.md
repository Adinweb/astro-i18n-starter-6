# Declarative Collections, i18n, RTL & Client Styling

## 1. Schema-Driven Collections (`content.types`)

Declare custom collections (`services`, `products`, `gallery`, `team`, etc.) inside `client/config.json` -> `content.types.<key>`:
- **Field types**: `string`, `text`, `number`, `boolean`, `date`, `url`, `image`, `enum`, `string[]`, `taxonomy[]`.
- **Filter modes**: `single`, `multi`, `select`, `toggle`, `range`.
- **Card config**: `layout` (`grid`, `gallery`, `compact`), `aspectRatio` (`video`, `square`, `portrait`, `auto`), `badgeField`, `badgeLimit`, `metaFields`.

Run after editing `content.types`:
```bash
npm run content:sync          # updates .pages.yml & creates src/content/<key>/
npm run i18n:sync-keys        # scaffolds nav_<key>, field & option keys in client/messages/
npm run content:new <key> <group> -- --title="Title" --publish
```
To hide a built-in collection (`blog` or `projects`), never delete directories — run:
```bash
npm run content:disable projects
```
For custom Zod schema extensions beyond `content.types`, export them from `client/content.ts`.

## 2. Pages, Blog Posts & URL Discipline

- Scaffold pages: `npm run new:page <group> -- --title:en="About" --slug:en="about" --title:fa="درباره ما" --slug:fa="درباره-ما" [--add-to-nav --nav-icon=<name>]`
- Scaffold posts: `npm run new:post <group> -- --title:en="..." --slug:en="..."`
- Never leave placeholder slugs (`-fa`, `-en`); always provide native slugs per locale.
- Default locale has no URL prefix (`/`, `/about/`); secondary locales are prefixed (`/fa/درباره-ما/`).
- Never hardcode `/en/` or `/fa/`. In custom `client/` templates, use documented helpers directly without opening their source files:
```ts
import * as m from '@/paraglide/messages';
import { localizeHref } from '@/i18n/paths';
import { getPageUrl, getContentTypeIndexHref } from '@/libs/content/service';
```
Always call `m.<key>({}, { locale })` inside template execution (never at top-level module scope).

## 3. Two-Tier UI Copy, Locales & Calendars

- Edit only `client/messages/<locale>.json` (never core dictionaries or generated output).
- Sync missing keys and batch-translate:
```bash
npm run i18n:sync-keys -- --dry-run
npm run i18n:sync-keys
npm run i18n:add-batch -- --file=translations.json
```
- Swap default (prefix-less) language: `npm run i18n:set-default fa`
- Add/remove languages (with calendar):
  - `npm run i18n:add-lang -- ar --calendar=islamic-umalqura --with-content --from=en` (`persian` | `gregorian` | `islamic` | `islamic-umalqura`)
  - `npm run i18n:remove-lang -- ar --with-content --force`
- **Single-language site (recommended)**: set `"ui": { "showLanguageSwitcher": false }` in `client/config.json` (optionally `npm run i18n:solo <locale>` to exclude alternate routes from `dist/`).

## 4. RTL Logical CSS & Semantic OKLCH Tokens

- Use logical Tailwind utilities only: `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s-`, `rounded-s-`.
- Never use physical `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`.
- Mirror horizontal gradients: `bg-linear-to-r rtl:bg-linear-l`.
- Never hardcode hex colors inside components; use semantic tokens (`bg-bg`, `bg-surface`, `text-fg`, `text-muted`, `text-primary`, `bg-primary`, `text-primary-fg`, `border-border`).
- Keep `<pre>` and `<code>` LTR.

## 5. Custom CSS, Persian Commercial Fonts & Extra Icons

- **Client CSS & Fonts (`client/styles.css`)**: Add token overrides or uncomment `@font-face` blocks for `IRANSansX`, `Yekan Bakh`, or `Peyda` (place `.woff2` files in `public/fonts/` and set `brand.rtlFontPreset` in `client/config.json`).
- **Extra Icons (`client/icons.ts` + `client/ClientIcons.astro`)**:
  1. Add the icon name to `CLIENT_ICONS` (and `CLIENT_DIRECTIONAL_ICONS` if directional) in `client/icons.ts`.
  2. Import ONLY the deep individual `.mjs` file (`@tabler/icons-astro/dist/esm/icons/<name>.mjs` — never barrel import!) inside `client/ClientIcons.astro`.
  3. Render via `<Icon name="..." />` (`@/components/ui/Icon.astro`). Never paste raw `<svg>` markup.
