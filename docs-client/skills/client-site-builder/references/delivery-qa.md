# Verification, Build & Client Handoff Gates

Pass `--quiet` or `--json` when available to minimize terminal output.

## 1. Fast Development Loop

```bash
npm run ui-kit -- validate --mdx-file=src/content/pages/<group>/<locale>.mdx [--json]
npm run check:client       # Paraglide compile + audit:i18n --quiet + astro check + doctor
npm run check:quick        # Paraglide compile + tsc --noEmit + Vitest (--no-isolate)
npm run blocks:catalog -- --check --quiet
```

## 2. Boundary, Schema & i18n Parity Checks

```bash
npm run upstream:check     # Verifies 3-tier config, client/ hooks & message parity
npm run upstream:sync -- --source=<dir|tar|git> --dry-run
npm run content:sync -- --check
npm run audit:i18n -- --quiet
```

## 3. Production Build & Static Checks

Ensure `.env` sets production `SITE_URL=https://client-domain.com` without `STAGING_NOINDEX=true`:
```bash
npm run build              # compile + audit + astro build + Pagefind + dist/_headers + categorized size report
npm run smoke -- --quiet   # validates HTML, SEO, feeds, redirects, security headers & single <h1>
npm run link:check -- --quiet
```
- **Security Headers**: Builds emit `X-Frame-Options: DENY` and `Content-Security-Policy-Report-Only` in `dist/_headers` (`deploy/nginx-headers.conf`, `deploy/.htaccess-headers`). Review CSP reports in devtools before promoting strict enforcement if external analytics/maps/Turnstile hosts are configured.
- **DOM, JS & LCP Discipline**: Keep custom `CLIENT_HERO_BLOCKS` free of `data-trig` (`.hero-enter-lcp` / `.hero-enter`), homepage live DOM compact (`< 700` body nodes outside `<template>`), and tracked `/_astro/*.js` `<= 180 KB` (built-in off-fold forms and SearchModal hydrate lazily).
- **Strict `src/assets/*` & `public/*` Rules**: Store ALL content, brand logo, OG (`src/assets/og-default.png`), hero, and `client/` artwork in `src/assets/` (`"src/assets/..."`). `<ResponsiveImage>` compiles to `.webp`, and `astro:build:done` prunes unused raw PNG/JPG duplicates from `dist/_astro/`. `public/` allows ONLY root icons (`favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-*.png`) plus non-image assets (`_headers`, fonts, `/downloads/*`). Other `public/*` images or `/...` image paths fail `doctor`, `audit:i18n`, and `smoke`. Pair custom `CLIENT_BLOCKS`/`CLIENT_TEMPLATES` images with `(min-width: 1280px) <px>`-capped `sizes` and matching `widths`.

## 4. Browser, Lighthouse & Strict Handoff Gates

```bash
npm run media:optimize -- --dry-run          # migrate legacy public/uploads/* -> src/assets/uploads/*.webp
npm run assets:generate -- --brand-only      # refresh favicons, PWA icons & OG defaults from brand config
npm run doctor:handoff                       # blocks demo leftovers, staging noindex, missing SITE_URL, placeholder slugs
npm run handoff:report                       # generates HANDOFF-REPORT.md summarizing routes, forms, SEO & blockers
npm run lint                                 # full astro check + tsc --noEmit
npm run qa:browser [-- --quick | --strict]   # Playwright layout, CLS <= 0.05, /_astro/*.js <= 180 KB, Axe WCAG 2A/2AA
npm run qa:lighthouse                        # Lighthouse Perf >= 90, Accessibility/BestPractices/SEO >= 95, CLS <= 0.05
```

One-shot verification gates:
```bash
npm run preflight          # full non-browser verification suite (check + doctor + knip + vitest + build + smoke + link:check)
npm run preflight:full     # preflight + Playwright browser QA + Lighthouse audit (requires Chromium)
```

## Blockers Caught by `doctor:handoff`
- Residual `starter-kit/` demo copy, placeholder brand name/author/social URLs, or default favicons/`og-default.png`.
- Missing `SITE_URL` in `.env`, `STAGING_NOINDEX=true`, or `site.robotsPolicy: "staging-noindex"`.
- Pages with `hero: "none"` (no `template`) missing a Hero section or `<h1>`, or custom Hero blocks in `CLIENT_BLOCKS` missing from `CLIENT_HERO_BLOCKS`.
- Disallowed `public/*` images, broken `/downloads/*` targets, root-relative `/...` `<img src>` or image props in MDX/`client/`/config, broken `src/assets/...` paths, or images placed directly in `src/content/`.
- Placeholder slugs (`-fa`, `-en`), missing `description` / `imageAlt`, `[TODO: ...]` strings, missing `client/messages/*.json` keys, mismatched `site_description`, or stale `src/paraglide/`.
- Active preview/test forms (`<AuthFormCard preview />`, `demo-*`, test webhook URLs), `web3forms` without key, or consent-gated analytics active when `cookies.enabled: false` without `requireConsent: false` / `allowCookielessWithoutBanner: true`.
- Active `client/cms.json` keys shadowing `client/config.json` (pass `--clear-cms` on `site:apply` if unwanted).
