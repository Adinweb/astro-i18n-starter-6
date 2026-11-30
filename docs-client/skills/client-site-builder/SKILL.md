---
name: "client-site-builder"
description: "Token-efficient workflow, declarative provisioning, YAML page composition, content/i18n/RTL setup, and QA handoff rules for building production client websites with this Astro v7 SSG starter."
---

# Client Site Builder Skill

Workflow for building a production client site strictly inside `client/`, `src/content/`, `src/assets/`, `public/`, and `.env`.

> **Black-Box Rule:** **Do NOT read or edit core files** (`src/components/`, `src/layouts/`, `src/views/`, `src/pages/`, `src/libs/`, `src/styles/`, `src/i18n/`, `app.config.json`, `messages/core/`, `scripts/`, `docs-human/`). All schemas, tokens, built-in icon names, hook signatures, and block props are provided in `docs/BLOCKS-REFERENCE.md` and the 4 `references/` files below.

## Choose Setup Path

- **Path A — One-Shot Spec (Fastest for AI)**: Run `npm run site:reset -- --clean-starter --yes`, write a `site-spec.json` using `references/provisioning-and-config.md`, preview with `npm run site:apply -- --spec=site-spec.json --dry-run`, then apply.
- **Path B — Incremental CLI**: Run `npm run client:bootstrap` (or `site:init`), then add collections/pages/copy via `content:sync`, `new:page`, `new:post`, `content:new`, `i18n:sync-keys`, and `i18n:add-batch`.

## 5-Step Build Sequence

1. **Clean & Plan Blocks**: Remove starter demo content (`npm run site:reset -- --clean-starter --yes`). Read `docs/BLOCKS-REFERENCE.md` to pick section blocks and check exact prop names before writing config or MDX.
2. **Provision Config, Brand & Navigation**: Configure `site` (including custom `author`, `contactEmail`, `socialImage`), `brand` (+ logo/favicons via `assets:generate -- --brand-only`), `business`, `ui.navigation`, `api`, `analytics`, and `.env` via `site:apply` or `client/config.json` (`references/provisioning-and-config.md`).
3. **Compose Pages & Custom Hooks**: Build homepage and inner pages with YAML `sections:` (alternating `surface: "default"` and `"surface"`/`"subtle"`), embed `<CollectionBrowser />` or interactive showcases, and add any custom markup only in `client/LayoutHooks.astro`, `client/CollectionHooks.astro`, or `client/templates/` (`references/page-composition.md`).
4. **Sync Collections, Locales & Assets**: Declare `content.types.<key>` → `npm run content:sync` → `npm run i18n:sync-keys` → translate `client/messages/*.json` (`npm run i18n:add-batch`, keeping `site_description` synced with `site.description`). Set native `--slug:<locale>`, unique `description`, `imageAlt`, `src/assets/` images, and production `SITE_URL` in `.env` (`references/content-i18n-rtl.md`).
5. **Verify & Deliver**: Iterate with `npm run check:quick`; gate delivery with `upstream:check`, `content:sync -- --check`, `audit:i18n -- --quiet`, `doctor:handoff`, `build && smoke -- --quiet && link:check -- --quiet`, and `handoff:report` (`references/delivery-qa.md`).

## Reference Routing Table

Load **only** the reference file needed for your current step:

| Task / Area | Reference File |
| :--- | :--- |
| **`site:apply` spec, `client/config.json` fields/enums, `ui.navigation`, Top Banner, Forms, Analytics & `.env`** | `references/provisioning-and-config.md` |
| **Page frontmatter, YAML `sections:`, `<CollectionBrowser>`, `client/*Hooks.astro` & `client/templates/`** | `references/page-composition.md` |
| **Collections (`content.types`), i18n keys, calendars, RTL CSS, `--theme-*` tokens, Persian fonts & 69 built-in icons** | `references/content-i18n-rtl.md` |
| **Fast dev checks, `doctor:handoff` blockers, production smoke & link checks** | `references/delivery-qa.md` |
| **Exact props, nested item fields & YAML snippets for all 29 blocks, 4 showcases & 8 UI helpers** | `docs/BLOCKS-REFERENCE.md` |
