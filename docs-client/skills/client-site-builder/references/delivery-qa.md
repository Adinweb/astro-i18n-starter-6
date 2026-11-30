# Verification, Build & Client Handoff Gates

Use `--quiet` or `--json` flags when running checks to minimize terminal output and save context tokens.

## 1. Clean Reset (Before Starting a Fresh Client Site)

```bash
npm run site:reset -- --clean-starter --yes
# Optional thorough cleanup flags: --clean-uploads --clean-messages --clean-aistudio
```

## 2. Fast Development Loop

Run after configuration, content, or `client/` template changes:
```bash
npm run check:quick        # compiles messages + tsc --noEmit + Vitest
npm run blocks:catalog -- --check --quiet
```

## 3. Boundary, Schema & i18n Parity Checks

```bash
npm run upstream:check     # verifies 3-tier config, client/ hooks & message parity
npm run content:sync -- --check
npm run audit:i18n -- --quiet
```

## 4. Production Build & Static Checks

Ensure `.env` sets production `SITE_URL=https://client-domain.com` and does NOT set `STAGING_NOINDEX=true`:
```bash
npm run build              # compiles messages + audit:i18n + astro build + Pagefind index
npm run smoke -- --quiet   # validates HTML, SEO tags, feeds, redirects & pagination
npm run link:check -- --quiet
```

## 5. Strict Client Handoff Gate

Before delivering the final repository or `dist/` bundle:
```bash
npm run doctor:handoff     # fails on demo leftovers, staging noindex, missing SITE_URL, or placeholder slugs
npm run handoff:report     # writes HANDOFF-REPORT.md summarizing routes, forms, CSP, SEO & blockers
npm run lint               # full astro check + tsc --noEmit
```

Optional browser & Lighthouse checks (when Chromium is available):
```bash
npm run qa:browser -- --quick
npm run preflight:full
```

## Common Handoff Blockers (`doctor:handoff`)
- Residual demo posts, enabled starter `ui.topBanner` placeholder copy, or placeholder brand/author names.
- Missing `SITE_URL` in `.env` or `STAGING_NOINDEX=true` still active.
- Unoptimized `public/uploads/*` images (run `npm run media:optimize` to migrate into `src/assets/uploads/` as `.webp`).
- Commercial RTL font preset (`iransans`, `yekan-bakh`, `peyda`) missing `@font-face` in `client/styles.css` or `.woff2` files in `public/fonts/`.
- Placeholder slugs (`-fa`, `-en`), missing `description` on published entries, or `[TODO: ...]` / missing keys in `client/messages/*.json`.
