# Verification, Build & Client Handoff Gates

Use `--quiet` or `--json` flags when running checks to minimize terminal output and save context tokens.

## 1. Fast Development Loop

Run after configuration, content, or `client/` template changes:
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

Ensure `.env` has the production `SITE_URL=https://client-domain.com` and does NOT set `STAGING_NOINDEX=true`:
```bash
npm run build              # compiles messages + audit:i18n + astro build + Pagefind index
npm run smoke -- --quiet   # validates HTML, SEO tags, feeds, redirects & pagination
npm run link:check -- --quiet
```

## 4. Strict Client Handoff Gate

Before delivering the final repository or `dist/` bundle to the client:
```bash
npm run doctor:handoff     # fails on demo leftovers, staging noindex, missing SITE_URL, or placeholder slugs
npm run handoff:report     # writes HANDOFF-REPORT.md summarizing routes, forms, suggested CSP, SEO & blockers
npm run lint               # full astro check + tsc --noEmit
```

Optional full browser & Lighthouse audit (when Chromium is available):
```bash
npm run qa:browser -- --quick # fast mobile/desktop LTR & RTL home check
npm run preflight:full        # preflight + Playwright CLS/WCAG QA + Lighthouse audit
```

## Common Handoff Blockers Caught by `doctor:handoff`
- Residual `starter-kit/` demo posts, enabled starter `ui.topBanner` placeholder copy, or placeholder brand name/author.
- Missing `SITE_URL` in `.env` or `STAGING_NOINDEX=true` left enabled.
- Unoptimized `public/uploads/*` images (run `npm run media:optimize` to migrate them into `src/assets/uploads/` as `.webp` and update references).
- Commercial RTL font preset (`iransans`, `yekan-bakh`, `peyda`) without active `@font-face` or missing `public/fonts/` files.
- Placeholder slugs (`-fa`, `-en`) or missing `description` on published entries.
- Missing `client/messages/*.json` keys or `[TODO: ...]` untranslated strings.
