# Verification, Build & Client Handoff Gates

Always pass `--quiet` or `--json` when available to minimize terminal output and save context tokens.

## 1. Fast Development Loop

Run after configuration, content, or `client/` changes:
```bash
npm run check:client       # compiles Paraglide messages + audit:i18n + astro check + doctor (works for custom/solo locales too)
npm run check:quick        # compiles Paraglide messages + tsc --noEmit + Vitest (when core locales en/fa are active)
npm run blocks:catalog -- --check --quiet
```

## 2. Boundary, Schema & i18n Parity Checks

```bash
npm run upstream:check     # verifies 3-tier config, client/ hooks & message parity
npm run upstream:sync -- --source=<dir|tar|git> --dry-run # preview conflict-free core template updates without touching client/
npm run content:sync -- --check
npm run audit:i18n -- --quiet
```

## 3. Production Build & Static Checks

Ensure `.env` sets the production `SITE_URL=https://client-domain.com` and does NOT set `STAGING_NOINDEX=true`:
```bash
npm run build              # compiles messages + audit:i18n + astro build + Pagefind index + dist/_headers + categorized dist/ size report
npm run smoke -- --quiet   # validates HTML, SEO tags, feeds, redirects, security headers & pagination
npm run link:check -- --quiet
```
- **Security Headers & Third-Party Hosts**: Builds automatically emit `X-Frame-Options: DENY` and an active `Content-Security-Policy-Report-Only` policy in `dist/_headers` (`deploy/nginx-headers.conf`, `deploy/.htaccess-headers`). If the client embeds external analytics, maps, Turnstile, or third-party form hosts, verify zero unexpected violations in browser devtools before promoting strict enforcement.
- **DOM & LCP Discipline**: Keep custom `CLIENT_HERO_BLOCKS` free of `data-trig` (use `.hero-enter-lcp` / `.hero-enter`) and keep homepage live body DOM compact (`< 700` nodes outside inert `<template>` fragments).
- **Optimized Media, `public/*` Whitelist & `dist/` Formats**: Store ALL content, brand logo, hero, and `client/` images in `src/assets/` (`"src/assets/..."`). `<ResponsiveImage>` compiles `src/assets/` images to `.webp`, and `astro:build:done` automatically prunes unreferenced raw PNG/JPG duplicates emitted by Vite from `dist/_astro/`. `public/` allows ONLY root icons (`favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-*.png`) plus non-image assets (`_headers`, fonts, PDFs). Any other image in `public/` or root-relative `/...` image path fails `doctor`, `audit:i18n`, and `smoke`. Always pair custom `CLIENT_BLOCKS`/`CLIENT_TEMPLATES` images with container-capped `(min-width: 1280px) <px>` `sizes` and `widths`.

## 4. Strict Client Handoff Gate

Run before delivering the final repository or `dist/` bundle:
```bash
npm run media:optimize -- --dry-run          # migrate any public/uploads/*.png|jpg to src/assets/uploads/*.webp
npm run assets:generate -- --brand-only      # refresh favicons, PWA icons & OG defaults from brand config
npm run doctor:handoff                       # fails on demo leftovers, staging noindex, missing SITE_URL, placeholder slugs, etc.
npm run handoff:report                       # generates HANDOFF-REPORT.md summarizing routes, forms, SEO & blockers
npm run lint                                 # full astro check + tsc --noEmit
```

One-shot verification gates:
```bash
npm run preflight          # messages + catalog + content:sync + upstream:check + audit:i18n + doctor + vitest + build + smoke + link:check
npm run preflight:full     # preflight + Playwright CLS/WCAG QA + Lighthouse audit (requires Chromium)
```

## Blockers Caught by `doctor:handoff`
- Residual `starter-kit/` demo posts, placeholder brand name/author, placeholder social links, or default starter favicons/`og-default.png`.
- Missing `SITE_URL` in `.env`, `STAGING_NOINDEX=true`, or `site.robotsPolicy: "staging-noindex"`.
- Pages with `hero: "none"` (and no `template`) missing a Hero section (`src/components/blocks/` or `CLIENT_HERO_BLOCKS`) or `<h1>` in body, plus custom `CLIENT_BLOCKS` heroes rendering `<h1>`/`<HeroHeadline>` missing from `CLIENT_HERO_BLOCKS`.
- Disallowed `public/*` images (anything outside root `favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-*.png`), root-relative `/...` `<img src>` or image props in MDX/`client/`/config, broken `src/assets/...` paths, or images placed inside `src/content/` instead of `src/assets/`.
- Placeholder slugs (`-fa`, `-en`), missing `description`, missing `imageAlt`, or `[TODO: ...]` untranslated strings.
- Missing `client/messages/*.json` keys, mismatched `site.description` vs `site_description`, or stale `src/paraglide/` (`npm run messages:compile`).
- Active demo/test forms (`<AuthFormCard preview />`, `demo-*`, test webhook URLs), `api.provider: "web3forms"` without key, or analytics enabled with `cookies.enabled: false` without `requireConsent: false` / `allowCookielessWithoutBanner: true`.
- Active `client/cms.json` keys shadowing `client/config.json` (pass `--clear-cms` on `site:apply` if unwanted).
