# CLI Automation Suite Reference

Documents the CLI tools in `scripts/` for provisioning, scaffolding, i18n, media optimization, and delivery QA. Run via `npm`, `pnpm`, or `bun` (`bunfig.toml` configures `linker = "hoisted"`): `npm run <command> -- [options]`.

---

## 1. Provisioning, Wizards & Mode Switching

### 1.1 Client Rebranding (`site:init`)
```bash
npm run site:init -- [--name="Acme Studio"] [--short-name="Acme"] [--desc="..."] [--author="..."] [--email="hello@acme.test"] \
  [--blueprint=corporate|agency|portfolio|medical|catalog|legal] \
  [--preset=indigo|cobalt|emerald|amber|slate|rose] [--primary=#rrggbb] [--accent=#rrggbb] \
  [--font=system|jakarta|manrope|outfit|editorial|vazirmatn|noto-arabic] [--display-font=<preset>] [--locale-font=<loc:preset>] \
  [--logo=path/to/logo.svg] [--logo-dark=path/to/logo-dark.svg] \
  [--og-mode=branded|artwork|default] [--default-theme=system|light|dark] \
  [--default-locale=<code>] [--single-lang|--multi-lang] [--blog=true|false] [--projects=true|false] \
  [--cta-page=<key>] [--github=...] [--twitter=...] [--linkedin=...] [--instagram=...] [--telegram=...] \
  [--business-type=Organization|LocalBusiness|ProfessionalService|MedicalBusiness|Store] \
  [--legal-name="..."] [--phone="..."] [--whatsapp="..."] [--business-telegram="..."] \
  [--address="..."] [--city="..."] [--country="..."] [--working-hours="..."] \
  [--map-url=https://...] [--geo=<lat,lng>] [--clear-cms] [--skip-assets] [--yes]
```
- Writes sparse overrides to `client/config.json`, applies optional `--blueprint` (`scripts/lib/blueprints.mjs`, configuring `content.types` + running `content:sync`), copies `--logo` / `--logo-dark` to `src/assets/brand/`, syncs `site_description` in `client/messages/<targetLocale>.json`, refreshes favicons/OG (unless `--skip-assets`), and warns on shadowing keys in `client/cms.json` (`--clear-cms` resets it). Interactive in TTY; pass `--yes` in CI/scripts.

### 1.2 One-Shot Declarative Provisioner (`site:apply` & `site:wizard`)
```bash
npm run site:apply -- --spec=site-spec.json [--dry-run] [--skip-assets] [--clear-cms] [--json]
npm run site:wizard -- [--list] [--spec=legal|path.json] [--blueprint=<name>] [--write-spec=out.json] [--dry-run] [--skip-assets] [--json] [--yes]
```
- Validates against `scripts/schemas/site-spec.schema.json` (examples in `scripts/schemas/examples/`: `corporate`, `agency`, `medical`, `legal`).
- Supports `blueprint`, `site`, `brand`, `blog`, `business`, `social`, `analytics`, `cookies`, `api`, `redirects`, `ui` (`navigation`, `homeSections`, `topBanner`, `quickContact`, `navbar`, `motion`, `ctaPage`, `showLanguageSwitcher`), `content.types`, `messages`, `pages` (with `nav` + `sections`), `entries`, and `locale` (`defaultLocale`, `solo`). Automatically runs `content:sync`, `i18n:sync-keys`, Paraglide compile, and asset generation. Preview with `--dry-run` first.

### 1.3 Client Mode, Reset, Restore & One-Step Bootstrap
```bash
npm run mode:client -- [--dry-run] [--reset] [--yes]   # Swap root AGENTS.md, docs/, .agents/skills/ -> docs-client/
npm run mode:template -- [--yes]                       # Restore template-dev docs before upstream template commits
npm run mode:status

npm run site:reset -- --yes [--clean-starter] [--clean-nav|--keep-nav] [--keep-client-code] [--clean-aistudio] [--backup[=<dir>]]
npm run site:restore -- [--list] [--dry-run] [--latest|--snapshot=<id>] [--yes]

npm run client:bootstrap -- [--reset] [--seed=all|clean|pages] [--spec=<preset|path>] [--client-docs] \
  [--name="..."] [--blueprint=...] [--logo=logo.svg] [--from-logo=logo.svg] [--site-url=https://...] \
  [--api-provider=web3forms] [--api-url=...] [--contact-url=...] [--newsletter-url=...] \
  [--turnstile-key=...] [--web3forms-key=...] [--handoff] [--yes]
```
- `site:reset` clears `client/config.json`, `client/cms.json`, `deploy/`, logos, and hooks (`--clean-starter` restores clean minimal base via `starter:seed --clean`; `--keep-client-code` preserves `client/{content,icons,ClientIcons,blocks,templates,styles,LayoutHooks,CollectionHooks}`).

---

## 2. Pages, Posts & Custom Content Scaffolding

### 2.1 Static Pages (`new:page` & `remove:page`)
```bash
npm run new:page <page-key> -- [--title="<Title>"] [--desc="<Desc>"] \
  [--title:<locale>="..."] [--desc:<locale>="..."] [--description:<locale>="..."] [--slug:<locale>="<native-slug>"] \
  [--from=<locale>] [--preset=standard|landing] [--hero=none|minimal|default|split] \
  [--hero-background=image-blur|image|backdrop|geometric|none] \
  [--hero-backdrop=glow|grid|dots|orbital|wash|noise|net|aurora|stripes|spotlight|none] \
  [--hero-surface=hero|default|surface|subtle] [--hero-overlay=hero|gradient|dark|subtle] \
  [--container=canvas|contained|prose] [--flush-top|--no-flush-top] [--template=<name>|--no-template] \
  [--image=<path>|none] [--add-to-nav] [--nav-icon=<name>] [--no-nav|--skip-nav] \
  [--data='{...}'|--file=copy.json] [--publish] [--noindex|--no-noindex] [--update] [--sync-frontmatter]
```
- Generates `src/content/pages/<page-key>/<locale>.mdx` + `src/assets/content/pages/<page-key>/<page-key>.png`.
- `--preset=landing` sets `hero: 'none'`, `container: 'canvas'`, `flushTop: true` with starter JSX blocks; `--preset=standard` sets `hero: 'default'`, `container: 'contained'`.
- Registers `nav_<page-key>` (unless `--skip-nav`); `--add-to-nav` adds `{ group }` to `ui.navigation.pages` / header menu.
- `--update --sync-frontmatter` updates shared metadata (`image`, `hero*`, `container`, `flushTop`, `template`) without overwriting MDX body prose.
- **Remove**: `npm run remove:page <page-key> -- [--locale=<loc>] [--no-clean-nav] --force` (group removal deletes `nav_<key>`, prunes `ui.navigation`, recompiles Paraglide, and scans remaining `m.nav_<key>(` calls).

### 2.2 Blog Posts (`new:post` & `remove:post`)
```bash
npm run new:post <group-slug> -- [--title="<Title>"] [--desc="<Desc>"] [--title:<locale>="..."] [--desc:<locale>="..."] \
  [--slug:<locale>="<native-slug>"] [--date="YYYY-MM-DD"] [--from=<locale>] [--category=<cat>] [--tags=<tags>] \
  [--image=<path>|none] [--clone-from=<group>] [--data='{...}'|--file=copy.json] [--publish] [--noindex|--no-noindex] [--update] [--sync-frontmatter]
npm run remove:post <group-slug> -- [--locale=<loc>] --force
```
- Validates ASCII hyphenated taxonomy (`/^[a-z0-9]+(?:-[a-z0-9]+)*$/`). Never ship default placeholder `-fa` slugs or starter "coming soon" body copy (`doctor`/`smoke` reject them).

### 2.3 Content Types (`content:*` & `starter:seed`)
```bash
npm run content:list [-- --json]
npm run content:enable <type> | npm run content:disable <type>   # Writes sparse client/config.json override; never deletes files
npm run content:sync [-- --check | --dry-run]                    # Syncs .pages.yml & src/content/<type>/ folders
npm run content:new <type> <slug> -- [--title="..."] [--desc="..."] [--from=<loc>] [--slug:<loc>="..."] [--image=cover.png|none] [--publish] [--noindex]
npm run content:status [-- --json] [--write=docs/STATUS.md] [--type=<key>]
npm run starter:seed [-- --blueprint=<name> | --clean --yes]
npm run upstream:check
npm run upstream:diff [-- --ref=<git>]
npm run upstream:sync -- --source=<dir|tar|git> [--dry-run] [--yes]
```
- `content:new` forwards `pages`/`blog` to `new:page`/`new:post` and scaffolds `default`/`required` schema fields cleanly for custom `content.types.<key>`.

---

## 3. Language, Translations, Assets & Catalog Tools

```bash
npm run i18n:add-lang -- <locale> --name="<Display>" [--dir="ltr|rtl"] [--html-lang=<bcp47>] [--body-font=...] [--display-font=...] --with-content --from=en
npm run i18n:remove-lang -- <locale> --with-content --force
npm run i18n:set-default <locale> [--allow-draft]
npm run i18n:solo <locale> [--keep-content|--delete-content] [--allow-draft] [--force]   # Or prefer ui.showLanguageSwitcher: false
npm run i18n:add -- --category=<cat> --key=<key> --en="..." --fa="..."
npm run i18n:add-batch -- --file=translations.json   # or --json='{...}'
npm run i18n:extract -- --target=<file-or-dir> --key=<namespace> --auto-add --replace
npm run i18n:sync-keys [-- --dry-run] [--json] [--quiet]
npm run block:adapt -- --file=<path-to-component>
npm run block:override -- <BlockName> [--hero] [--force]
npm run blocks:catalog [-- --check] [--core-only] [--client-only] [--json] [--quiet]
npm run ui-kit -- list [library] | search <q> | get <name> [--source|--format=mdx|yaml|json] | docs <name> | inspect <name> [--include-shared] | example <name> [--variant=...] [--format=mdx|yaml|astro|config] | options [kind] [--query=] | validate [--mdx-file=...] [--json]
npm run ui-kit:mcp                      # Local stdio MCP server (ui_kit_* tools)
npm run assets:generate [-- --from-logo=path/to/logo.svg --brand-only --force]
npm run media:optimize [-- --dry-run] [--quiet] [--json]
```
- `ui-kit` provides live token-efficient component discovery, TypeScript `Props`/enum/nested inspection, variant examples, token/icon lookup, and pre-write MDX/section validation without reading `.md` docs (`npm run ui-kit -- --help`).
- `blocks:catalog` parses AST `Props` across all `104` components (`src/components/{blocks,core,chrome,ui}`) to maintain `< 5 KB` `docs/BLOCKS-API.md` and `docs-client/BLOCKS-REFERENCE.md`.
- `media:optimize` moves legacy `public/uploads/*` raster images into `src/assets/uploads/*.webp` and updates references across `client/` and `src/content/`.
- `scripts/index-pagefind.mjs` runs at the end of `npm run build` (Perso-Arabic normalization + ZWNJ in memory without altering `dist/*.html`) and prints categorized `dist/` sizes (`scripts/lib/dist-assets.mjs`).

---

## 4. Health, Link Crawl & QA Delivery Commands

```bash
npm run check:quick                       # messages:compile + tsc --noEmit + Vitest (--no-isolate)
npm run check:client                      # messages:compile + audit:i18n --quiet + astro check + doctor
npm run audit:i18n [-- --quiet | --json]  # 6-stage i18n, frontmatter, src/assets/* & RTL parity audit
npm run doctor [-- --json]                # No-build readiness check (engines, config, analytics/GDPR, fonts, logos/images, SITE_URL, /downloads/*)
npm run doctor:handoff                    # Escalates readiness warnings (staging noindex, placeholder brand/slugs) to blocking errors
npm run handoff:report [-- --stdout | --json]
npm run build && npm run smoke [-- --quiet | --json] && npm run link:check [-- --quiet | --json]
npm run qa:browser [-- --quick | --strict]    # Playwright layout, CLS <= 0.05, /_astro/*.js <= 180 KB, Axe WCAG 2A/2AA
npm run qa:lighthouse                         # Lighthouse Performance >= 90, Accessibility/BestPractices/SEO >= 95, CLS <= 0.05
npm run verify:cli                            # Isolated sandbox E2E test of CLI suite
node scripts/ci-matrix.mjs [--profile=default-en-fa|multi-de-en-fr-es-ar|solo-de|solo-fa|all] [--in-place] [--json]
npm run preflight                             # Full non-browser verification pipeline
npm run preflight:full                        # preflight + qa:browser + qa:lighthouse
```
- `link:check` crawls `dist/` validating `href`, `src`, `poster`, `srcset`, non-wildcard redirect destinations, `/downloads/*` targets (`scripts/lib/download-links.mjs`), and exact `#fragment` IDs.
