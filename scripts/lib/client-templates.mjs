/**
 * Clean canonical client extension file templates shared by `site-reset.mjs`
 * and `seed-starter.mjs --clean`.
 */
import fs from 'node:fs';
import path from 'node:path';

export const MINIMAL_CLIENT_NAV = `import type { Locale } from '@/i18n/locales';
import type { FooterColumn, NavItem, NavContext } from '@/libs/config/navigation';
import * as m from '@/paraglide/messages';

export interface ClientPageNavItem {
  readonly group: string;
  readonly icon: string;
  readonly label: (locale: Locale) => string;
}

/**
 * Pages listed in the primary header, mobile drawer, and footer pages column.
 * A page only renders once at least one published translation exists for the active locale.
 */
export const CLIENT_PAGE_ITEMS: readonly ClientPageNavItem[] = [
  { group: 'home', icon: 'home', label: (locale: Locale) => m.nav_home({}, { locale }) },
];

/**
 * Optional client-owned primary navigation items appended after content types
 * (for example custom dropdowns or anchor links).
 */
export async function getClientPrimaryExtras(_ctx: NavContext): Promise<NavItem[]> {
  return [];
}

/**
 * Optional extra footer columns appended alongside generated footer columns.
 */
export async function getClientFooterColumns(_ctx: NavContext): Promise<FooterColumn[]> {
  return [];
}

/**
 * Optional legal links rendered in the bottom footer bar.
 */
export async function getClientLegalNavigation(_ctx: NavContext): Promise<NavItem[]> {
  return [];
}
`;

export const CLEAN_CLIENT_STYLES = `/* Client custom CSS overrides & utility rules.
 * Imported after src/styles/global.css and src/styles/prose.css.
 * Override \`--theme-*\` custom properties or add brand styles here without touching \`src/styles/\`.
 *
 * Commercial Persian Font Scaffolding:
 * Place licensed \`.woff2\` files in \`public/fonts/\`, uncomment the matching \`@font-face\`
 * rule below, and set \`"rtlFontPreset": "iransans"\` (or \`"yekan-bakh"\` / \`"peyda"\`) in \`client/config.json\`.
 */

/*
@font-face {
  font-family: 'IRANSansX';
  src: url('/fonts/IRANSansXVF.woff2') format('woff2-variations'),
       url('/fonts/IRANSansX-Regular.woff2') format('woff2');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: 'Yekan Bakh';
  src: url('/fonts/YekanBakh-VF.woff2') format('woff2-variations'),
       url('/fonts/YekanBakh-Regular.woff2') format('woff2');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: 'Peyda';
  src: url('/fonts/PeydaWebVF.woff2') format('woff2-variations'),
       url('/fonts/PeydaWeb-Regular.woff2') format('woff2');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
*/
`;

export const CLEAN_LAYOUT_HOOKS = `---
/**
 * Client-owned layout injection hooks rendered at well-defined slots in \`BaseLayout.astro\`:
 * - \`head\`: inside \`<head>\` after SEO metadata
 * - \`top-banner\`: inside \`[data-site-top-banner-region]\` at the very top of \`<body>\`
 * - \`brand-badge\`: inside header brand link beside site name
 * - \`header-actions\`: inside header action bar before mobile menu button
 * - \`footer-top\`: at top of \`<footer>\` container before grid columns
 * - \`footer-bottom\`: beside legal bar at bottom of \`<footer>\`
 */
import type { Locale } from '@/i18n/locales';

export type LayoutHookSlot =
  | 'head'
  | 'top-banner'
  | 'brand-badge'
  | 'header-actions'
  | 'footer-top'
  | 'footer-bottom';

interface Props {
  slot: LayoutHookSlot;
  locale: Locale;
  url: string;
}

const { slot, locale, url } = Astro.props;
void slot;
void locale;
void url;
---
`;

export const CLEAN_COLLECTION_HOOKS = `---
/**
 * Client-owned content-collection slot injection hooks rendered inside
 * \`BlogPostView.astro\`, \`CollectionEntryView.astro\`, \`BlogIndexView.astro\`,
 * \`CollectionIndexView.astro\`, and \`PageView.astro\`.
 *
 * Use this file to inject shared blocks or elements (e.g. a CTA banner,
 * newsletter signup, author bio, disclaimer, or \`<SectionComposer />\`) across
 * all entries of a collection (\`blog\`, \`projects\`, custom collections) without
 * duplicating markup in individual \`.mdx\` files or editing \`src/views/\`.
 *
 * Usage:
 * Views render \`<CollectionHooks hook="..." collection={...} view={...} locale={locale} url={url} entry={entry} />\`.
 *
 * Hook positions (\`hook\`):
 * - \`before-content\`: directly before \`<Content />\` on entry & page views
 * - \`after-content\`: directly after \`<Content />\` inside the article column
 * - \`after-entry\`: full-width hook below the entry (and related posts)
 * - \`sidebar\`: inside the blog post TOC sidebar column
 * - \`before-index\`: above the filter bar / grid on blog & collection indexes
 * - \`after-index\`: below the grid / pagination on blog & collection indexes
 */
import type { Locale } from '@/i18n/locales';

export type CollectionHookSlot =
  | 'before-content'
  | 'after-content'
  | 'after-entry'
  | 'sidebar'
  | 'before-index'
  | 'after-index';

export type CollectionHookView = 'entry' | 'index' | 'page';

interface Props {
  hook: CollectionHookSlot;
  collection: string;
  view: CollectionHookView;
  locale: Locale;
  url: string;
  entry?: unknown;
}

const { hook, collection, view, locale, url, entry } = Astro.props;
void hook;
void collection;
void view;
void locale;
void url;
void entry;
---
`;

export function resetClientHookFiles(rootDir) {
  const clientDir = path.join(rootDir, 'client');
  fs.mkdirSync(clientDir, { recursive: true });
  fs.writeFileSync(path.join(clientDir, 'styles.css'), CLEAN_CLIENT_STYLES, 'utf-8');
  fs.writeFileSync(path.join(clientDir, 'LayoutHooks.astro'), CLEAN_LAYOUT_HOOKS, 'utf-8');
  fs.writeFileSync(path.join(clientDir, 'CollectionHooks.astro'), CLEAN_COLLECTION_HOOKS, 'utf-8');
}
