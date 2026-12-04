# Smooth Scroll (Lenis) & ChronoTrig v6.2.0 Scroll Engine Reference

This reference documents how to animate elements across Astro views, reusable components, and `.mdx` content pages using **ChronoTrig v6.2.0** and **Lenis** smooth scrolling, while preserving 100% RTL/LTR symmetry, progressive enhancement, zero Cumulative Layout Shift (CLS), and Astro `<ClientRouter />` compatibility.

---

## 1. Architecture & SSOT Files

| File | Responsibility |
| :--- | :--- |
| `scripts/external/chronotrig.min.js` | Zero-dependency **ChronoTrig v6.2.0** FastDOM CSS scroll engine (2-pass measure/mutate, IntersectionObserver gating, WeakMap caching, multi-callback `q()` settlement queue for dual `[data-trig]` + `[data-trig-stagger]` elements, `animationend`/`animationcancel` `willChange` release, `setExternalScroll(bool)` / `isExternalScroll()`, `rootScrollVars: false` default, `sync(scrollY)`, `autoInit: true`). Drives `[data-trig]`, `[data-trig-pin]`, `[data-trig-stagger]`, `[data-trig-timeline]`, continuous variables (`--trig`, `--trig-px`, `--trig-deg`), body milestone classes, and live OS `prefers-reduced-motion` listeners. |
| `app.config.json` / `client/config.json` (`ui.motionPreset` & `ui.motion`) | Central SSOT for reveal timing, distance, easing, stagger step & mode, default `rootMargin`, `mobileBehavior`, and Lenis smooth-scroll settings (`ui.motionPreset`: `'editorial' | 'snappy' | 'calm' | 'none'`, defaulting to `'editorial'` with `revealDelayMs: 0`, `revealDurationMs: 1600`, `revealDistancePx: 56`, `revealSmallDistancePx: 18`, `revealEasing`, `staggerStepMs: 80`, `staggerMode: 'linear'`, `rootMargin`, `mobileBehavior: 'lightweight'`, `smoothScroll: false`, `smoothScrollLerp: 0.125`). Explicit keys in `client/config.json` / `client/cms.json` override the selected preset via `resolveEffectiveMotionFromLayers()`, validated at build time in `src/libs/config/app.ts` and exposed zero-Zod to browser scripts via `CLIENT_MOTION_CONFIG` in `src/libs/config/client.ts` (`defaults.ts`). |
| `src/layouts/BaseLayout.astro` | Emits `--trig-reveal-delay`, `--trig-duration`, `--trig-ease`, `--trig-distance`, and `--trig-distance-sm` from `ui.motion` onto `<html style>`, sets `data-motion-preset={ui.motionPreset}`, bundles `import "@scripts/external/chronotrig.min.js";` via Vite, executes `resolveMotion()` in `<head>` (returns `'reduced'` immediately when `motionPreset === 'none'`, otherwise checks `localStorage.motion` and OS `prefers-reduced-motion: reduce`), forwards optional LCP `preloadImage` hints to `<Seo />`, and imports `src/scripts/navbar`, `src/scripts/lenis`, and `src/scripts/chronotrig`. |
| `src/styles/chronotrig.css` | Scopes all entrance states strictly under `.js [data-trig]`, provides calibrated presets (`.fadeInUpSm`, `.blurIn`, `.clipUp`, `.clipStart`, etc.) and additive utility modifiers (`.trig-delay-*` via `--trig-reveal-offset`, `.trig-duration-*`, `.trig-ease-*`, `.trig-reactive-*`), handles logical RTL directions and settled stagger items (`.trig-stagger-settled`), and flattens reveals/pins/timelines for `html[data-motion="reduced"]`, `body.chronotrig-mobile-disabled`, and `@media print`. |
| `src/scripts/chronotrig.ts` | Full v6.2.0 TypeScript declarations (`setExternalScroll`, `isExternalScroll`, `sync`, `refresh`, `resetStagger`, `version`) and client lifecycle coordinator. Auto-tags `.prose` headings (`data-trig` + `data-trig-once="true"`), syncs `CLIENT_MOTION_CONFIG.mobileBehavior` / `rootMargin` / `staggerStepMs` / `staggerMode`, propagates `data-trig`, `data-trig-once`, and inherited `data-trig-root-margin` to stagger children without clobbering `wave`/`center`/`reverse` delays, schedules `setupChronoTrig()` + `window.chronoTrig.refresh()` via `requestIdleCallback` (with `astro:before-swap` idle cancellation) on load and `astro:page-load`, and exports `refreshChronoTrig()` plus `replayStaggerGrid()` for synchronized filter-change stagger replays. |
| `src/scripts/lenis.ts` | Reads `CLIENT_MOTION_CONFIG.smoothScroll` (defaults to `false`) & `smoothScrollLerp` (`0.125`), gates Lenis activation strictly to desktop viewports (`window.matchMedia('(min-width: 768px)')`) and defers initialization via `requestIdleCallback` (with `astro:before-swap` cleanup), calls `window.chronoTrig.setExternalScroll?.(true)` on init (`false` on destroy) to eliminate duplicate passive scroll listeners, syncs Lenis ticks via `window.chronoTrig.sync(instance.scroll)`, intercepts same-page `#hash` links in the capture phase using dynamic `getHeaderOffset()` (from `header[data-site-header]` / `ui.navbar`), isolates nested scroll containers, and honors `data-motion="reduced"`. |
| `src/styles/global.css` | Sets `html { scroll-behavior: auto; }` (preventing Lenis conflict), dynamic `scroll-padding-top` matching sticky navbar height, `.site-header` / `.main-header-clearance` variables, `body { overflow-x: clip; }` (crucial so `position: sticky` inside `[data-trig-pin]` is never broken), `.content-auto` (`content-visibility: auto; contain-intrinsic-size: auto 700px`), and pure-CSS `.hero-enter-lcp` (GPU transform-only entrance preserving `opacity: 1` for hero headlines, copy, and LCP hero media) / `.hero-enter` / `.hero-delay-100..250` keyframes with reduced-motion and `@media print` fallbacks. |

---

## 2. Progressive Enhancement & The `.js` Reveal Contract

**Never use `hidden` / `display: none` or unscoped `opacity-0` for scroll entrance.**

Hiding elements with `display: none` collapses their bounding box to `0×0`, breaking `IntersectionObserver` detection, causing layout shifts (CLS), and breaking anchor offsets. Instead, ChronoTrig keeps elements in natural layout flow and animates GPU compositor properties (`opacity`, `transform`, `clip-path`):

```text
1. <head> & <html>      : Adds <html class="js"> synchronously before first paint and applies `ui.motion` CSS vars
                          (`--trig-reveal-delay: 0ms`, `--trig-duration: 1600ms` / `1.6s` default in app.config.json, etc.).
2. .js [data-trig]     : Initial state in chronotrig.css: opacity: 0; transform: translate3d(0, var(--trig-distance, 56px), 0);
3. ChronoTrig Observer : Adds .trig (+ trig-up / trig-down) when entering viewport (rootMargin `ui.motion.rootMargin`).
4. .js [data-trig].trig: Runs `trig-reveal-up` for `var(--trig-duration)` on `var(--trig-ease)` with
                          `animation-delay: calc(var(--trig-reveal-delay, 0ms) + var(--trig-reveal-offset, 0ms))`
                          and dynamic `will-change` cleanup on completion.
5. Reveal-Once         : Add `data-trig-once="true"` to trigger once, release `will-change: auto`, and unobserve
                         automatically (0% scroll overhead on long pages).
6. Failsafe            : If ChronoTrig never initializes, setupChronoTrig() removes `.js` so content never stays hidden.
```

---

## 3. Standard Reveals, `data-trig-once` & Ready-Made Presets

### Declarative Single Elements
```astro
<!-- Replayable entrance (default: replays when re-entering viewport) -->
<div class="max-w-3xl" data-trig>
  <h1 class="text-4xl font-extrabold text-fg">Main Title</h1>
</div>

<!-- One-shot entrance: triggers once, releases will-change, unobserves -->
<section class="fadeInUpSm rounded-2xl border border-border bg-surface p-6" data-trig data-trig-once="true">
  <h2>Appears cleanly once</h2>
</section>
```

### Automatic Heading Reveals in `.mdx`
In `src/scripts/chronotrig.ts`, `.prose h2`, `.prose h3`, `.prose h4`, `.prose .section-kicker`, and `[data-prose-reveal]` elements are automatically tagged with `data-trig` during `setupChronoTrig()`.

### v6.2.0 Presets & Utility Modifiers (`src/styles/chronotrig.css`)
All presets remain strictly scoped under `.js [data-trig]` for Zero-CLS and Print/No-JS safety:
* **Modern Reveals**:
  * `.fadeInUpSm` — Subtle `18px` upward entrance (ideal for SaaS copy and UI cards)
  * `.blurIn` — Blur-to-sharp entrance (automatically degrades to crisp `.fadeInUpSm` under `body.chronotrig-mobile-lightweight`)
  * `.clipUp` — Bottom-to-top `clip-path` wipe
  * `.clipStart` — Logical inline-start clip-path wipe (`left -> right` in LTR, `right -> left` in RTL)
* **Classic Presets**: `.fadeIn`, `.fadeInUp`, `.fadeInDown`, `.zoomIn`, `.zoomOut`, `.trig-directional` (uses `body.trig-scroll-up` vs `trig-scroll-down`)
* **Delay Modifiers**: `.trig-delay-100`, `.trig-delay-150`, `.trig-delay-200`, `.trig-delay-300`, `.trig-delay-400`, `.trig-delay-500`, `.trig-delay-600`, `.trig-delay-800`, `.trig-delay-1000` (updates `--trig-reveal-offset`, which composes additively on top of global `--trig-reveal-delay` from `ui.motion.revealDelayMs`)
* **Duration Modifiers**: `.trig-duration-300`, `.trig-duration-500`, `.trig-duration-700`, `.trig-duration-1000`, `.trig-duration-1500`, `.trig-duration-2000`
* **Easing Modifiers**: `.trig-ease-smooth`, `.trig-ease-spring`, `.trig-ease-bounce`, `.trig-ease-in-out`
* **Reactive Shortcuts**: `.trig-reactive-x`, `.trig-reactive-x-reverse`, `.trig-reactive-y`, `.trig-reactive-rotate`, `.trig-reactive-px`
* **Global Config (`ui.motionPreset` & `ui.motion`)**: Pick a one-line motion personality (`"motionPreset": "editorial" | "snappy" | "calm" | "none"`) or fine-tune individual fields (`revealDelayMs`, `revealDurationMs`, `revealDistancePx`, `revealSmallDistancePx`, `revealEasing`, `staggerStepMs`, `staggerMode`, `rootMargin`, `mobileBehavior`, `smoothScroll`, `smoothScrollLerp`) in `client/config.json`. All built-in banners and split/grid sections follow this SSOT rhythm uniformly (with optional `staggerMode` prop override on `PartnerLogos` / `ProofStatsRow`).

---

## 4. Directional Entrances & RTL-Native Discipline

When elements slide horizontally, **never use physical `left` or `right`**. Always use logical directions `start` and `end` (or `.clipStart` for clip wipes):

```astro
<!-- Enters from reading start (left in LTR, right in RTL) -->
<aside data-trig data-trig-direction="start" class="p-6">
  <h3>Sidebar Note</h3>
</aside>

<!-- Enters from reading end (right in LTR, left in RTL) with 100ms delay -->
<aside data-trig data-trig-direction="end" class="trig-delay-100 p-6">
  <p>Callout box</p>
</aside>
```

---

## 5. Harmonic Stagger Cascades (`[data-trig-stagger]`)

Wrap cards, list items, or spans in `[data-trig-stagger]`. ChronoTrig v6.2.0 targets `[data-trig-stagger-item], :scope > *`, writes `--stagger-index`, `--stagger-delay`, `--stagger-total`, `--child-progress`, `--child-percent`, toggles `.trig-stagger-active`, queues multiple settlement callbacks in `q()` (`c: Function[]`) so elements carrying both `[data-trig]` and parent `[data-trig-stagger]` always finalize both `data-trig-settled="true"` and `.trig-stagger-settled`, and checks `.trig-stagger-settled` + `data-trig-settled="true"` in `scan()` so settled one-shots never replay on `refresh()`.

* **Harmonic Modes (`data-trig-stagger-mode`)**:
  * `linear` *(default)*: `0 -> 1 -> 2 -> ...`
  * `wave`: Sine curve across items
  * `center`: Radiates outward from the center item
  * `reverse`: Last item triggers first
* **One-Shot Staggers**: Add `data-trig-once="true"` on the `[data-trig-stagger]` container to animate once and unobserve after completion (`setupChronoTrig()` automatically propagates `data-trig-once="true"` when auto-tagging children).
* **Mobile Clamp**: In `lightweight` mode on mobile/tablet, ChronoTrig automatically clamps stagger step delays to `<= 0.04s`.

```astro
<div
  class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
  data-trig-stagger
  data-trig-stagger-mode="center"
  data-trig-stagger-delay="0.08"
  data-trig-once="true"
>
  <div data-trig class="card">Card 1</div>
  <div data-trig class="card">Card 2</div>
  <div data-trig class="card">Card 3</div>
</div>
```

### Dynamic Filtering & Pagination:
When dynamically appending cards in client scripts, call `refreshChronoTrig()` (which executes `setupChronoTrig()` -> `window.chronoTrig.refresh()`):

```typescript
import { refreshChronoTrig } from '@/scripts/chronotrig';

grid.append(...newCards);
refreshChronoTrig();
```

When a client-side filter toggles `card.hidden` (or replaces filtered cards) and `visibilityChanged` is true, call `replayStaggerGrid(grid)` from `@/scripts/chronotrig` (used in `BlogIndexView.astro`, `CollectionBrowser.astro`, `ImageGallerySection.astro`, and `ProductShowcaseGrid.astro`). `replayStaggerGrid()` calls `window.chronoTrig.resetStagger(grid)` to detach in-flight listeners, clears reveal classes, `data-trig-settled`, inline stagger variables, and `willChange`, forces a synchronous layout flush, and waits across two animation frames (`requestAnimationFrame`) before invoking `refreshChronoTrig()` so pre-existing visible cards and newly shown cards restart together in one synchronized cascade (with stale `animationcancel` events safely drained). ChronoTrig v6.2.0 natively excludes `[hidden]` children when computing `--stagger-index`, `--stagger-delay`, and `--stagger-total`, while keeping settled `data-trig-once="true"` elements (such as page headers and sibling staggers) locked across `refresh()`:

```typescript
import { replayStaggerGrid } from '@/scripts/chronotrig';

// User-triggered filter/tab change when visible cards changed — never on the initial render.
if (grid && visibilityChanged) {
  replayStaggerGrid(grid);
}
```

Two additional rules prevent laggy or cut-off filter animations:
* **Keep card hover `transition` utilities on inner wrappers**: Put card hover/border/shadow transitions on an inner wrapper (`<div>` or `<a>`, as in `PostCard.astro` and `CollectionBrowser.astro`) rather than the outer `[data-trig]` root so hover styles stay decoupled from reveal keyframes.
* **Override root margin below tall heroes**: Filtered grids sitting under tall hero headers (e.g. `[data-blog-grid]`, `[data-collection-grid]`) should set `data-trig-root-margin="0px"` so surviving cards below the filter bar trigger immediately instead of waiting for the default `-8%` bottom margin.

* **Do not call `refreshChronoTrig()` on mounted tab switches**: Interactive tab components (`SwipeableTabs.astro` powered by Embla Carousel and `FeatureTabsSection.astro`) keep their tab panels mounted in the DOM — switching tabs must not invoke `refreshChronoTrig()`, preventing unnecessary page-wide re-scans.

---

## 6. Pinned / Sticky Sections & Horizontal Tracks (`[data-trig-pin]`)

ChronoTrig v6.2.0 keeps sticky stages fixed across a scroll track and maps progress into `--trig-pin-progress` (`0%`–`100%`), `--trig-pin-t` (`0.0000`–`1.0000`), `--trig-pin-deg`, `--trig-pin-px`, and `data-pin-phase="before|pinned|after"`:

* **Critical CSS Rule**: Never put `overflow-x: hidden` on `body` or ancestor containers around `[data-trig-pin]`, as it breaks `position: sticky`. `src/styles/global.css` sets `body { overflow-x: clip; }`.
* **Automatic Height & Responsive Media Rules**:
  * `data-trig-pin-distance="300vh"` sets desktop track height and automatically resets to `height: auto` when disabled on mobile.
  * `data-trig-pin-media="(min-width: 1024px)"` or `data-trig-disable-mobile="true"` disables pinning safely on phones/tablets.
  * `data-trig-pin-horizontal="true"` translates `[data-trig-pin-track]` horizontally (`--trig-horizontal-x`). Note: wrap horizontal tracks in LTR/RTL-aware layout rules if mirroring track direction.

```html
<section data-trig-pin data-trig-pin-distance="280vh" data-trig-pin-media="(min-width: 1024px)">
  <div class="sticky top-0 grid h-screen place-items-center overflow-hidden">
    <div style="transform: scale(calc(0.85 + var(--trig-pin-t, 0) * 0.25));">
      Pinned Subject
    </div>
  </div>
</section>
```

---

## 7. Multi-Step Keyframe Timelines (`[data-trig-timeline]`)

Interpolate across percentage checkpoints (`at`: `0`–`100`):
* **Supported Keys**: `at`, `x`, `xUnit` (`'px' | '%' | 'vw'`), `y`, `yUnit` (`'px' | '%' | 'vh'`), `z`, `scale`, `rotate`, `rotateX`, `rotateY`, `opacity`, `blur`, `ease` (`'linear' | 'ease' | 'easeIn' | 'easeOut' | 'easeInOut'`).
* Set `data-trig-direct="false"` to emit CSS variables (`--trig-x`, `--trig-y`, `--trig-scale`, `--trig-rotate`, `--trig-opacity`) instead of mutating inline `style.transform`.
* **Smart Nesting**: Inside `[data-trig-pin]`, timelines sync automatically to `--trig-pin-t`; when a parent pin disables on mobile, they automatically fall back to standard viewport progress.
* Mobile lightweight mode strips 3D (`z`, `rotateX`, `rotateY`) and `blur` automatically.

```html
<div
  data-trig-timeline='[
    { "at": 0, "opacity": 0, "y": 48, "scale": 0.9 },
    { "at": 50, "opacity": 1, "y": 0, "scale": 1.04, "ease": "easeOut" },
    { "at": 100, "opacity": 1, "y": -24, "scale": 1 }
  ]'
>
  Keyframe Animated Element
</div>
```

---

## 8. Continuous Scroll Variables, Global `:root` Scope & Body Milestones

* **Element Variables**: Add `data-trig-var="true"`, `data-trig-pixels="true"`, or `data-trig-degrees="true"` (optionally without `data-trig` so non-fading scrub layers never start at `opacity: 0`) to populate `--trig`, `--trig-reverse`, `--trig-progress`, `--trig-px`, `--trig-deg`, and 10-step attribute selectors (`[data-trig-var="20"]`, `...`). Modifiers: `data-trig-offset`, `data-trig-negativeOffset`, `data-trig-min`, `data-trig-max`, `data-trig-height`.
* **Global Scope**: Add `data-trig-global="true"` + `id="heroSection"` to write `--trig-heroSection`, `--trig-heroSection-px`, `--trig-heroSection-deg` directly on `:root`.
* **Document Body Classes & Opt-In `:root` Progress**: `trig-scroll-down` / `trig-scroll-up`, `trig-scroll-top` / `trig-scroll-bottom`, `trig-scroll-25` / `50` / `75` always toggle cheaply via class flags. `--scroll-progress` (`0.0%`–`100.0%`) and `--scroll-y` (`px`) on `:root` stay disabled by default (`rootScrollVars: false`) to prevent full-DOM inherited style recalculations during scroll; enable only when needed via `rootScrollVars: true` or `<html data-trig-root-vars>`.

---

## 9. Engine API, Lenis & Reduced Motion Synchronization

* **Engine Instance (`window.chronoTrig`)**: Configured out of the box with `{ lerp: 0, rootMargin: '0px 0px -8% 0px', threshold: [0, 0.1, 0.5, 1], externalScroll: false, measureOnScroll: false, rootScrollVars: false, precision: 2, mobileBehavior: 'lightweight', mobileBreakpoint: 1024, disableBlurOnMobile: true, disable3DOnMobile: true, respectReducedMotion: true }`, with runtime overrides applied from `CLIENT_MOTION_CONFIG` (`ui.motion.mobileBehavior`, `ui.motion.rootMargin`, `ui.motion.staggerStepMs`, plus CSS tokens `--trig-reveal-delay`, `--trig-duration`, `--trig-ease`, `--trig-distance`, `--trig-distance-sm`). `UiProgress.astro` also delays its bar/ring start by `CLIENT_MOTION_CONFIG.revealDelayMs` and honors `CLIENT_MOTION_CONFIG.rootMargin`.
  * Key methods: `refresh()`, `scan()`, `subscribe(cb)`, `sync(scrollY?)`, `setExternalScroll(bool)`, `isExternalScroll()`, `setRoot(el)`, `getFrameMetrics()`, `setLerp(val)` / `getLerp()`, `setMobileBehavior(mode)` / `getMobileBehavior()`, `setDebugMarkers(bool)`, `isMobile()`, `isDisabled()`, `getLastUpdateMs()`, `trigScroll(sync?)`, `destroy()`.
  * **Important**: v6.2.0 does not expose `onScroll()` or `onResize()`; use `refresh()` after DOM/layout changes and `sync(scrollY)` or `trigScroll?.(true)` in scroll callbacks.
* **Lenis (`src/scripts/lenis.ts`)**: Initializes via `requestIdleCallback` only on desktop viewports (`min-width: 768px`, keeping mobile on native scrolling with zero Lenis overhead) when `CLIENT_MOTION_CONFIG.smoothScroll` is `true` with `lerp: CLIENT_MOTION_CONFIG.smoothScrollLerp` (`0.125`), `smoothWheel: true`, and dynamic `getHeaderOffset()` computed from `header[data-site-header]` (`height + stickyTop + 16`, or `0` when `ui.stickyHeader: false`; `-96` fallback only for legacy `.fixed` headers), cancels pending idle callbacks and destroys cleanly on `astro:before-swap`, sets `window.chronoTrig?.setExternalScroll?.(true)` (`false` on destroy), and calls `window.chronoTrig.sync(instance.scroll)` inside `lenis.on('scroll', ...)`. Always add `data-lenis-prevent` on nested `overflow-y-auto` panels/modals.
* **Unified Reduced Motion (`resolveMotion()`)**: `<head>` sets `html[data-motion="reduced" | "full"]` from `localStorage.motion` or OS `prefers-reduced-motion: reduce`. ChronoTrig's `respectReducedMotion` also watches `prefers-reduced-motion` live (`chronotrig-mobile-disabled`). Together with `chronotrig.css`, `lenis.ts`, `navbar.ts`, `global.css`, and `@media print`, all reveals, timelines, horizontal tracks, and pinned heights flatten cleanly with zero stuck elements.

---

## 10. Performance & GPU Guardrails (Zero-Lag Long Pages)

Follow these rules when authoring landing pages or custom components (modeled after `ParallaxSection`, `UiProgress`, `TestimonialMarquee`, and `BentoGrid`):

1. **Keep above-the-fold Heroes pure CSS (ZERO `data-trig`)**: Hero blocks (`HomeHero`, `LandingHeroSplit`, `HeroCenteredEditorial`, `HeroDashboardShowcase`, `HeroCommandCli`, `HeroInteractivePrompt`, `HeroProofMarquee`, `HeroFloatingOrbSplit`), `PageHero`, `PageHeader`, `HeroHeadline`, and `HeroCopy` MUST NOT use `data-trig`, `data-trig-stagger`, or `data-hero-immediate` (`blocks.test.ts` enforces this). Use `.hero-enter-lcp` (keeps `opacity: 1` from byte 0 for `<h1>`, lead copy, and split/band hero LCP media), `.hero-enter`, `.hero-delay-100..250`, `<UiProgress immediate />`, and aligned `<link rel="preload" as="image" imagesrcset=... fetchpriority="high">` via `HERO_MEDIA_PRESETS` (`src/libs/content/media.ts`) so LCP renders immediately without waiting for JS or image discovery.
2. **Default to `data-trig-once="true"` below the fold**: Re-triggering reveals on every scroll direction keeps long-lived `IntersectionObserver` entries and repeatedly triggers layer promotion. Use `data-trig-once="true"` on static below-the-fold sections, cards, and stagger grids.
3. **Never invent `data-trig-delay`**: Delay utilities are `.trig-delay-100`..`.trig-delay-1000` CSS classes in `src/styles/chronotrig.css`.
4. **Avoid costly GPU filter blurs**: Never put Tailwind `blur-2xl` or `blur-3xl` on large decorative glow layers — use the pure radial gradients `.hero-glow-primary` and `.hero-glow-accent` from `src/styles/global.css`. Never stack nested `backdrop-blur` layers or put `backdrop-blur` on moving scroll overlays.
5. **Viewport-gate continuous scripts (`IntersectionObserver`)**: Scroll scrubbers (`ParallaxSection.astro` toggling `data-parallax-active="true"`), progress/counter animations (`UiProgress.astro` using CSS `scaleX()` transitions), and `AutoScroll` marquees (`TestimonialMarquee.astro`) must pause when off-screen and disable gracefully under `html[data-motion="reduced"]`. Never call `getBoundingClientRect()` or `getComputedStyle()` across hidden elements in a global scroll loop.
6. **Batch DOM reads before writes & lazy-hydrate chrome**: In global UI scripts (`navbar.ts`, `BaseLayout.astro`), read all layout measurements in Phase 1 before writing root CSS properties/text in Phase 2 (and skip redundant writes); defer heavy analytics/consent/quick-contact listeners behind `requestIdleCallback` or first interaction, keep closed dialog interiors in `<template>` (e.g., `CookieConsent`), avoid redundant header wrapper `<div>`s (`< 700` live homepage nodes), and keep `prefetch: false` in `astro.config.mjs`.
7. **Lazy-load below-the-fold `<Image>` elements**: Set `loading="lazy"` on cards, galleries, split-section photos, compact mid-page `<PageHero compact />`, and non-priority parallax bands. Reserve `loading="eager"` + `fetchpriority="high"` strictly for top-of-page hero media (`LandingHeroSplit` default mode, `ParallaxSection priority`).
8. **Contain off-screen sections (`.content-auto`)**: `PageSection.astro` applies `.content-auto` (`content-visibility: auto; contain-intrinsic-size: auto 700px`) by default (`contentAuto = true`), automatically disabled on `bleed` sections, the first non-hero block when a page lacks a top hero (`SectionComposer`), and `ParallaxSection` (`contentAuto={false}`). Apply `.content-auto` to chrome footers (`DefaultFooter`, `ExecutiveFooter`) and dense inner catalog tables/code blocks (never hiding outer Embla viewports).
9. **Keep CSS `transition` off `[data-trig]` roots**: Never put Tailwind `transition` or `transition-transform`/`transition-opacity` on an element carrying `data-trig` (especially stagger cards); put hover transitions on an inner wrapper element so ChronoTrig's `transitionend`/`transitioncancel` handler never aborts entrance keyframes prematurely.
