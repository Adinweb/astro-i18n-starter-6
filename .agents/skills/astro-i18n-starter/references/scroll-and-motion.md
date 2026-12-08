# Smooth Scroll (Lenis) & ChronoTrig v6.2.0 Scroll Engine Reference

Documents **ChronoTrig v6.2.0** viewport animations, **Lenis** smooth scrolling, pure-CSS hero LCP rules, and GPU/DOM budgets across Astro `<ClientRouter />` navigations.

---

## 1. Architecture & SSOT Files

| File | Responsibility |
| :--- | :--- |
| `scripts/external/chronotrig.min.js` | Zero-dependency **ChronoTrig v6.2.0** FastDOM scroll engine: 2-pass measure/mutate, `IntersectionObserver` gating, `WeakMap` cache, multi-callback `q()` queue (dual `[data-trig]` + `[data-trig-stagger]` settlement), `animationend`/`animationcancel` `willChange` cleanup, `setExternalScroll(bool)`, `rootScrollVars: false` default, `sync(scrollY)`, live `prefers-reduced-motion` listener. |
| `app.config.json` / `client/config.json` | `ui.motionPreset` (`editorial \| snappy \| calm \| none`) + `ui.motion` (`revealDelayMs: 0`, `revealDurationMs: 1600`, `revealDistancePx: 56`, `revealSmallDistancePx: 18`, `revealEasing`, `staggerStepMs: 80`, `staggerMode: 'linear'`, `rootMargin: '0px 0px -8% 0px'`, `mobileBehavior: 'lightweight'`, `smoothScroll: false`, `smoothScrollLerp: 0.125`), exposed zero-Zod via `CLIENT_MOTION_CONFIG` (`src/libs/config/client.ts`). |
| `src/layouts/BaseLayout.astro` | Writes `--trig-*` CSS vars from `ui.motion` onto `<html style>`, sets `data-motion-preset`, executes `resolveMotion()` in `<head>` (`'reduced'` when `motionPreset === 'none'` or OS/user reduced motion), forwards LCP `preloadImage`, and loads `navbar.ts`, `lenis.ts`, `chronotrig.ts`. |
| `src/styles/chronotrig.css` | Scopes reveals under `.js [data-trig]`, provides presets (`.fadeInUpSm`, `.blurIn`, `.clipUp`, `.clipStart`), additive modifiers (`.trig-delay-*`, `.trig-duration-*`, `.trig-ease-*`), `.trig-stagger-settled`, and flattens motion under `html[data-motion="reduced"]`, `.chronotrig-mobile-disabled`, and `@media print`. |
| `src/scripts/chronotrig.ts` | TypeScript API & lifecycle coordinator: auto-tags `.prose` headings (`data-trig` + `data-trig-once="true"`), syncs `CLIENT_MOTION_CONFIG`, propagates `data-trig`/`data-trig-once`/`data-trig-root-margin` to stagger items without overwriting harmonic delays, runs `setupChronoTrig()` + `refresh()` via `requestIdleCallback` (with `astro:before-swap` cleanup), and exports `refreshChronoTrig()` & `replayStaggerGrid()`. |
| `src/scripts/lenis.ts` | Activates Lenis ONLY on desktop (`min-width: 768px`) via `requestIdleCallback` when `CLIENT_MOTION_CONFIG.smoothScroll` is `true`; calls `setExternalScroll(true)` (`false` on destroy), `sync(instance.scroll)`, dynamic `#hash` `getHeaderOffset()`, and destroys cleanly on `astro:before-swap`. |
| `src/styles/global.css` | `html { scroll-behavior: auto; }`, dynamic `scroll-padding-top`, `body { overflow-x: clip; }` (keeps `position: sticky` working inside pins), `.content-auto` (`content-visibility: auto; contain-intrinsic-size: auto 700px`), and pure-CSS `.hero-enter-lcp` / `.hero-enter` / `.hero-delay-100..250`. |

---

## 2. Progressive Enhancement (`.js [data-trig]`) & Single Reveals

Never use `display: none` or unscoped `opacity-0` for scroll reveals:
1. `<head>` sets `<html class="js">` before first paint (`resolveMotion()` sets `html[data-motion="reduced" | "full"]`).
2. `.js [data-trig]` starts at `opacity: 0; transform: translate3d(0, var(--trig-distance, 56px), 0);`.
3. Entering the viewport toggles `.trig` (`animation-delay: calc(var(--trig-reveal-delay, 0ms) + var(--trig-reveal-offset, 0ms))`); `data-trig-once="true"` releases `will-change: auto` and unobserves.
4. Failsafe removes `.js` if ChronoTrig fails to initialize so content never remains hidden.

- **Modern & Classic Presets**: `.fadeInUpSm` (`18px`), `.blurIn` (downgrades to crisp `.fadeInUpSm` in mobile `lightweight`), `.clipUp`, `.clipStart` (logical inline wipe), `.fadeIn`, `.fadeInUp`, `.fadeInDown`, `.zoomIn`, `.zoomOut`, `.trig-directional`.
- **Modifiers**: `.trig-delay-100..1000` (never `data-trig-delay`), `.trig-duration-300..2000`, `.trig-ease-smooth|spring|bounce|in-out`, `.trig-reactive-*`.
- **Directional RTL Safety**: Always use `data-trig-direction="start"` or `"end"` (never `"left"` / `"right"`).

---

## 3. Harmonic Stagger Cascades (`[data-trig-stagger]`) & Dynamic Grids

Put `data-trig-stagger data-trig-once="true"` on the grid/list parent (`data-trig-stagger-mode="linear|wave|center|reverse"`, `data-trig-stagger-delay="0.06"`, mobile `lightweight` clamps step `<= 0.04s`). Settled items mark `.trig-stagger-settled` + `data-trig-settled="true"` so `scan()` never replays completed one-shots on `refresh()`.

- **Appended DOM Nodes**: Call `refreshChronoTrig()` after appending cards.
- **Filter Visibility Changes**: When client filters toggle `[hidden]` (`BlogIndexView`, `CollectionBrowser`, `ImageGallerySection`, `ProductShowcaseGrid`) and `visibilityChanged` is true, call `replayStaggerGrid(grid)` (resets via `window.chronoTrig.resetStagger(grid)`, flushes layout, waits 2 RAFs, calls `refreshChronoTrig()`). Set `data-trig-root-margin="0px"` on grids right below tall heroes.
- **Mounted Tabs**: Never call `refreshChronoTrig()` on mounted tab switches (`SwipeableTabs`, `FeatureTabsSection`).
- **Inner Hover Wrappers**: Put CSS `transition` utilities on inner card children, never directly on `[data-trig]` roots.

---

## 4. Pinned Sections, Timelines & Continuous Variables

- **Pins (`[data-trig-pin]`)**: Populates `--trig-pin-progress`, `--trig-pin-t`, `--trig-pin-deg`, `--trig-pin-px`, `data-pin-phase="before|pinned|after"`. Supports `data-trig-pin-distance`, `data-trig-pin-media`, `data-trig-disable-mobile`, `data-trig-pin-horizontal`. Always keep `overflow-x: clip` (never `hidden`) on ancestors.
- **Timelines (`[data-trig-timeline]`)**: JSON checkpoints (`at`, `x`, `y`, `z`, `scale`, `rotate`, `rotateX`, `rotateY`, `opacity`, `blur`, `ease`); auto-syncs to parent `--trig-pin-t`, drops 3D/blur on mobile `lightweight`.
- **Variables & Milestones**: `data-trig-var="true"`, `data-trig-pixels="true"`, `data-trig-degrees="true"`, `data-trig-global="true"` (with `id`); `rootScrollVars: false` stays off by default to avoid `:root` style recalc churn.
- **Engine API (`window.chronoTrig`)**: `refresh()`, `scan()`, `subscribe(cb)`, `sync(scrollY?)`, `setExternalScroll(bool)`, `isExternalScroll()`, `setRoot(el)`, `getFrameMetrics()`, `setLerp(v)`/`getLerp()`, `setMobileBehavior(m)`/`getMobileBehavior()`, `setDebugMarkers(bool)`, `isMobile()`, `isDisabled()`, `getLastUpdateMs()`, `trigScroll(sync?)`, `destroy()` (v6.2.0 has no `onScroll()`/`onResize()`).

---

## 5. LCP Hero, Performance & DOM Guardrails

1. **Zero `data-trig` in Hero Components (`blocks.test.ts`)**: `HomeHero`, `LandingHeroSplit`, `HeroCenteredEditorial`, `HeroDashboardShowcase`, `HeroCommandCli`, `HeroInteractivePrompt`, `HeroProofMarquee`, `HeroFloatingOrbSplit`, `PageHero`, `PageHeader`, `HeroHeadline`, and `HeroCopy` MUST NOT use `data-trig`, `data-trig-stagger`, or `data-hero-immediate`. Use pure-CSS `.hero-enter-lcp` (`opacity: 1` from byte 0), `.hero-enter`, `.hero-delay-100..250`, `<UiProgress immediate />`, and `HERO_MEDIA_PRESETS` `<link rel="preload" as="image" fetchpriority="high">`.
2. **One-Shot Below Fold**: Always add `data-trig-once="true"` on below-the-fold reveals and staggers.
3. **No Heavy Blur Layers**: Never use `blur-2xl` / `blur-3xl` glow divs — use radial gradients `.hero-glow-primary` / `.hero-glow-accent`, and avoid nested `backdrop-blur`.
4. **Viewport-Gate Continuous Motion**: Scrubbers (`ParallaxSection` via `data-parallax-active="true"`), `UiProgress` (`scaleX`), and `TestimonialMarquee` must pause off-screen via `IntersectionObserver` and honor `html[data-motion="reduced"]`.
5. **Lazy Chrome, Forms & DOM Budget**: Batch DOM reads before writes (`navbar.ts`), inflate closed `<dialog>`/`CookieConsent` panels from `<template>`, keep off-fold forms (`ContactForm`, `NewsletterBanner`, `AuthFormCard`) on `registerLazyHydration()` (`src/libs/api/lazy-hydrate.ts`), keep `prefetch: false`, target **`< 700` live homepage body DOM nodes** and **`<= 180 KB` `/_astro/*.js` payload**.
6. **Lazy Media & `.content-auto`**: Set `loading="lazy"` on below-the-fold `<Image>` elements; keep `.content-auto` enabled by default on `<PageSection>` (`contentAuto = true`, auto-skipped on `bleed`, first non-hero bands, and `ParallaxSection` `contentAuto={false}`) and chrome footers.
7. **Scroll Containers**: Add `data-lenis-prevent` on scrollable overlays/modals (`overflow-y-auto`).
