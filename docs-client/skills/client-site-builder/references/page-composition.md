# Page Composition, Custom Blocks, Header/Footer & Templates

Core layers (`src/components/{ui,core,chrome,blocks}/`, `src/layouts/`, `src/views/`) stay untouched. Pages default to `hero: "none"` and `container: "canvas"`, letting you compose full-bleed bands via `sections:` or design bespoke blocks and templates cleanly inside `client/`.

## 1. Dual-Mode Page Composition (Clean MDX & Declarative `sections:` / `ui.homeSections`)

Compose pages either directly in clean **import-free MDX JSX** (recommended for manual editing — all 34 built-in blocks, `CLIENT_BLOCKS`, `<PageSection>`, `<CollectionBrowser />`, and public UI helpers are auto-injected with zero `import` lines and automatic `locale`, `<h1>`/`<h2>` order, `"src/assets/..."` WebP optimization, and first-Hero `<head>` preload) OR declaratively via YAML `sections: [{ block, props }]` (`src/content/pages/<group>/<locale>.mdx`) and `ui.homeSections` (`client/config.json`). Dev Studio (`/__studio/`) reads both and converts cleanly between YAML and MDX:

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

Prefer YAML `sections:` inside `site:apply` specs or `ui.homeSections` in `client/config.json`. Consult `docs/BLOCKS-REFERENCE.md` for all **8 Hero blocks**, **26 Structural Sections**, exact props, nested item fields, and YAML examples. **Never open `.astro` files under `src/`**.

### Composition Rules & Top Hero / Backdrop Presets
- **Single `<h1>`**: Every page emits exactly one `<h1>`. First Hero block in `sections:` becomes `<h1>` automatically; subsequent Heroes become `<h2>` (unless `hero: "minimal" | "default" | "split"` already emits the page `<h1>`), or pass `headingTag: "h2"` explicitly.
- **Surface Rhythm & Reusable Backdrops**: Alternate `surface: "default"` with `"surface"` or `"subtle"` across consecutive sections (`surface: "hero"` for high-contrast CTAs; set `ui.surfaceStyle: "editorial-flat"` globally or `flat: true` per block for crisp border-separated editorial bands without ambient radial glows, and `accentStyle: "solid"` on hero headlines when avoiding gradient text). Pair any `<PageSection>`, `<PageHero>`, `<PageHeader>`, `<BackdropLayer>`, or any of the **34 section blocks** with `backdrop: "glow" | "grid" | "dots" | "orbital" | "wash" | "noise" | "net" | "aurora" | "stripes" | "spotlight" | "none"`.
- **Page & Collection Top Sections (Without Forced Blur)**: Built-in collection indexes, collection entries, blog posts, and `pages` read `content.types.<key>.hero.{index,entry}` in `client/config.json` (static `pages` use `.hero.entry`) plus per-entry frontmatter overrides:
  - `hero`: `"none" | "minimal" | "default" | "split"` (`"split"` displays copy on start alongside a crisp unblurred framed image on end)
  - `heroBackground`: `"image-blur"` (defocused background photo), `"image"` (crisp unblurred photo), `"backdrop"` (reusable OKLCH `<BackdropLayer>` pattern with zero blurred image), `"geometric"` (subtle angled geometric gradient/rings), or `"none"` (clean solid surface). Setting a non-`"none"` `heroBackdrop` or `hero: "split"` automatically resolves `heroBackground` to `"backdrop"` when `heroBackground` is omitted.
  - `heroBackdrop`: any of the 11 `<BackdropLayer>` variants
  - `heroSurface`: `"hero" | "default" | "surface" | "subtle"` (works on both `<PageHero>` and minimal `<PageHeader>`)
  - `heroOverlay`: `"hero" | "gradient" | "dark" | "subtle"`
  - `heroIcon`: optional Tabler icon name displayed cleanly as a decorative badge/watermark in `<PageHero>`
  - Global fallback art & colors: set `content.types.<key>.hero.{index,entry}.image` in `client/config.json` to replace the default core hero photo per view, and tune `--theme-hero-base`, `--theme-hero-fg`, or `--theme-scrim` in `client/styles.css` to adjust dark hero band tones.
- **Images (`src/assets/*` Only), Responsive Sizing & Automatic Hero Preloads**: Store ALL site, brand logo, social OG (`src/assets/og-default.png`), content, and `client/` images in `src/assets/` (`"src/assets/uploads/..."`, `"src/assets/brand/..."`, `"src/assets/content/..."`, migrating any legacy `public/uploads/` via `npm run media:optimize`) with descriptive `imageAlt`. `public/` is strictly restricted to root favicons/PWA icons (`favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-*.png`) plus non-image assets (`_headers`, fonts, PDF downloads) — never put photos in `public/` or use `<img src="/images/...">` / `/uploads/...` (these fail `doctor` & `audit:i18n`). Built-in split/image `<PageHero>` views and first-section Hero blocks (`LandingHeroSplit`, `HeroDashboardShowcase`, `HeroFloatingOrbSplit`, `HomeHero`) automatically emit matching WebP `<link rel="preload" as="image" imagesrcset=... imagesizes=... fetchpriority="high">` tags in `<head>` for zero-delay LCP. In `CLIENT_BLOCKS` / `CLIENT_PAGE_TEMPLATES`, render via `<ResponsiveImage>` with container-matched `widths` (e.g. `[360, 480, 640, 800]` for cards, `[480, 640, 880, 1080]` for split columns) and `(min-width: 1280px) <px>`-capped `sizes` aligned to the `1280px` `.layout-container` (`xl:`) so 2x Retina displays never over-fetch oversized assets; reserve `loading="eager" fetchpriority="high"` strictly for the main above-the-fold Hero LCP photo and keep below-the-fold images `loading="lazy"`.
- **Nested Usage**: Inside `container: "contained"` pages, pass `contained: true` to section blocks.
- **Multi-Purpose Forms**: Reuse `ContactSplitSection` (or `ContactForm` in MDX/templates) with `formKey`, `source`, `showTopic`, `showPhone`, `showCompany`, `showBudget`, `submitLabel`, and `redirectTo`.

## 2. Custom Default Header, Drawer & Footer (`CLIENT_LAYOUT_TEMPLATES`)

Replace the default floating pill header, mobile drawer panel, and/or footer globally without editing `BaseLayout.astro`:
1. Create `client/templates/SiteHeader.astro`, `client/templates/MobileDrawer.astro`, and/or `client/templates/SiteFooter.astro`.
2. Export `CLIENT_LAYOUT_TEMPLATES = { header, mobileDrawer, footer }` in `client/templates/index.ts`.
3. Pair full-width non-floating headers with `ui.navbar: { initialTopOffset: 0, stickyTopOffset: 0 }` in `client/config.json`. `.main-header-clearance` automatically adapts via measured `--navbar-height` (or explicitly override `--navbar-clearance-height` / `--navbar-clearance-height-sm` in `client/styles.css`).

### Header Contract (`CLIENT_LAYOUT_TEMPLATES.header`)
Rendered inside `<header data-site-header class="site-header group/header z-40">` (sticky scroll, top-banner offset, and mobile drawer inertness work automatically; style scrolled sticky state directly with `group-data-[header-stuck=true]/header:...`, e.g. `group-data-[header-stuck=true]/header:shadow-md`).
- **Pre-resolved Props**: `locale`, `url`, `homeHref`, `siteName`, `siteDescription`, `headerNav`, `ctaHref`, `ctaLabel`, `preserveCtaSlot`, `brandLogo` (`{ width, height }`), `lightLogo`, `darkLogo`, `logoAlt`, `showBrandText`, `shouldSyncAlt`, `showSearch`, `searchLabel`, `menuLabel`, `showThemeToggle`, `showLanguageSwitcher`, `alternates`, `switcherAlternates`, `stickyHeader`.
- **Required DOM Hooks**:
  - Brand link: `<a href={homeHref} data-brand-link>...</a>`
  - Mobile menu button: `<IconButton icon="menu" size={18} label={menuLabel} class="lg:hidden" data-mobile-menu-btn aria-expanded="false" aria-controls="mobile-nav-menu" />`
  - Search triggers (if `showSearch`): `[data-open-search]` (desktop) and `[data-mobile-search-btn]` (mobile, `class="lg:hidden"`)
  - Desktop nav: render `{headerNav.map((item) => <HorizontalNavItem item={item} activeUnderline />)}` (or keep `[data-dropdown-item]` / `[data-dropdown-trigger]` / `[data-dropdown-menu]` for custom dropdowns)
  - Theme & Locale controls:
    - `<ThemeToggle locale={locale} variant="glass|ghost" size={16} class="..." />` (supports custom `<slot />` inside `<ThemeToggle>`, OR any custom `<button data-theme-toggle>` — optionally with `data-theme-value="light|dark|system"` for segmented switches)
    - `<LanguageSwitcher currentLocale={locale} alternates={switcherAlternates} variant="glass|ghost|secondary|primary|hero" size="sm|md" class="..." menuAlign="end|start" menuPlacement="bottom|top" />`
  - CTA slot (optional): `data-cta-link="get-started"` wrapping `<span data-cta-label>{ctaLabel}</span>`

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
Rendered inside `<div id="mobile-nav-menu" data-mobile-menu ...>` alongside `<div data-mobile-backdrop>` (inert toggling, scroll locking, focus trapping, `Escape`/backdrop close, and `is-open` CSS work automatically).
- **Pre-resolved Props**: `locale`, `url`, `homeHref`, `siteName`, `locales`, `localeMetadata`, `drawerNav`, `alternates`, `switcherAlternates`, `ctaHref`, `ctaLabel`, `preserveCtaSlot`, `brandLogo`, `lightLogo`, `darkLogo`, `logoAlt`, `showBrandText`, `shouldSyncAlt`, `showSearch`, `showThemeToggle`, `showLanguageSwitcher`, `showCookies`, `menuLabel`, `closeLabel`, `navTabLabel`, `searchTabLabel`, `languageHeading`, `themeLabel`, `cookieTriggerLabel`.
- **Required DOM Hooks**: Root panel `<aside data-mobile-panel data-lenis-prevent inert ...>`; close button `[data-close-menu]`; optional drawer tabs `[data-drawer-tab="nav" | "search"]` + `[data-drawer-panel="nav" | "search"]` (rendering `<DrawerSearch locale={locale} />` from `@/components/core/DrawerSearch.astro`); locale links `<a href={...} data-drawer-lang-link data-target={...}>` inside `[data-drawer-language-section]`.

### Footer Contract (`CLIENT_LAYOUT_TEMPLATES.footer`)
Replaces `<footer>` landmark directly.
- **Pre-resolved Props**: `locale`, `url`, `homeHref`, `siteName`, `siteDescription`, `footerNav` (`{ key, title, items }[]`), `legalNav`, `currentYear`, `formattedYear`, `rightsLabel`, `legalAriaLabel`, `showCookies`, `cookieTriggerLabel`, `brandLogo`, `lightLogo`, `darkLogo`, `logoAlt`, `showBrandText`, `shouldSyncAlt`.
- **Helpers & Hooks**: Render column items with `<FooterMenuNode item={item} />` (`@/components/core/FooterMenuNode.astro`), cookie settings button with `data-open-cookie-settings` + `<span data-cookie-trigger-label>{cookieTriggerLabel}</span>`, `<LayoutHooks slot="footer-top" | "footer-bottom" locale={locale} url={url} />`, and optional `<ThemeToggle locale={locale} variant="ghost" />` or `<LanguageSwitcher ... menuPlacement="top" />`.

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

Register custom templates in `client/templates/index.ts`:
- `CLIENT_PAGE_TEMPLATES`:
  - `default`: overrides ALL standard pages that omit `template:` in frontmatter
  - `home`: overrides the built-in homepage template
  - `<name>`: matched by `template: "<name>"` in MDX frontmatter
- `CLIENT_COLLECTION_TEMPLATES`:
  - `"blog:index"` / `"<collection>:index"` for listing pages
  - `"blog:entry"` / `"<collection>:entry"` / `"<collection>"` / `<templateName>` for entries

### Props Received by Page Templates (`CLIENT_PAGE_TEMPLATES`)
`entry`, `Content`, `headings`, `locale`, `alternates`, `url`, `schema`, `ogContext`, `breadcrumbs`, `sections`, `entryDir`, `heroMode`, `heroConfig`, `containerMode`, `isDefaultHero`, `isMinimalHero`, `isSplitHero`, `isCanvas`.

### Props Received by Collection Templates (`CLIENT_COLLECTION_TEMPLATES`)
- **Index**: `collection`, `view` (`"index"`), `contentType?`, `locale`, `alternates`, `switcherAlternates?`, `url`, `page`, `totalPages`, `perPage`, `indexHref`/`blogHref`, `previousHref`, `nextHref`, `feedHref?`, `feedTitle?`, `posts?`, `pagePosts?`, `schema`, `ogContext`, `breadcrumbs`, `heroConfig`.
- **Entry**: `collection`, `view` (`"entry"`), `contentType?`, `entry`, `Content`, `headings?`, `locale`, `alternates`, `url`, `indexHref?`, `feedHref?`, `feedTitle?`, `schema`, `ogContext`, `breadcrumbs`, `relatedPosts?`, `newerPost?`, `olderPost?`, `heroConfig`.

### Safe Core Helper & Block Imports (Do Not Read Their Source)
```ts
import BaseLayout from '@/layouts/BaseLayout.astro';
// Props: title, description?, locale, url, activeUrl?, alternates, switcherAlternates?,
//        hero?, flushTop?, canvas?, image?, ogContext?, type?: 'website'|'article',
//        publishedTime?, modifiedTime?, schema?, noindex?, noPagefind?, prevUrl?, nextUrl?
// Named slot: <slot name="hero" /> (used when hero={true})
import PageHero from '@/components/core/PageHero.astro';               // image?, imageAlt?, icon?, background?: 'image-blur'|'image'|'backdrop'|'geometric'|'none', backdrop?, surface?: 'hero'|'default'|'surface'|'subtle', layout?: 'band'|'split', overlay?: 'hero'|'gradient'|'dark'|'subtle', preloadImage?, headingId?, compact?, persistKey?, class?
import PageHeader from '@/components/core/PageHeader.astro';           // title, description?, locale, breadcrumbs?, kicker?, align?: 'start'|'center', headingTag?: 'h1'|'h2', surface?, backdrop?, bleed?, class?
import PageSection from '@/components/core/PageSection.astro';         // id?, surface?: 'default'|'surface'|'subtle'|'hero', backdrop?, backdropScale?: 'compact'|'wide', spacing?: 'none'|'sm'|'md'|'lg', bleed?, flat?, contentAuto?: boolean (default true; skips bleed & first non-hero section automatically), borderTop?, borderBottom?, class?, containerClass?
import SectionComposer from '@/components/core/SectionComposer.astro'; // sections, locale, entryDir?, contained?, hasPageH1?
import CollectionBrowser from '@/components/core/CollectionBrowser.astro';
import ContactForm from '@/components/core/ContactForm.astro';
// Built-in section blocks & showcases (e.g. LandingHeroSplit, BentoGrid, TestimonialMarquee):
// import LandingHeroSplit from '@/components/blocks/LandingHeroSplit.astro';
import BackdropLayer from '@/components/ui/BackdropLayer.astro';     // backdrop?: 'glow'|'grid'|'dots'|'orbital'|'wash'|'noise'|'net'|'aurora'|'stripes'|'spotlight'|'none', surface?: 'default'|'hero', orbitalScale?: 'compact'|'wide', glow?, class?
import SectionHeader from '@/components/ui/SectionHeader.astro'; // kicker?, heading, subtitle?, align?, headingTag?
import Card from '@/components/ui/Card.astro';                   // hover?, padding?, class?
import Button from '@/components/ui/Button.astro';               // href?, variant?: 'primary'|'secondary'|'hero'|'ghost'|'glass', size?: 'sm'|'md'|'lg'|'auto'
import UiBadge from '@/components/ui/UiBadge.astro';             // variant?, size?
import ResponsiveImage from '@/components/ui/ResponsiveImage.astro';
import Icon from '@/components/ui/Icon.astro';
import IconButton from '@/components/ui/IconButton.astro';
```
Prefer `<ContactForm embedded formKey="..." showPhone showCompany showBudget />` for custom inquiry forms, or `submitConfiguredForm(formKey, { locale, fields, honeypot, turnstileToken })` from `@/libs/api/client`.
For custom showcases directly inside templates or bespoke blocks, you can also import built-in interactive motion components from `@/components/blocks/`: `BentoGrid.astro`, `LatestPostsCarousel.astro`, `SwipeableTabs.astro`, `TestimonialMarquee.astro`, `ParallaxSection.astro`, and `HomeHero.astro`.

## 4. Custom & Overridden Section Blocks (`CLIENT_BLOCKS` in `client/blocks/`)

Design bespoke section bands or replace any built-in section block without touching `src/components/blocks/`:
1. Create your Astro component inside `client/blocks/<MyBlock>.astro`. Follow the template's exact design composition contract:
   - Wrap section bands in `<PageSection id={id} surface={contained ? 'default' : surface} backdrop={contained ? 'none' : backdrop} spacing={contained ? 'none' : spacing} bleed={contained} class={className}>` (automatically applies `.content-auto` off-screen containment; pass `contentAuto={false}` on parallax/sticky bands or redundant `contained` pages).
   - Reuse `@/components/ui/*` primitives (`BackdropLayer`, `SectionHeader`, `Card`, `UiBadge`, `Button`, `ResponsiveImage`, `Icon`), `.layout-container`, `.hero-glow-*`, `.media-placeholder-gradient`, `.surface-elevated-card*`, and OKLCH semantic tokens (`bg-surface`, `text-fg`, `text-muted`, `border-border`, `text-primary`). Avoid `!` utility modifiers.
   - Support dynamic heading levels (`headingTag = 'h2'` from `SectionComposer`), localization (`m.<key>({}, { locale })` + `@/i18n/format` + `localizeHref(..., locale)`), logical CSS (`ms-`/`me-`/`ps-`/`pe-`/`start-`/`end-`/`text-start`), pure-CSS `.hero-enter-lcp` on `<h1>`, lead copy, and primary hero media + `.hero-enter` on `CLIENT_HERO_BLOCKS` (never `data-trig` in heroes), and ChronoTrig `data-trig` attributes on below-the-fold sections.
   - Converting an existing HTML/JSX design snippet? Run `npm run block:adapt -- --file=client/blocks/MyBlock.astro` to rewrite physical directional classes and common raw colors into RTL-logical Tailwind & semantic tokens automatically. Track upstream template updates cleanly via `npm run upstream:diff` and `npm run upstream:sync`.
2. Register it in `client/blocks/index.ts`:
```ts
import HeroBespoke from './HeroBespoke.astro';
import LandingHeroSplitOverride from './LandingHeroSplitOverride.astro';

export const CLIENT_BLOCKS = {
  HeroBespoke,
  LandingHeroSplit: LandingHeroSplitOverride, // overrides built-in LandingHeroSplit
};

export const CLIENT_HERO_BLOCKS = ['HeroBespoke'] as const; // auto assigns headingTag="h1" | "h2"
```
3. Use `{ block: "HeroBespoke", props: { ... } }` immediately in MDX `sections:`, `ui.homeSections` (`client/config.json`), and `site:apply` specs (`headingTag`, `contained`, and relative `./` image strings resolve automatically).

## 5. Embedding `<CollectionBrowser />` & Hooks

```mdx
<!-- In .mdx files (auto-injected, zero imports needed) -->
<CollectionBrowser
  collection="projects"
  columns={3}
  initialFilters={{ categories: ["enterprise"] }}
  lockedFilters={["categories"]}
  syncUrl={false}
  contained
/>
```
- `initialFilters`: `{ query?, categories?, tags?, fields?: Record<string, string | string[] | { min?, max? }> }`
- `lockedFilters`: `true` or array of field names / `"query"` / `"categories"` / `"tags"`.
- `client/LayoutHooks.astro` slots: `"head"`, `"top-banner"`, `"brand-badge"`, `"header-actions"`, `"footer-top"`, `"footer-bottom"`.
- `client/CollectionHooks.astro` slots: `"before-content"`, `"after-content"`, `"after-entry"`, `"sidebar"`, `"before-index"`, `"after-index"`.

## 6. ChronoTrig v6.2.0 Motion, Built-In Motion Blocks & Lenis Rules

**Zero-JS Motion First**: Before writing animation JS, check built-in template motion capabilities:
- **Global tuning**: Adjust `ui.motion` in `client/config.json` (`revealDurationMs`, `revealDistancePx`, `revealEasing`, `staggerStepMs`, `staggerMode`, `mobileBehavior`, `smoothScroll` — `false` by default — and `smoothScrollLerp`). Built-in sections follow the unified `ui.motion` rhythm (`PartnerLogos` / `ProofStatsRow` support an optional `staggerMode` prop override).
- **Built-in animated blocks**: Any Hero supports `parallaxImage` + `parallaxSpeed` (`"subtle"|"medium"|"deep"`) + `parallaxOverlay`; structural blocks include `ParallaxSection`, `CarouselSection`, `FeatureTabsSection`, `BentoGrid`, `LatestPostsCarousel`, `SwipeableTabs`, and `TestimonialMarquee`.

**Declarative ChronoTrig v6.2.0 Reference (Inside `client/blocks/` & `client/templates/`)**:
- **Single reveals**: Add `data-trig data-trig-once="true"` on the element.
  - Reveal preset classes: default (slide up), `fadeIn`, `fadeInUp`, `fadeInUpSm`, `fadeInDown`, `blurIn` (auto-downgrades on mobile lightweight mode), `clipUp`, `clipStart`, `zoomIn`, `zoomOut`, `trig-directional`.
  - RTL-safe horizontal directions: `data-trig-direction="start"` or `"end"` (never `"left"` / `"right"`).
  - Delay classes: `.trig-delay-100`, `.trig-delay-150`, `.trig-delay-200`, `.trig-delay-300`, `.trig-delay-400`, `.trig-delay-500`, `.trig-delay-600`, `.trig-delay-800`, `.trig-delay-1000` (never `data-trig-delay`).
  - Duration & easing classes: `.trig-duration-300|500|700|1000|1500|2000` and `.trig-ease-smooth|spring|bounce|in-out`.
  - **Above-the-fold hero elements (ZERO `data-trig`, instant LCP)**: NEVER put `data-trig`, `data-trig-stagger`, `data-trig-once`, or `data-hero-immediate` inside `CLIENT_HERO_BLOCKS` or top-of-page hero copy (`<h1>`, lead copy, primary CTA, or initial hero media must render immediately at `opacity: 1` without waiting for JS). Use pure-CSS motion classes instead:
    - `.hero-enter-lcp` for `<h1>`, primary lead paragraph, and initial split/hero media (GPU `transform` transition only — stays `opacity: 1` from byte 0 for zero LCP delay).
    - `.hero-enter` + staggered `.hero-delay-100` / `.hero-delay-150` / `.hero-delay-200` / `.hero-delay-250` on secondary badges, hero action buttons, and secondary visual widgets.
    - `<UiProgress immediate />` for progress bars/rings rendered inside an above-the-fold hero.
- **Harmonic stagger grids (below the fold)**: Put `data-trig-stagger data-trig-once="true"` with optional `data-trig-stagger-mode="linear|wave|center|reverse"` and `data-trig-stagger-delay="0.06"` on the grid/list parent; add `data-trig-root-margin="0px"` on grids right below tall heroes.
- **Hover, Lenis, `.content-auto`, Reduced Motion & DOM Discipline**:
  - **Idle & Viewport Gating**: ChronoTrig auto-initializes on `requestIdleCallback`; Lenis smooth scroll auto-gates to desktop (`min-width: 768px`) on idle while phones use crisp native scrolling; View Transition `prefetch` stays `false` to prevent speculative page/asset churn.
  - **Off-screen containment (`.content-auto`)**: `<PageSection>` applies `.content-auto` (`content-visibility: auto; contain-intrinsic-size: auto 700px`) by default (skipping `bleed` sections and first non-hero sections automatically). Pass `contentAuto={false}` on parallax/pinned wrappers and include `content-auto` on custom `CLIENT_LAYOUT_TEMPLATES.footer`.
  - **DOM budget & lazy modals**: Keep homepage live DOM compact (`< 700` live body nodes) — omit redundant wrapper `<div>`s and place heavy closed `<dialog>`/modal interiors inside `<template>` tags, inflating them lazily on first open (`astro:before-swap` cleans up open state).
  - **Reflow-safe custom scripts**: Batch all layout reads (`getBoundingClientRect`, `offsetHeight`, `getComputedStyle`) in Phase 1 before Phase 2 DOM/style writes inside `requestAnimationFrame`, and guard `astro:page-load` listeners with `if (el.dataset.bound === 'true') return; el.dataset.bound = 'true';` (cleaning up observers/timers on `astro:before-swap`).
  - Put hover `transition` classes on inner child wrappers, never directly on `[data-trig]` roots.
  - Use `overflow-x: clip` (never `overflow-x: hidden`) around sticky/pinned containers (`[data-trig-pin]`), and add `data-lenis-prevent` on scrollable overlays/modals.
  - Respect `html[data-motion="reduced"]`: gate any continuous motion inside `client/` scripts on `IntersectionObserver` + `document.documentElement.dataset.motion !== 'reduced'`.
  - Only import `{ refreshChronoTrig, replayStaggerGrid } from '@/scripts/chronotrig'` when dynamic DOM nodes are appended or grid filters toggle `[hidden]` (never on initial load or mounted tabs).
  - Default below-the-fold images to `loading="lazy"`; avoid `blur-2xl`/`blur-3xl` glow classes (use `.hero-glow-primary` / `.hero-glow-accent`).
