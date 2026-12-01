---
name: "client-site-builder"
description: "Token-efficient workflow for branding, provisioning, YAML page composition, custom header/page templates, declarative collections, i18n/RTL setup, and QA handoff when building client websites with this Astro v7 SSG starter."
---

# Client Site Builder Skill

Build and ship a production client website inside `client/`, `src/content/`, `src/assets/`, `public/`, and `.env`.

## Context & Core-Isolation Rules

- **NEVER read, grep, or edit locked UI/core layers**: `src/components/{ui,core,chrome,blocks}/`, `src/layouts/`, `src/views/`, `src/pages/`, `src/libs/`, `src/styles/`, `src/i18n/`, `src/scripts/`, `src/paraglide/`, `src/content.config.ts`, `app.config.json`, `astro.config.mjs`, `messages/core/`, or `scripts/`.
- **Do not browse `src/` or `scripts/`** to discover props or CLI flags — read `docs/BLOCKS-REFERENCE.md` and the single reference file needed for your active step.

## 5-Step Build Sequence

1. **Reset & Check Blocks**: Strip demo content (`npm run site:reset -- --clean-starter --yes`), then read `docs/BLOCKS-REFERENCE.md` before designing pages or writing YAML.
2. **Provision Site Config**: Apply a JSON spec via `npm run site:apply -- --spec=site-spec.json --dry-run` → `npm run site:apply -- --spec=site-spec.json` (pass `--skip-assets` while iterating), or run `npm run client:bootstrap` / use `/__studio/` (`npm run dev`). Supports `brand.logo.byLocale`, `locale.calendar`, `api.endpoints.<key>`, and blueprints.
3. **Compose Pages, Custom Blocks & Templates**: Build pages with `ui.homeSections` (`client/config.json`) or page frontmatter `sections: [{ block, props }]`, alternating `surface: "default"` with `"surface"`/`"subtle"`. Build or override section blocks in `client/blocks/` (`CLIENT_BLOCKS` / `CLIENT_HERO_BLOCKS` in `client/blocks/index.ts`), override header/drawer/footer via `CLIENT_LAYOUT_TEMPLATES` (`header`, `mobileDrawer`, `footer`), override default/named page views via `CLIENT_PAGE_TEMPLATES` (`default`, `home`, `<name>`) and collections via `CLIENT_COLLECTION_TEMPLATES`, or inject `<CollectionBrowser />`, `client/LayoutHooks.astro`, `client/CollectionHooks.astro`, `client/styles.css`, and `client/icons.ts` + `client/ClientIcons.astro`.
4. **Sync Collections, Locales & SEO**: Declare `content.types.<key>` → `npm run content:sync` → `npm run i18n:sync-keys` → translate `client/messages/*.json` (`npm run i18n:add-batch`). Ensure native `--slug:<locale>`, unique `description`, descriptive `imageAlt`, and production `SITE_URL` in `.env`.
5. **Verify & Deliver**: Iterate with `npm run check:quick`; gate delivery with `npm run upstream:check`, `npm run content:sync -- --check`, `npm run audit:i18n -- --quiet`, `npm run doctor:handoff`, `npm run build && npm run smoke -- --quiet && npm run link:check -- --quiet`, and `npm run handoff:report`.

## Domain Routing Table

Load ONLY the single reference needed for your current step:

| Task / Area | Reference File |
| :--- | :--- |
| **Branding, `site:apply`, Navigation, Top Banner, Forms, Analytics & `.env`** | `references/provisioning-and-config.md` |
| **YAML Composition, Custom Blocks (`CLIENT_BLOCKS`), Custom Header/Footer & Templates, Hooks** | `references/page-composition.md` |
| **Declarative Collections, i18n, Calendars, RTL CSS, Fonts & Icons** | `references/content-i18n-rtl.md` |
| **Fast Checks, Production Smoke Validation & Handoff Gates** | `references/delivery-qa.md` |
| **Full Block Props, Nested Item Schemas & YAML Examples** | `docs/BLOCKS-REFERENCE.md` |
