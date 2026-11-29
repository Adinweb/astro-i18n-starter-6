---
name: "client-site-builder"
description: "Token-efficient workflow, declarative provisioning, YAML page composition, content/i18n/RTL setup, and QA handoff rules for building production client websites with this Astro v7 SSG starter."
---

# Client Site Builder Skill

Execution workflow for branding, populating, composing, and shipping a customer website inside `client/`, `src/content/`, `public/`, and `.env` (zero core edits in `src/`, `app.config.json`, `messages/core/`, or `scripts/`).

## 5-Step Build Sequence

1. **Reset & Inspect Blocks**: Strip starter demo content if present (`npm run site:reset -- --clean-starter --yes`), then check `docs/BLOCKS-REFERENCE.md` before designing pages or writing YAML.
2. **Provision Site Config & Blueprint**: Apply a complete JSON spec with `npm run site:apply -- --spec=site-spec.json --dry-run` → `npm run site:apply -- --spec=site-spec.json` (pass `--skip-assets` while iterating), or run `npm run client:bootstrap` / inspect live via `/__studio/` (`npm run dev`).
3. **Compose Pages & Client Extensions**: Build pages via `ui.homeSections` (`client/config.json`) or page frontmatter `sections: [{ block, props }]` (`SectionComposer.astro`), alternating `surface: "default"` with `"surface"`/`"subtle"`. Use `<CollectionBrowser collection="..." />` for filterable listings, `client/LayoutHooks.astro` & `client/CollectionHooks.astro` for UI slots, `client/templates/index.ts` for bespoke `.astro` views, `client/styles.css` for tokens/commercial Persian fonts, and `client/icons.ts` + `client/ClientIcons.astro` for extra icons.
4. **Sync Collections, Locales & SEO Copy**: Declare custom `content.types.<key>` → `npm run content:sync` → `npm run i18n:sync-keys` → translate `client/messages/*.json` (`npm run i18n:add-batch`). Ensure every published entry has native `--slug:<locale>`, unique `description`, descriptive `imageAlt` on image blocks, and production `SITE_URL` in `.env`.
5. **Verify & Deliver**: Iterate with `npm run check:quick`; gate delivery with `npm run upstream:check`, `npm run content:sync -- --check`, `npm run audit:i18n -- --quiet`, `npm run doctor:handoff`, `npm run build && npm run smoke -- --quiet && npm run link:check -- --quiet`, and `npm run handoff:report`.

## Domain Routing Table

Load only the reference needed for your current step:

| Task / Area | Reference File |
| :--- | :--- |
| **Branding, `site:apply`, Navigation, Top Banner, Forms, Analytics & `.env`** | `references/provisioning-and-config.md` |
| **YAML Page Composition, Heroes, `<CollectionBrowser>`, `client/` Hooks & Templates** | `references/page-composition.md` |
| **Declarative Collections, i18n Keys, Solo Mode, RTL CSS & Custom Icons** | `references/content-i18n-rtl.md` |
| **Fast Checks, Production Smoke Validation & Handoff Gates** | `references/delivery-qa.md` |
| **Full Component Props, Nested Item Schemas & YAML Snippets** | `docs/BLOCKS-REFERENCE.md` |
