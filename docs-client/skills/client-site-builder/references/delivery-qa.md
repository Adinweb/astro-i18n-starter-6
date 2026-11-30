# Verification, Build & Client Handoff Gates

Always pass `--quiet` or `--json` when available to minimize terminal output and save context tokens.

## 1. Fast Development Loop

Run after configuration, content, or `client/` changes:
```bash
npm run check:quick        # compiles Paraglide messages + tsc --noEmit + Vitest
npm run blocks:catalog -- --check --quiet
```

## 2. Boundary, Schema & i18n Parity Checks

```bash
npm run upstream:check     # verifies 3-tier config, client/ hooks & message parity
npm run content:sync -- --check
npm run audit:i18n -- --quiet
```

## 3. Production Build & Static Checks

Ensure `.env` sets the production `SITE_URL=https://client-domain.com` and does NOT set `STAGING_NOINDEX=true`:
```bash
npm run build              # compiles messages + audit:i18n + astro build + Pagefind index
npm run smoke -- --quiet   # validates HTML, SEO tags, feeds, redirects & pagination
npm run link:check -- --quiet
```

## 4. Strict Client Handoff Gate

Run before delivering the final repository or `dist/` bundle:
```bash
npm run doctor:handoff     # fails on demo leftovers, staging noindex, missing SITE_URL, placeholder slugs, etc.
npm run handoff:report     # generates HANDOFF-REPORT.md summarizing routes, forms, SEO & blockers
npm run lint               # full astro check + tsc --noEmit
```

Optional full browser & Lighthouse audit (requires Chromium):
```bash
npm run preflight:full     # preflight + Playwright CLS/WCAG QA + Lighthouse audit
```

## Blockers Caught by `doctor:handoff`
- Residual `starter-kit/` demo posts, placeholder brand name/author, or default starter favicons/`og-default.png`.
- Missing `SITE_URL` in `.env`, `STAGING_NOINDEX=true`, or `site.robotsPolicy: "staging-noindex"`.
- Unoptimized `public/uploads/*.png|jpg` images (move to `src/assets/` or convert to `.webp`).
- Placeholder slugs (`-fa`, `-en`), missing `description`, or missing `imageAlt`.
- Missing `client/messages/*.json` keys or `[TODO: ...]` untranslated strings.
- Active `client/cms.json` keys shadowing `client/config.json` (pass `--clear-cms` on `site:apply` if unwanted).
