import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { CLIENT_ICONS } from '@client/icons';
import {
  CORE_ICON_TABLER_MAP,
  resolveClientTablerIconName,
} from '@/libs/ui/icons';

type TablerIconType = 'outline' | 'filled';
type TablerIconNode = Array<[string, Record<string, string | number | boolean>]>;

export interface IconSpriteBundle {
  svg: string;
  version: string;
  symbolIds: ReadonlySet<string>;
}

const require = createRequire(import.meta.url);
const TABLER_ICONS_DIR = path.join(
  path.dirname(require.resolve('@tabler/icons-astro/package.json')),
  'dist',
  'esm',
  'icons'
);

const TABLER_CREATE_RE =
  /createTablerIcon\(\s*"([^"]+)"\s*,\s*(\[[\s\S]*\])\s*,\s*"(outline|filled)"\s*\)/;

function escapeXmlAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function serializeIconNode(nodes: TablerIconNode): string {
  return nodes
    .map(([tag, attrs]) => {
      const safeTag = tag.replace(/[^a-zA-Z0-9-]/g, '');
      const attrStr = Object.entries(attrs)
        .filter(([, val]) => val !== undefined && val !== null && val !== false)
        .map(([key, val]) => ` ${key}="${escapeXmlAttr(String(val))}"`)
        .join('');
      return `<${safeTag}${attrStr}/>`;
    })
    .join('');
}

function readTablerIconSymbol(
  tablerName: string
): { symbol: string; type: TablerIconType } | null {
  if (!/^[a-z0-9-]+$/.test(tablerName)) return null;
  const modulePath = path.join(TABLER_ICONS_DIR, `${tablerName}.mjs`);
  if (!fs.existsSync(modulePath)) return null;

  const source = fs.readFileSync(modulePath, 'utf-8');
  const match = source.match(TABLER_CREATE_RE);
  if (!match) {
    throw new Error(`[icon-sprite] Unable to parse Tabler icon module: ${modulePath}`);
  }

  const [, , rawNodes, type] = match;
  const nodes = JSON.parse(rawNodes) as TablerIconNode;
  const innerHtml = serializeIconNode(nodes);
  const symbolAttrs =
    type === 'filled'
      ? `id="tabler-${tablerName}" viewBox="0 0 24 24" fill="currentColor" stroke="none"`
      : `id="tabler-${tablerName}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;

  return {
    symbol: `<symbol ${symbolAttrs}>${innerHtml}</symbol>`,
    type: type as TablerIconType,
  };
}

function collectSpriteTablerNames(): string[] {
  const names = new Set<string>(Object.values(CORE_ICON_TABLER_MAP));
  for (const clientIcon of CLIENT_ICONS) {
    names.add(resolveClientTablerIconName(clientIcon));
  }
  return [...names].sort();
}

export function buildIconSprite(tablerNames: readonly string[] = collectSpriteTablerNames()): IconSpriteBundle {
  const symbols: string[] = [];
  const symbolIds = new Set<string>();

  for (const tablerName of tablerNames) {
    if (symbolIds.has(tablerName)) continue;
    const parsed = readTablerIconSymbol(tablerName);
    if (!parsed) continue;
    symbolIds.add(tablerName);
    symbols.push(parsed.symbol);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" aria-hidden="true" style="display:none">${symbols.join('')}</svg>`;
  const version = crypto.createHash('sha256').update(svg).digest('hex').slice(0, 8);

  return { svg, version, symbolIds };
}

let cachedBundle: IconSpriteBundle | null = null;

export function getIconSpriteSvg(): IconSpriteBundle {
  if (import.meta.env?.DEV) {
    return buildIconSprite();
  }
  if (!cachedBundle) {
    cachedBundle = buildIconSprite();
  }
  return cachedBundle;
}

export function hasTablerIconInSprite(tablerName: string): boolean {
  return getIconSpriteSvg().symbolIds.has(tablerName);
}

export function getIconSpriteHref(tablerName: string): string {
  const { version } = getIconSpriteSvg();
  return `/icons.svg?v=${version}#tabler-${tablerName}`;
}
