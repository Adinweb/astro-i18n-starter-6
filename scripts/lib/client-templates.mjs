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
 * rule below, and set \`"typography": { "bodyPreset": "iransans" }\` (or \`"yekan-bakh"\` / \`"peyda"\`)
 * on the target locale (e.g. \`fa\`) in \`client/locales.json\`.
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

export const CLEAN_CLIENT_CONTENT = `import type { Locale } from '@/i18n/locales';

export interface ClientContentTypeMeta {
  label?: (locale: Locale) => string;
  description?: (locale: Locale) => string;
  icon?: string;
}

/**
 * Client-owned Astro content collections spread into \`src/content.config.ts\`.
 * Follow the \`<group>/<locale>.mdx\` entry convention so routing, alternates,
 * and \`audit:i18n\` work automatically.
 */
export const clientCollections = {} as const;

/**
 * Optional UI metadata for custom collections registered in \`clientCollections\`
 * and \`client/config.json\` -> \`content.types\`.
 */
export const CLIENT_CONTENT_TYPES: Record<string, ClientContentTypeMeta> = {};
`;

export const CLEAN_CLIENT_ICONS_TS = `/**
 * Client-owned icon extensions.
 *
 * Register custom icon names in \`CLIENT_ICONS\` (automatically included in the
 * \`/icons.svg\` SVG sprite when they match \`@tabler/icons-astro\` icon slugs).
 * Optionally export \`CLIENT_ICON_TABLER_MAP\` to alias custom names to Tabler
 * icon slugs, or map custom non-Tabler components inside \`client/ClientIcons.astro\`.
 */
export const CLIENT_ICONS = [] as const;

export type ClientIconName = (typeof CLIENT_ICONS)[number];

/** Custom client icons that should mirror (\`rtl:rotate-180\`) in RTL layouts. */
export const CLIENT_DIRECTIONAL_ICONS = [] as const;
`;

export const CLEAN_CLIENT_ICONS_ASTRO = `---
/**
 * Client icon renderer extension point.
 *
 * Any Tabler icon declared in \`client/icons.ts\` (\`CLIENT_ICONS\`) is
 * automatically bundled into \`/icons.svg\` and rendered via \`<use>\` below.
 * For non-Tabler custom SVG components, import them here and add them to \`ICONS\`.
 */
import { isFilledTablerIcon, resolveClientTablerIconName } from '@/libs/ui/icons';
import { getIconSpriteHref, hasTablerIconInSprite } from '@/libs/ui/icon-sprite';

interface Props {
  name: string;
  size?: number | string;
  class?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
  'aria-label'?: string;
}

const ICONS: Record<string, any> = {};

const {
  name,
  size = 20,
  class: className = '',
  'aria-hidden': ariaHidden = true,
  'aria-label': ariaLabel,
} = Astro.props;

const IconComponent = ICONS[name];
const tablerName = IconComponent ? '' : resolveClientTablerIconName(name);
const useSprite = !IconComponent && hasTablerIconInSprite(tablerName);
const isFilled = useSprite && isFilledTablerIcon(tablerName);
const spriteHref = useSprite ? getIconSpriteHref(tablerName) : '';
const svgClass = [\`tabler-icon tabler-icon-\${tablerName}\`, className].filter(Boolean).join(' ');
---

{
  IconComponent ? (
    <IconComponent
      size={size}
      class={className}
      aria-hidden={ariaLabel ? undefined : ariaHidden}
      aria-label={ariaLabel}
      role={ariaLabel ? 'img' : 'presentation'}
    />
  ) : (
    useSprite && (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={isFilled ? 'currentColor' : 'none'}
        stroke={isFilled ? 'none' : 'currentColor'}
        stroke-width={isFilled ? undefined : '2'}
        stroke-linecap={isFilled ? undefined : 'round'}
        stroke-linejoin={isFilled ? undefined : 'round'}
        class={svgClass}
        aria-hidden={ariaLabel ? undefined : ariaHidden}
        aria-label={ariaLabel}
        role={ariaLabel ? 'img' : 'presentation'}
      >
        <use href={spriteHref} />
      </svg>
    )
  )
}
`;

export const CLEAN_CLIENT_TEMPLATES = `import type { AstroComponentFactory } from 'astro/runtime/server/index.js';

/**
 * Client-owned Astro page templates (\`client/templates/\`).
 *
 * - \`"default"\`: replaces the built-in page template for all standard pages when
 *   \`template\` is omitted in page frontmatter.
 * - \`"home"\`: overrides the built-in starter homepage template.
 * - \`"<name>"\`: matched by \`template: "<name>"\` in page frontmatter.
 */
export const CLIENT_PAGE_TEMPLATES: Record<string, AstroComponentFactory> = {};

/**
 * Client-owned Astro templates for content collections (\`blog\`, \`projects\`, or
 * any custom collection in \`content.types\`).
 *
 * Resolution order:
 * - Entry views: \`entry.data.template\` -> \`"<collection>:entry"\` -> \`"<collection>"\`
 * - Index views: \`"<collection>:index"\`
 */
export const CLIENT_COLLECTION_TEMPLATES: Record<string, AstroComponentFactory> = {};

/**
 * Client-owned site chrome overrides rendered by \`BaseLayout.astro\`.
 *
 * - \`header\`: replaces the default inner header bar inside \`<header data-site-header>\`.
 * - \`mobileDrawer\`: replaces the default \`<aside data-mobile-panel>\` drawer panel inside \`#mobile-nav-menu\`.
 * - \`footer\`: replaces the default \`<footer>\` landmark.
 */
export interface ClientLayoutTemplates {
  header?: AstroComponentFactory;
  mobileDrawer?: AstroComponentFactory;
  footer?: AstroComponentFactory;
}

export const CLIENT_LAYOUT_TEMPLATES: ClientLayoutTemplates = {};
`;

export const CLEAN_CLIENT_BLOCKS = `import type { AstroComponentFactory } from 'astro/runtime/server/index.js';

/**
 * Client-owned custom or overridden section blocks (\`client/blocks/\`).
 *
 * Register Astro components here to make them usable inside \`<SectionComposer />\`,
 * page frontmatter \`sections: [{ block, props }]\`, \`ui.homeSections\`, and \`site:apply\`.
 * Using a built-in block name (such as \`"LandingHeroSplit"\` or \`"CtaBanner"\`) overrides
 * that block cleanly without modifying \`src/components/blocks/\`.
 */
export const CLIENT_BLOCKS: Record<string, AstroComponentFactory> = {};

/**
 * Client block names that act as primary hero sections and automatically
 * manage single-\`<h1>\` assignment (\`headingTag: 'h1' | 'h2'\`).
 */
export const CLIENT_HERO_BLOCKS: readonly string[] = [];
`;

function extractBalancedObjectKeys(source, exportName) {
  const keys = new Set();
  const assignRe = new RegExp(
    `(?:export\\s+)?(?:const|let|var)\\s+${exportName}(?:\\s*:[^=]+)?\\s*=\\s*\\{`
  );
  const match = assignRe.exec(source);
  if (match) {
    let depth = 1;
    let index = match.index + match[0].length;
    const start = index;
    let quote = null;
    while (index < source.length && depth > 0) {
      const ch = source[index];
      const prev = source[index - 1];
      if (quote) {
        if (ch === quote && prev !== '\\') quote = null;
      } else if (ch === '\'' || ch === '"' || ch === '`') {
        quote = ch;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
      index += 1;
    }
    const body = source.slice(start, index);
    for (const part of body.split(',')) {
      const trimmed = part.trim();
      if (!trimmed || trimmed.startsWith('...')) continue;
      const keyMatch = trimmed.match(/^(?:['"]([^'"]+)['"]|([A-Za-z_$][A-Za-z0-9_$]*))(?:\s*:|$)/);
      if (keyMatch) {
        keys.add(keyMatch[1] ?? keyMatch[2]);
      }
    }
  }

  const dotRe = new RegExp(`\\b${exportName}\\.([A-Za-z_$][A-Za-z0-9_$]*)\\s*=`, 'g');
  for (const m of source.matchAll(dotRe)) keys.add(m[1]);
  const bracketRe = new RegExp(`\\b${exportName}\\[['"]([^'"]+)['"]\\]\\s*=`, 'g');
  for (const m of source.matchAll(bracketRe)) keys.add(m[1]);

  return keys;
}

function extractStringArrayItems(source, exportName) {
  const items = new Set();
  const assignRe = new RegExp(
    `(?:export\\s+)?(?:const|let|var)\\s+${exportName}(?:\\s*:[^=]+)?\\s*=\\s*\\[`
  );
  const match = assignRe.exec(source);
  if (!match) return items;

  let depth = 1;
  let index = match.index + match[0].length;
  const start = index;
  let quote = null;
  while (index < source.length && depth > 0) {
    const ch = source[index];
    const prev = source[index - 1];
    if (quote) {
      if (ch === quote && prev !== '\\') quote = null;
    } else if (ch === '\'' || ch === '"' || ch === '`') {
      quote = ch;
    } else if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) break;
    }
    index += 1;
  }
  const body = source.slice(start, index);
  for (const m of body.matchAll(/['"]([^'"]+)['"]/g)) {
    if (m[1]) items.add(m[1]);
  }
  return items;
}

/**
 * Inspects `client/templates/index.ts` statically to determine which page,
 * collection, and layout template keys are registered by the client.
 *
 * @param {string} rootDir
 */
export function inspectClientTemplateRegistrations(rootDir) {
  const indexFile = path.join(rootDir, 'client', 'templates', 'index.ts');
  if (!fs.existsSync(indexFile)) {
    return {
      pageKeys: new Set(),
      collectionKeys: new Set(),
      layoutKeys: new Set(),
    };
  }
  const raw = fs.readFileSync(indexFile, 'utf-8');
  const stripped = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
  return {
    pageKeys: extractBalancedObjectKeys(stripped, 'CLIENT_PAGE_TEMPLATES'),
    collectionKeys: extractBalancedObjectKeys(stripped, 'CLIENT_COLLECTION_TEMPLATES'),
    layoutKeys: extractBalancedObjectKeys(stripped, 'CLIENT_LAYOUT_TEMPLATES'),
  };
}

/**
 * Inspects `client/blocks/index.ts` statically to determine which custom or
 * override section block names are registered by the client.
 *
 * @param {string} rootDir
 */
export function inspectClientBlockRegistrations(rootDir) {
  const indexFile = path.join(rootDir, 'client', 'blocks', 'index.ts');
  if (!fs.existsSync(indexFile)) {
    return {
      blockKeys: new Set(),
      heroKeys: new Set(),
    };
  }
  const raw = fs.readFileSync(indexFile, 'utf-8');
  const stripped = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
  return {
    blockKeys: extractBalancedObjectKeys(stripped, 'CLIENT_BLOCKS'),
    heroKeys: extractStringArrayItems(stripped, 'CLIENT_HERO_BLOCKS'),
  };
}

function extractClientBlockImportMap(strippedSource) {
  const imports = new Map();
  const defaultImportRe = /^\s*import\s+([A-Za-z_$][A-Za-z0-9_$]*)\s+from\s+['"]([^'"]+)['"]\s*;?/gm;
  for (const match of strippedSource.matchAll(defaultImportRe)) {
    if (match[1] && match[2]) {
      imports.set(match[1], match[2]);
    }
  }

  const blockSources = new Map();
  const assignRe = /(?:export\s+)?(?:const|let|var)\s+CLIENT_BLOCKS(?:\s*:[^=]+)?\s*=\s*\{/;
  const match = assignRe.exec(strippedSource);
  if (match) {
    let depth = 1;
    let index = match.index + match[0].length;
    const start = index;
    let quote = null;
    while (index < strippedSource.length && depth > 0) {
      const ch = strippedSource[index];
      const prev = strippedSource[index - 1];
      if (quote) {
        if (ch === quote && prev !== '\\') quote = null;
      } else if (ch === '\'' || ch === '"' || ch === '`') {
        quote = ch;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
      index += 1;
    }
    const body = strippedSource.slice(start, index);
    for (const part of body.split(',')) {
      const trimmed = part.trim();
      if (!trimmed || trimmed.startsWith('...')) continue;
      const kv = trimmed.match(/^(?:['"]([^'"]+)['"]|([A-Za-z_$][A-Za-z0-9_$]*))\s*:\s*([A-Za-z_$][A-Za-z0-9_$]*)$/);
      if (kv) {
        const key = kv[1] ?? kv[2];
        const ident = kv[3];
        if (key && imports.has(ident)) blockSources.set(key, imports.get(ident));
        continue;
      }
      const shorthand = trimmed.match(/^([A-Za-z_$][A-Za-z0-9_$]*)$/);
      if (shorthand && imports.has(shorthand[1])) {
        blockSources.set(shorthand[1], imports.get(shorthand[1]));
      }
    }
  }

  for (const m of strippedSource.matchAll(/\bCLIENT_BLOCKS\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
    if (m[1] && imports.has(m[2])) blockSources.set(m[1], imports.get(m[2]));
  }
  for (const m of strippedSource.matchAll(/\bCLIENT_BLOCKS\[['"]([^'"]+)['"]\]\s*=\s*([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
    if (m[1] && imports.has(m[2])) blockSources.set(m[1], imports.get(m[2]));
  }

  return blockSources;
}

/**
 * Inspects a custom section block registered in `client/blocks/index.ts` to
 * see whether its `.astro` template renders a primary hero (`<h1>`,
 * `<HeroHeadline>`, or `<HeroCopy>`) even if omitted from `CLIENT_HERO_BLOCKS`.
 *
 * @param {string} rootDir
 * @param {string} blockName
 * @param {{ blockKeys: Set<string>; heroKeys: Set<string> }} [registrations]
 */
export function inspectCustomSectionHero(
  rootDir,
  blockName,
  registrations = inspectClientBlockRegistrations(rootDir)
) {
  const isRegisteredClientBlock = Boolean(blockName && registrations.blockKeys.has(blockName));
  const isDeclaredHero = Boolean(blockName && registrations.heroKeys.has(blockName));

  if (!isRegisteredClientBlock || isDeclaredHero) {
    return {
      isRegisteredClientBlock,
      isDeclaredHero,
      filePath: null,
      hasHeroMarkup: isDeclaredHero,
      isCustomHero: false,
    };
  }

  const indexFile = path.join(rootDir, 'client', 'blocks', 'index.ts');
  const blocksDir = path.join(rootDir, 'client', 'blocks');
  let resolvedFile = null;

  if (fs.existsSync(indexFile)) {
    const rawIndex = fs.readFileSync(indexFile, 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');
    const importMap = extractClientBlockImportMap(rawIndex);
    const importSpec = importMap.get(blockName);
    if (importSpec && importSpec.startsWith('.')) {
      const candidate = path.resolve(blocksDir, importSpec);
      const workspaceRoot = path.resolve(rootDir);
      if (
        (candidate.startsWith(workspaceRoot + path.sep) || candidate === workspaceRoot) &&
        fs.existsSync(candidate) &&
        fs.statSync(candidate).isFile()
      ) {
        resolvedFile = candidate;
      }
    }
  }

  if (!resolvedFile) {
    const directCandidate = path.join(blocksDir, `${blockName}.astro`);
    if (fs.existsSync(directCandidate) && fs.statSync(directCandidate).isFile()) {
      resolvedFile = directCandidate;
    }
  }

  if (!resolvedFile) {
    return {
      isRegisteredClientBlock,
      isDeclaredHero,
      filePath: null,
      hasHeroMarkup: false,
      isCustomHero: false,
    };
  }

  const astroSource = fs
    .readFileSync(resolvedFile, 'utf-8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const hasHeroMarkup = /(?:<h1[\s>]|<(?:HeroHeadline|HeroCopy)\b)/.test(astroSource);

  return {
    isRegisteredClientBlock,
    isDeclaredHero,
    filePath: resolvedFile,
    hasHeroMarkup,
    isCustomHero: hasHeroMarkup,
  };
}


export function resetClientHookFiles(rootDir) {
  const clientDir = path.join(rootDir, 'client');
  fs.mkdirSync(clientDir, { recursive: true });
  fs.writeFileSync(path.join(clientDir, 'styles.css'), CLEAN_CLIENT_STYLES, 'utf-8');
  fs.writeFileSync(path.join(clientDir, 'LayoutHooks.astro'), CLEAN_LAYOUT_HOOKS, 'utf-8');
  fs.writeFileSync(path.join(clientDir, 'CollectionHooks.astro'), CLEAN_COLLECTION_HOOKS, 'utf-8');
}

export function resetClientExtensionFiles(rootDir) {
  const clientDir = path.join(rootDir, 'client');
  const templatesDir = path.join(clientDir, 'templates');
  const blocksDir = path.join(clientDir, 'blocks');
  fs.mkdirSync(templatesDir, { recursive: true });
  fs.mkdirSync(blocksDir, { recursive: true });
  fs.writeFileSync(path.join(clientDir, 'content.ts'), CLEAN_CLIENT_CONTENT, 'utf-8');
  fs.writeFileSync(path.join(clientDir, 'icons.ts'), CLEAN_CLIENT_ICONS_TS, 'utf-8');
  fs.writeFileSync(path.join(clientDir, 'ClientIcons.astro'), CLEAN_CLIENT_ICONS_ASTRO, 'utf-8');
  fs.writeFileSync(path.join(templatesDir, 'index.ts'), CLEAN_CLIENT_TEMPLATES, 'utf-8');
  fs.writeFileSync(path.join(blocksDir, 'index.ts'), CLEAN_CLIENT_BLOCKS, 'utf-8');
}

export function resetClientNavigationFile(rootDir) {
  const clientDir = path.join(rootDir, 'client');
  fs.mkdirSync(clientDir, { recursive: true });
  fs.writeFileSync(path.join(clientDir, 'navigation.ts'), MINIMAL_CLIENT_NAV, 'utf-8');
}

