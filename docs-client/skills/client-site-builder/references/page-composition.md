# Page Composition, Custom Blocks, Header/Footer & Templates

Core layers (`src/components/{ui,core,chrome,blocks}/`, `src/layouts/`, `src/views/`) stay untouched. Pages default to `hero: "none"` and `container: "canvas"`, letting you compose full-bleed bands or bespoke blocks/templates cleanly inside `client/`.

## 1. Dual-Mode Page Composition (Clean MDX & Declarative `sections:` / `ui.homeSections`)

Compose pages either directly in clean **import-free MDX JSX** (recommended for manual editing — all `34` built-in blocks, `CLIENT_BLOCKS`, `<PageSection>`, `<CollectionBrowser />`, and UI helpers are auto-injected with zero `import` lines, automatic `locale` — omit redundant `locale="..."` props, auto-localized internal links, `<h1>`/`<h2>` tracking, `"src/assets/..."` WebP resolution, and first-Hero `<head>` preload) OR declaratively via YAML `sections: [{ block, props }]` (`src/content/pages/<group>/<locale>.mdx`) and `ui.homeSections` (`client/config.json`). Dev Studio (`/__studio/`) syncs bidirectionally between YAML and MDX:

```mdx
---
title: "Precision Industrial Automation"
description: "Turnkey control and monitoring systems."
slug: "home"
hero: "none"
container: "canvas"
flushTop: true
---

<LandingHeroSplit
  eyebrow="ISO Certified"
  title="Engineered for"
  titleAccent="Reliability"
  image="src/assets/uploads/hero.jpg"
  imageAlt="Control room"
  primaryCta={{ label: "Request Quote", href: "/contact/" }}
/>

<FeatureCardGrid
  surface="surface"
  heading="Core Services"
  columns={3}
  items={[
    { icon: "layers", title: "Architecture", description: "Modular PLC & SCADA design." },
  ]}
/>

<CtaBanner
  surface="hero"
  title="Ready to Modernize?"
  primaryCta={{ label: "Contact Us", href: "/contact/" }}
/>
```

Prefer YAML `sections:` inside `site:apply` specs or `ui.homeSections` in `client/config.json`. Query any of the **8 Hero blocks**, **26 Structural Sections**, exact props, variants, nested item fields, or YAML/MDX examples on demand via `npm run ui-kit -- list|search|get|docs|inspect|example|validate` (`--json` · or `ui_kit_*` MCP tools), using `docs/BLOCKS-REFERENCE.md` only as a static fallback. **Never open `.astro` files under `src/`**.

### Composition Rules & Top Hero / Backdrop Presets
- **Single `<h1>`**: Every page emits exactly one `<h1>`. First Hero block in `sections:` or MDX becomes `<h1>` automatically; subsequent Heroes become `<h2>` (or set `headingTag: "h2"`).
- **Surface Rhythm & Backdrops**: Alternate `surface: "default"` with `"surface"` or `"subtle"` (`surface: "hero"` for high-contrast CTAs; `ui.surfaceStyle: "editorial-flat"` globally or `flat: true` per block; `accentStyle: "solid"` on headlines). Any `<PageSection>`, `<PageHero>`, `<PageHeader>`, `<BackdropLayer>`, or any of the **34** blocks supports `backdrop: "glow" | "grid" | "dots" | "orbital" | "wash" | "noise" | "net" | "aurora" | "stripes" | "spotlight" | "none"`.
- **Page & Collection Top Sections**: Collection indexes, entries, blog posts, and `pages` read `content.types.<key>.hero.{index,entry}` (`pages` use `.hero.entry`) plus frontmatter overrides:
  - `hero`: `"none" | "minimal" | "default" | "split"` (`"split"` puts framed crisp art on inline-end)
  - `heroBackground`: `"image-blur" | "image" | "backdrop" | "geometric" | "none"` (non-`"none"` `heroBackdrop` or `hero: "split"` defaults to `"backdrop"` if omitted)
  - `heroBackdrop`: any of the 11 `<BackdropLayer>` variants
  - `heroSurface`: `"hero" | "default" | "surface" | "subtle"`
  - `heroOverlay`: `"hero" | "gradient" | "dark" | "subtle"`
  - `heroIcon`: optional Tabler icon slug in `<PageHero>`
  - Set `content.types.<key>.hero.{index,entry}.image` to replace default hero art, and tune `--theme-hero-base`, `--theme-hero-fg`, or `--theme-scrim` in `client/styles.css`.
- **Images (`src/assets/*` Only), Responsive Sizing & Preloads**:
  - Store ALL site, logo, OG (`src/assets/og-default.png`), content, and `client/` images in `src/assets/` (`npm run media:optimize` migrates legacy `public/uploads/`). `public/` allows ONLY root favicons/PWA icons (`favicon.*`, `apple-touch-icon.png`, `icon-*.png`) plus non-image assets (`_headers`, fonts, `/downloads/*`).
  - Split/image `<PageHero>` and first-section Heroes automatically emit `<link rel="preload" as="image" imagesrcset=... fetchpriority="high">` in `<head>`.
  - In `CLIENT_BLOCKS` / `CLIENT_PAGE_TEMPLATES`, pass `<ResponsiveImage>` container-matched `widths` (`[360, 480, 640, 800]` cards; `[480, 640, 880, 1080]` split) and `(min-width: 1280px) <px>`-capped `sizes`; reserve `loading="eager" fetchpriority="high"` for primary LCP hero media and keep below-the-fold images `loading="lazy"`.
- **Nested & Form Props**: Inside `container: "contained"` pages, pass `contained: true` to blocks. Use `ContactSplitSection` (or `ContactForm`) with `formKey`, `source`, `showTopic`, `showPhone`, `showCompany`, `showBudget`, `submitLabel`, and `redirectTo`.

## 2. Custom Default Header, Drawer & Footer (`CLIENT_LAYOUT_TEMPLATES`)

Override header, mobile drawer, and/or footer globally without editing `BaseLayout.astro`:
1. Create `client/templates/SiteHeader.astro`, `MobileDrawer.astro`, and/or `SiteFooter.astro`.
2. Export `CLIENT_LAYOUT_TEMPLATES = { header, mobileDrawer, footer }` in `client/templates/index.ts`.
3. For full-width headers, set `ui.navbar: { initialTopOffset: 0, stickyTopOffset: 0 }` (`.main-header-clearance` tracks `--navbar-height` automatically).

### Header Contract (`CLIENT_LAYOUT_TEMPLATES.header`)
Rendered inside `<header data-site-header class="site-header group/header z-40">` (style sticky state via `group-data-[header-stuck=true]/header:...`):
- **Props**: `locale`, `url`, `homeHref`, `siteName`, `siteDescription`, `headerNav`, `ctaHref`, `ctaLabel`, `preserveCtaSlot`, `brandLogo` (`{ width, height }`), `lightLogo`, `darkLogo`, `logoAlt`, `showBrandText`, `shouldSyncAlt`, `showSearch`, `searchLabel`, `menuLabel`, `showThemeToggle`, `showLanguageSwitcher`, `alternates`, `switcherAlternates`, `stickyHeader`.
- **Required DOM Hooks**: `<a href={homeHref} data-brand-link>`; `<IconButton icon="menu" data-mobile-menu-btn aria-expanded="false" aria-controls="mobile-nav-menu" class="lg:hidden" />`; search triggers `[data-open-search]` & `[data-mobile-search-btn]`; `<HorizontalNavItem item={item} activeUnderline />`; `<ThemeToggle />` (or `data-theme-toggle` + optional `data-theme-value`); `<LanguageSwitcher />`; optional CTA `data-cta-link="get-started"` + `<span data-cta-label>`.

```astro
---
// client/templates/SiteHeader.astro
import BrandLogo from '@/components/core/BrandLogo.astro';
import HorizontalNavItem from '@/components/core/HorizontalNavItem.astro';
import LanguageSwitcher from '@/components/core/LanguageSwitcher.astro';
import ThemeToggle from '@/components/core/ThemeToggle.astro';
import Button from '@/components/ui/Button.astro';
import IconButton from '@/components/ui/IconButton.astro';
import LayoutHooks from '@client/LayoutHooks.astro';

const {
  locale, url, homeHref, siteName, headerNav, ctaHref, ctaLabel, preserveCtaSlot,
  brandLogo, lightLogo, darkLogo, logoAlt, showBrandText, shouldSyncAlt,
  showSearch, searchLabel, menuLabel, showThemeToggle, showLanguageSwitcher, switcherAlternates,
} = Astro.props;
---
<div class="w-full border-b border-border bg-surface/90 backdrop-blur-md transition-shadow group-data-[header-stuck=true]/header:bg-surface/95 group-data-[header-stuck=true]/header:shadow-md">
  <div class="layout-container flex h-16 items-center justify-between gap-4">
    <a href={homeHref} data-brand-link class="flex min-w-0 items-center gap-2 font-bold text-lg text-fg hover:text-primary">
      <BrandLogo lightLogo={lightLogo} darkLogo={darkLogo} alt={logoAlt} siteName={siteName} showBrandText={showBrandText} shouldSyncAlt={shouldSyncAlt} width={brandLogo.width} height={brandLogo.height} />
      <LayoutHooks slot="brand-badge" locale={locale} url={url} />
    </a>
    <nav class="hidden items-center gap-5 text-sm font-medium lg:flex" aria-label={menuLabel}>
      {headerNav.map((item: any) => <HorizontalNavItem item={item} activeUnderline />)}
    </nav>
    <div class="flex items-center gap-2">
      {showSearch && (
        <>
          <IconButton icon="search" variant="ghost" size={16} label={searchLabel} data-open-search aria-haspopup="dialog" class="hidden lg:inline-flex" />
          <IconButton icon="search" variant="ghost" size={16} label={searchLabel} data-mobile-search-btn aria-haspopup="dialog" class="lg:hidden" />
        </>
      )}
      <div class="hidden lg:flex items-center gap-2">
        {showThemeToggle && <ThemeToggle locale={locale} variant="ghost" />}
        {showLanguageSwitcher && <LanguageSwitcher currentLocale={locale} alternates={switcherAlternates} variant="ghost" />}
        {(ctaHref || preserveCtaSlot) && (
          <Button href={ctaHref ?? homeHref} size="sm" data-cta-link="get-started" class={ctaHref ? undefined : 'hidden'}>
            <span data-cta-label>{ctaLabel}</span>
          </Button>
        )}
      </div>
      <LayoutHooks slot="header-actions" locale={locale} url={url} />
      <IconButton icon="menu" variant="ghost" size={18} label={menuLabel} class="lg:hidden" data-mobile-menu-btn aria-expanded="false" aria-controls="mobile-nav-menu" />
    </div>
  </div>
</div>
```

### Mobile Drawer Contract (`CLIENT_LAYOUT_TEMPLATES.mobileDrawer`)
Rendered inside `<div id="mobile-nav-menu" data-mobile-menu ...>` alongside `<div data-mobile-backdrop>`:
- **Props**: `locale`, `url`, `homeHref`, `siteName`, `locales`, `localeMetadata`, `drawerNav`, `alternates`, `switcherAlternates`, `ctaHref`, `ctaLabel`, `preserveCtaSlot`, `brandLogo`, `lightLogo`, `darkLogo`, `logoAlt`, `showBrandText`, `shouldSyncAlt`, `showSearch`, `showThemeToggle`, `showLanguageSwitcher`, `showCookies`, `menuLabel`, `closeLabel`, `navTabLabel`, `searchTabLabel`, `languageHeading`, `themeLabel`, `cookieTriggerLabel`.
- **DOM Hooks**: `<aside data-mobile-panel data-lenis-prevent inert ...>`; `[data-close-menu]`; tabs `[data-drawer-tab="nav" | "search"]` + `[data-drawer-panel="nav" | "search"]` (`<DrawerSearch locale={locale} />`); `<a data-drawer-lang-link data-target={...}>` inside `[data-drawer-language-section]`.

### Footer Contract (`CLIENT_LAYOUT_TEMPLATES.footer`)
Replaces `<footer>` landmark directly:
- **Props**: `locale`, `url`, `homeHref`, `siteName`, `siteDescription`, `footerNav` (`{ key, title, items }[]`), `legalNav`, `currentYear`, `formattedYear`, `rightsLabel`, `legalAriaLabel`, `showCookies`, `cookieTriggerLabel`, `brandLogo`, `lightLogo`, `darkLogo`, `logoAlt`, `showBrandText`, `shouldSyncAlt`.
- **Hooks**: `<FooterMenuNode item={item} />`, `data-open-cookie-settings` + `<span data-cookie-trigger-label>`, `<LayoutHooks slot="footer-top" | "footer-bottom" />`, and `content-auto` on `<footer>`.

```astro
---
// client/templates/SiteFooter.astro
import BrandLogo from '@/components/core/BrandLogo.astro';
import FooterMenuNode from '@/components/core/FooterMenuNode.astro';
import LayoutHooks from '@client/LayoutHooks.astro';

const {
  locale, url, homeHref, siteName, siteDescription, footerNav, legalNav,
  formattedYear, rightsLabel, legalAriaLabel, showCookies, cookieTriggerLabel,
  brandLogo, lightLogo, darkLogo, logoAlt, showBrandText, shouldSyncAlt,
} = Astro.props;
---
<footer class="content-auto mt-auto border-t border-border bg-neutral text-neutral-fg pt-14 pb-8">
  <div class="layout-container space-y-10">
    <LayoutHooks slot="footer-top" locale={locale} url={url} />
    <div class="grid grid-cols-1 gap-8 md:grid-cols-12 border-b border-neutral-fg/15 pb-10">
      <div class="md:col-span-5 space-y-3">
        <a href={homeHref} data-brand-link class="inline-flex items-center gap-2 font-bold text-lg">
          <BrandLogo lightLogo={lightLogo} darkLogo={darkLogo} alt={logoAlt} siteName={siteName} showBrandText={showBrandText} shouldSyncAlt={shouldSyncAlt} width={brandLogo.width} height={brandLogo.height} />
        </a>
        <p data-footer-tagline class="max-w-sm text-sm opacity-80">{siteDescription}</p>
      </div>
      <div class="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-6">
        {footerNav.map((col: any) => (
          <div class="space-y-3">
            <span data-footer-col={col.key} class="block text-xs font-semibold uppercase tracking-wider opacity-70">{col.title}</span>
            <ul class="space-y-2 text-sm">
              {col.items.map((item: any) => <FooterMenuNode item={item} />)}
            </ul>
          </div>
        ))}
      </div>
    </div>
    <div class="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs opacity-75">
      <div id="footer-rights">© <span data-current-year data-locale={locale}>{formattedYear}</span> {siteName}. <span data-footer-rights>{rightsLabel}</span></div>
      {(legalNav.length > 0 || showCookies) && (
        <nav class="flex flex-wrap items-center gap-4" aria-label={legalAriaLabel}>
          {legalNav.map((item: any) => <a href={item.href} data-nav-link={item.key} class="hover:underline">{item.label}</a>)}
          {showCookies && <button type="button" data-open-cookie-settings aria-haspopup="dialog" class="hover:underline cursor-pointer"><span data-cookie-trigger-label>{cookieTriggerLabel}</span></button>}
        </nav>
      )}
    </div>
    <LayoutHooks slot="footer-bottom" locale={locale} url={url} />
  </div>
</footer>
```

## 3. Custom Default & Named Page / Collection Templates

Register in `client/templates/index.ts`:
- `CLIENT_PAGE_TEMPLATES`: `default` (overrides standard pages), `home` (overrides built-in home), `<name>` (matched by `template: "<name>"`).
  - Props: `entry`, `Content`, `headings`, `locale`, `alternates`, `url`, `schema`, `ogContext`, `breadcrumbs`, `sections`, `entryDir`, `heroMode`, `heroConfig`, `containerMode`, `isDefaultHero`, `isMinimalHero`, `isSplitHero`, `isCanvas`.
- `CLIENT_COLLECTION_TEMPLATES`: `"blog:index"` / `"<collection>:index"`, `"blog:entry"` / `"<collection>:entry"` / `"<collection>"` / `<templateName>`.
  - Index Props: `collection`, `view`, `contentType?`, `locale`, `alternates`, `switcherAlternates?`, `url`, `page`, `totalPages`, `perPage`, `indexHref`/`blogHref`, `previousHref`, `nextHref`, `feedHref?`, `feedTitle?`, `posts?`, `pagePosts?`, `schema`, `ogContext`, `breadcrumbs`, `heroConfig`.
  - Entry Props: `collection`, `view`, `contentType?`, `entry`, `Content`, `headings?`, `locale`, `alternates`, `url`, `indexHref?`, `feedHref?`, `feedTitle?`, `schema`, `ogContext`, `breadcrumbs`, `relatedPosts?`, `newerPost?`, `olderPost?`, `heroConfig`.

### Safe Core & UI Imports (Do Not Read Their Source)
Query exact live `Props`, enums, slots, and variant examples for any UI/core primitive (`Button`, `UiModal`, `Accordion`, `UiBadge`, `UiTabs`, `PageHero`, `PageSection`, etc.) via `npm run ui-kit -- docs|inspect|example <name>` (`--json`) or `ui_kit_*` MCP without reading `src/`:
```ts
import BaseLayout from '@/layouts/BaseLayout.astro';               // title, description?, locale, url, activeUrl?, alternates, switcherAlternates?, hero?, flushTop?, canvas?, image?, ogContext?, type?, publishedTime?, modifiedTime?, schema?, noindex?, noPagefind?, prevUrl?, nextUrl?, <slot name="hero" />
import PageHero from '@/components/core/PageHero.astro';           // image?, imageAlt?, icon?, background?, backdrop?, surface?, layout?, overlay?, preloadImage?, headingId?, compact?, persistKey?, class?
import PageHeader from '@/components/core/PageHeader.astro';       // title, description?, locale, breadcrumbs?, kicker?, align?, headingTag?, surface?, backdrop?, bleed?, class?
import PageSection from '@/components/core/PageSection.astro';     // id?, surface?, backdrop?, backdropScale?, spacing?, bleed?, flat?, contentAuto?, borderTop?, borderBottom?, class?, containerClass?
import SectionComposer from '@/components/core/SectionComposer.astro'; // sections, entryDir?, contained?, hasPageH1?
import CollectionBrowser from '@/components/core/CollectionBrowser.astro';
import ContactForm from '@/components/core/ContactForm.astro';     // <ContactForm embedded formKey="..." showPhone showCompany showBudget />
import BackdropLayer from '@/components/ui/BackdropLayer.astro';   // backdrop?, surface?, orbitalScale?, glow?, class?
import SectionHeader from '@/components/ui/SectionHeader.astro';   // eyebrow?, heading, subtitle?, align?, headingTag?
import Card from '@/components/ui/Card.astro';                     // hover?, padding?, class?
import Button from '@/components/ui/Button.astro';                 // href?, variant?: 'primary'|'secondary'|'hero'|'ghost'|'glass', size?: 'sm'|'md'|'lg'|'auto'
import UiBadge from '@/components/ui/UiBadge.astro';
import ResponsiveImage from '@/components/ui/ResponsiveImage.astro';
import Icon from '@/components/ui/Icon.astro';
import IconButton from '@/components/ui/IconButton.astro';
```
Direct inquiry submission helper: `submitConfiguredForm(formKey, { locale, fields, honeypot, turnstileToken })` (`@/libs/api/client`). Templates may also import built-in motion blocks from `@/components/blocks/` (`BentoGrid`, `LatestPostsCarousel`, `SwipeableTabs`, `TestimonialMarquee`, `ParallaxSection`, `HomeHero`).

## 4. Custom & Overridden Section Blocks (`CLIENT_BLOCKS`)

1. Author `client/blocks/<MyBlock>.astro`:
   - Wrap section bands in `<PageSection id={id} surface={contained ? 'default' : surface} backdrop={contained ? 'none' : backdrop} spacing={contained ? 'none' : spacing} bleed={contained} class={className}>` (`contentAuto={false}` on parallax/sticky).
   - Use `@/components/ui/*`, `.layout-container`, `.hero-glow-*`, `.surface-elevated-card*`, semantic tokens (`bg-surface`, `text-fg`, `border-border`), `headingTag = 'h2'`, `m.<key>({}, { locale })`, `@/i18n/format`, `localizeHref()`, and logical CSS (`npm run block:adapt -- --file=...`).
   - Put pure-CSS `.hero-enter-lcp` + `.hero-enter` on `CLIENT_HERO_BLOCKS` (zero `data-trig` in heroes).
2. Register in `client/blocks/index.ts`:
```ts
import HeroBespoke from './HeroBespoke.astro';
import LandingHeroSplitOverride from './LandingHeroSplitOverride.astro';

export const CLIENT_BLOCKS = {
  HeroBespoke,
  LandingHeroSplit: LandingHeroSplitOverride,
};

export const CLIENT_HERO_BLOCKS = ['HeroBespoke'] as const;
```
3. Reference `{ block: "HeroBespoke", props: { ... } }` in MDX, `ui.homeSections`, or `site:apply`.

## 5. Embedding `<CollectionBrowser />` & Hooks

```mdx
<CollectionBrowser
  collection="projects"
  columns={3}
  initialFilters={{ categories: ["enterprise"] }}
  lockedFilters={["categories"]}
  syncUrl={false}
  contained
/>
```
- `client/LayoutHooks.astro` slots: `"head"`, `"top-banner"`, `"brand-badge"`, `"header-actions"`, `"footer-top"`, `"footer-bottom"`.
- `client/CollectionHooks.astro` slots: `"before-content"`, `"after-content"`, `"after-entry"`, `"sidebar"`, `"before-index"`, `"after-index"`.

## 6. ChronoTrig v6.2.0 Motion & Lenis Rules

- **Config First (`ui.motion`)**: Adjust `revealDurationMs`, `revealDistancePx`, `revealEasing`, `staggerStepMs`, `staggerMode`, `mobileBehavior`, `smoothScroll` (`false` default), and `smoothScrollLerp`, or reuse built-in motion blocks (`parallaxImage`, `ParallaxSection`, `CarouselSection`, `FeatureTabsSection`, `BentoGrid`, `LatestPostsCarousel`, `SwipeableTabs`, `TestimonialMarquee`).
- **Below-Fold Reveals**: `data-trig data-trig-once="true"`, logical `data-trig-direction="start|end"`, classes `.fadeIn|fadeInUp|fadeInUpSm|fadeInDown|blurIn|clipUp|clipStart|zoomIn|zoomOut|trig-directional`, `.trig-delay-100..1000` (never `data-trig-delay`), `.trig-duration-300..2000`, `.trig-ease-smooth|spring|bounce|in-out`.
- **Above-Fold Heroes (Zero `data-trig`)**: NEVER use `data-trig`, `data-trig-stagger`, `data-trig-once`, or `data-hero-immediate` in `CLIENT_HERO_BLOCKS`. Use pure CSS `.hero-enter-lcp` (keeps `opacity: 1` for `<h1>`, lead copy, and primary hero media), `.hero-enter` + `.hero-delay-100..250`, and `<UiProgress immediate />`.
- **Stagger Grids & Performance**:
  - Put `data-trig-stagger data-trig-once="true"` (`data-trig-stagger-mode="linear|wave|center|reverse"`, `data-trig-stagger-delay="0.06"`) on parents; `data-trig-root-margin="0px"` below tall heroes; hover `transition` on inner children, never `[data-trig]` roots.
  - Only import `{ refreshChronoTrig, replayStaggerGrid } from '@/scripts/chronotrig'` when dynamic nodes append or filters toggle `[hidden]` (never on initial load or mounted tabs).
  - Keep `overflow-x: clip` around `[data-trig-pin]`, `data-lenis-prevent` on scrollable modals, `.content-auto` on footers, `< 700` live homepage body DOM nodes (inflate closed `<dialog>`s lazily via `<template>`), `<= 180 KB` `/_astro/*.js`, `loading="lazy"` below fold, `.hero-glow-*` instead of `blur-2xl`/`blur-3xl`, read-before-write batching + `el.dataset.bound` guards in scripts, and gate continuous motion on `IntersectionObserver` + `document.documentElement.dataset.motion !== 'reduced'`.
