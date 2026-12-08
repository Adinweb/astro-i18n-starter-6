# Navigation & Menu Architecture Reference

Documents the multi-menu navigation system, slot resolvers, responsive drawer, header shells, and adaptive sticky navbar in the Astro v7 starter.

---

## 1. Architectural Model & Data Contracts

Navigation resolvers live in `src/libs/config/navigation.ts`, merging `app.config.json` / `client/config.json` (`ui.navigation`) with `client/navigation.ts` (`CLIENT_PAGE_ITEMS`, `getClientPrimaryExtras`, `getClientFooterColumns`, `getClientLegalNavigation`).

```typescript
export interface NavItem {
  key: string;
  label: string;
  href?: string;
  active: boolean;
  external?: boolean;
  icon?: string; // Semantic icon name from src/libs/ui/icons.ts or client/icons.ts
  displayMode?: NavDisplayMode; // 'dropdown' | 'list'
  children?: NavItem[];
}

export interface FooterColumn {
  key: string;
  title: string;
  displayMode?: NavDisplayMode;
  items: NavItem[];
}

export interface ResolvedMenu {
  id: string;
  title: string;
  displayMode: NavDisplayMode;
  items: NavItem[];
}

export interface NavigationSlots {
  header: NavItem[];
  drawer: NavItem[];
  footer: FooterColumn[];
  legal: NavItem[];
}
```

---

## 2. Menu Slot Resolvers

### 2.1 Master Resolver (`getNavigationSlots`)
`BaseLayout.astro` resolves all 4 slots concurrently via `Promise.all`:
```typescript
const { header, drawer, footer, legal } = await getNavigationSlots(locale, activeUrl ?? url);
```
- Pass `activeUrl={null}` (e.g., `404.astro`) to opt out of active highlighting while keeping canonical SEO URLs.
- Header and drawer share a single `buildPrimaryNavigation` pass (`CLIENT_PAGE_ITEMS` → page links → content-type links → extras/Resources dropdown) so they never drift apart.

### 2.2 Desktop Header (`getHeaderNavigation`)
- **Brand Identity**: Header, drawer, and footer render optional light/dark SVG or image logos (`brand.logo.{light,dark,alt,width,height,showText,adaptiveDarkBacking,byLocale}`), falling back to `{siteName}` text.
- **Dropdowns & Submenus**: CSS group hover/focus (`group-hover:block group-focus-within:block`), multi-level indicators using `<Icon name="chevron-right" class="rtl:rotate-180" />`.
- **CTA Button**: `m.common_get_started`, targeting `ui.ctaPage` (default `'pricing'`); automatically hidden if that page is unpublished.

### 2.3 Mobile Slide-Over Drawer (`getDrawerNavigation`)
Two-tab drawer with `inert` when closed, backdrop/Escape close, and `app:close-drawer`:
1. **Navigation Tab (`drawer_tab_nav`)**:
   - Rows use `src/components/core/DrawerNavLink.astro` (`NavItem.icon`, fallback `file`). Top-level rows have 36px tiles; nested children hang cleanly on logical indent rules (`ms-6.5 border-s ps-2`, then `ms-6` — never popups).
   - **2-column language grid** (`data-drawer-language-section`): hides automatically alongside `<LanguageSwitcher>` when `ui.showLanguageSwitcher: false`.
   - Theme toggle row + mobile CTA button.
2. **Search Tab (`drawer_tab_search`)**: Embeds `src/components/core/DrawerSearch.astro`, auto-focuses input on tab switch, and shares `executeSearch()` (`src/libs/search/client.ts`).

### 2.4 Multi-Column Footer & Legal Bar (`getFooterNavigation`, `getLegalNavigation`)
- **Footer**: Brand block (`siteName` + `m.site_description`) + up to 3 columns (`Pages` from `CLIENT_PAGE_ITEMS`/nav, `Resources` from `getContentTypeNavItems()`, `Company` from populated `social.*` links). Missing/unpublished links and empty columns drop cleanly.
- **Legal Bar**: Localized year (`formatYear(currentYear, locale)`) + Privacy (`#privacy`) & Terms (`#terms`) on the `about` page (omitted cleanly if `about` is unpublished).

---

## 3. Active-State Matching (`isActive`) & Content-Type Links (`getContentTypeNavItems`)

- `isActive(href, currentUrl)`: Strips locale prefixes, origins, queries, hashes; enforces canonical trailing slashes (`withTrailingSlash`); matches sub-paths on non-root routes (`/blog/` matches `/blog/my-post/`); returns `false` for external links.
- `getContentTypeNavItems(locale, currentUrl)`: Follows `CONTENT_TYPE_KEYS` order (`blog`, `projects`, custom types); `nav: false` hides links while keeping routes, `enabled: false` removes both routes and links. Never hardcode `/blog/` or `/projects/`; home CTA and Resources menu auto-hide if target routes are unpublished/disabled.

---

## 4. Extending Navigation (`ui.navigation` & `client/navigation.ts`)

1. Create the page under `src/content/pages/<key>/` (`npm run new:page <key>` or `site:apply`).
2. Add config entries in `client/config.json` → `ui.navigation.pages` (merges cleanly over `CLIENT_PAGE_ITEMS` by `group`) or edit `client/navigation.ts`:
   ```ts
   { group: 'contact', icon: 'mail', label: (locale: Locale) => m.nav_contact({}, { locale }) }
   ```
3. **Reusable Named Menus & Slots (`ui.navigation.menus` / `slots` / `<NavMenu />`)**: Define recursive menus (`id`, `title`/`titles`, `displayMode: 'dropdown' | 'list'`, `items[]` with `group`/`contentType`/`href`/`childrenDisplay`), bind to `header`/`drawer`/`footer`/`legal` (`footerMode: 'append' | 'replace'`), or embed directly via `<NavMenu menuId="..." displayMode="..." orientation="horizontal|vertical" />`.
4. **Custom Hooks & Chrome Templates**: Use `client/LayoutHooks.astro` (`slot`: `'head' | 'top-banner' | 'brand-badge' | 'header-actions' | 'footer-top' | 'footer-bottom'`) or override `DefaultHeader`/`DefaultMobileDrawer`/`DefaultFooter` via `CLIENT_LAYOUT_TEMPLATES` (`client/templates/index.ts`) — never edit `BaseLayout.astro`.

---

## 5. Site Banner (`ui.topBanner`), Header Variants & Adaptive Navbar (`ui.navbar`)

### 5.1 Top Banner (`src/components/core/SiteTopBanner.astro`)
- Rendered in normal flow inside `[data-site-top-banner-region]` (zero CLS, hidden on print); custom strips follow via `<LayoutHooks slot="top-banner" />`.
- **Shipped Default**: `app.config.json` ships `ui.topBanner.enabled: false`; `starter-kit/config.json` seeds 2 demo `items[]` (`40px` `hero` notice + `32px` `primary` dismissible strip). Override `"ui": { "topBanner": { "enabled": false } }` in `client/config.json` to hide seeded banners.
- Supports `variant` (`primary|hero|surface|accent|info|warning`), `heightPx` (`24–160`), `*ByLocale` maps, `startsAt`/`endsAt` ISO windows, `excludePaths`, `dismissMode` (`session|persistent`), `dismissTtlDays`, `dismissVersion`, and synchronous `top-banner-dismissed:<id>` suppression on paint & `astro:before-swap` (dispatches `app:top-banner-change`).

### 5.2 Header Shell Variants (`ui.headerVariant`) & Adaptive Navbar (`src/scripts/navbar.ts`)
- **`ui.headerVariant`**: `'floating'` (default rounded pill inside `.layout-container`) | `'bar'` (full-width header bar) | `'minimal'` (edge-to-edge hairline bar). Sticky top offsets auto-zero when `headerVariant !== 'floating'`.
- **`ui.navbar`** (read via zero-Zod `CLIENT_NAVBAR_CONFIG` in `client.ts`):
  - `initialTopOffset` (`16` default), `stickyScrollThreshold` (`0`), `stickyTopOffset` (`12`), `autoBannerOffset` (`true`: `ResizeObserver` ensures `effectiveThreshold = Math.max(stickyScrollThreshold, bannerClearScroll)`), `manualBannerOffset` (`0`).
- **Reflow-safe batching**: `navbar.ts` reads DOM dimensions in Phase 1 before writing `--navbar-initial-top`, `--navbar-sticky-top`, `--actual-banner-height`, and `--navbar-height` onto `:root` in Phase 2, feeding `.main-header-clearance`, `scroll-padding-top`, and Lenis `getHeaderOffset()`.

### 5.3 Floating Quick-Contact Widget (`QuickContactWidget.astro`)
- Configured via `ui.quickContact` (`enabled`, `mobileOnly`, `channels: ['phone', 'whatsapp', 'telegram']`) reading `BUSINESS_CONFIG`. Renders at `bottom-4 end-4` and auto-hides behind open CookieConsent banners, drawers (`.is-open`), or `<dialog open>`.
