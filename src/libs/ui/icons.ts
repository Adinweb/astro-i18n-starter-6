/**
 * The icon vocabulary of the site, composed from core icons plus client extensions (`client/icons.ts`).
 *
 * `Icon.astro` renders icons via the generated SVG sprite (`/icons.svg`) using `<use href="..." />`,
 * while `client/ClientIcons.astro` handles custom client overrides or extra Tabler sprite icons.
 */
import * as clientIconsModule from '@client/icons';
import { CLIENT_DIRECTIONAL_ICONS, CLIENT_ICONS, type ClientIconName } from '@client/icons';

const CORE_SITE_ICONS = [
  'search',
  'globe',
  'close',
  'check',
  'menu',
  'chevron-left',
  'chevron-right',
  'chevron-down',
  'sun',
  'moon',
  'copy',
  'external-link',
  'arrow-right',
  'shield',
  'mail',
  'layers',
  'home',
  'info',
  'sparkles',
  'tag',
  'newspaper',
  'folder',
  'compass',
  'palette',
  'book-open',
  'star',
  'star-filled',
  'quote',
  'users',
  'building',
  'file',
  'alert-circle',
  'alert-triangle',
  'circle-check',
  'bell',
  'bolt',
  'clock',
  'map-pin',
  'phone',
  'rocket',
  'code',
  'award',
  'layout-grid',
  'calendar',
  'photo',
  'minus',
  'eye',
  'eye-off',
  'shopping-bag',
  'heart',
  'share',
  'chevron-up',
  'dots-vertical',
  'lock',
  'user',
  'adjustments-horizontal',
  'brand-github',
  'brand-x',
  'brand-linkedin',
  'brand-instagram',
  'brand-telegram',
  'brand-whatsapp',
  'filter',
  'map',
  'refresh',
  'wand',
  'cloud-computing',
  'headset',
  'player-play',
] as const;

export type CoreIconName = (typeof CORE_SITE_ICONS)[number];

/** Maps each core semantic icon name to its Tabler icon filename / sprite symbol slug. */
export const CORE_ICON_TABLER_MAP = {
  search: 'search',
  globe: 'world',
  close: 'x',
  check: 'check',
  menu: 'menu-2',
  'chevron-left': 'chevron-left',
  'chevron-right': 'chevron-right',
  'chevron-down': 'chevron-down',
  sun: 'sun',
  moon: 'moon',
  copy: 'copy',
  'external-link': 'external-link',
  'arrow-right': 'arrow-right',
  shield: 'shield-check',
  mail: 'mail',
  layers: 'stack-2',
  home: 'home',
  info: 'info-circle',
  sparkles: 'sparkles',
  tag: 'tag',
  newspaper: 'news',
  folder: 'folder',
  compass: 'compass',
  palette: 'palette',
  'book-open': 'book-2',
  star: 'star',
  'star-filled': 'star-filled',
  quote: 'quote',
  users: 'users',
  building: 'building',
  file: 'file',
  'alert-circle': 'alert-circle',
  'alert-triangle': 'alert-triangle',
  'circle-check': 'circle-check',
  bell: 'bell',
  bolt: 'bolt',
  clock: 'clock',
  'map-pin': 'map-pin',
  phone: 'phone',
  rocket: 'rocket',
  code: 'code',
  award: 'award',
  'layout-grid': 'layout-grid',
  calendar: 'calendar',
  photo: 'photo',
  minus: 'minus',
  eye: 'eye',
  'eye-off': 'eye-off',
  'shopping-bag': 'shopping-bag',
  heart: 'heart',
  share: 'share',
  'chevron-up': 'chevron-up',
  'dots-vertical': 'dots-vertical',
  lock: 'lock',
  user: 'user',
  'adjustments-horizontal': 'adjustments-horizontal',
  'brand-github': 'brand-github',
  'brand-x': 'brand-x',
  'brand-linkedin': 'brand-linkedin',
  'brand-instagram': 'brand-instagram',
  'brand-telegram': 'brand-telegram',
  'brand-whatsapp': 'brand-whatsapp',
  filter: 'filter',
  map: 'map',
  refresh: 'refresh',
  wand: 'wand',
  'cloud-computing': 'cloud-computing',
  headset: 'headset',
  'player-play': 'player-play',
} as const satisfies Record<CoreIconName, string>;

export const SITE_ICONS = [...CORE_SITE_ICONS, ...CLIENT_ICONS] as const;

export type IconName = CoreIconName | ClientIconName;

/** Rendered when a name is unknown at runtime (data-driven menus, user content). */
export const FALLBACK_ICON: CoreIconName = 'file';

const CORE_ICON_SET: ReadonlySet<string> = new Set(CORE_SITE_ICONS);
const CLIENT_ICON_SET: ReadonlySet<string> = new Set(CLIENT_ICONS);
const SITE_ICON_SET: ReadonlySet<string> = new Set(SITE_ICONS);

function isCoreIconName(name: string | undefined): name is CoreIconName {
  return typeof name === 'string' && CORE_ICON_SET.has(name);
}

export function isClientIconName(name: string | undefined): name is ClientIconName {
  return typeof name === 'string' && CLIENT_ICON_SET.has(name);
}

export function isIconName(name: string | undefined): name is IconName {
  return typeof name === 'string' && SITE_ICON_SET.has(name);
}

function resolveCoreIconName(name: string | undefined): CoreIconName {
  return isCoreIconName(name) ? name : FALLBACK_ICON;
}

/**
 * Resolves a core semantic icon name to its underlying Tabler icon slug.
 */
export function resolveCoreTablerIconName(name: string | undefined): string {
  return CORE_ICON_TABLER_MAP[resolveCoreIconName(name)];
}

/**
 * Resolves optional `CLIENT_ICON_TABLER_MAP` exported from `client/icons.ts`
 * so client projects can map semantic client icon keys to Tabler sprite icons.
 */
function getClientTablerIconMap(): Readonly<Record<string, string>> {
  const mod = clientIconsModule as { CLIENT_ICON_TABLER_MAP?: Record<string, string> };
  return mod.CLIENT_ICON_TABLER_MAP ?? {};
}

export function resolveClientTablerIconName(name: string): string {
  const map = getClientTablerIconMap();
  return map[name] ?? name;
}

export function isFilledTablerIcon(tablerName: string): boolean {
  return tablerName.endsWith('-filled');
}

/**
 * Resolves an arbitrary icon string from content or data to a name this build
 * actually ships. Callers therefore never have to branch on undefined.
 */
export function resolveIconName(name: string | undefined): IconName {
  return isIconName(name) ? name : FALLBACK_ICON;
}

/**
 * Icons that point along the reading direction and therefore mirror in RTL.
 */
const DIRECTIONAL_ICONS: ReadonlySet<string> = new Set<string>([
  'arrow-right',
  'chevron-left',
  'chevron-right',
  ...CLIENT_DIRECTIONAL_ICONS,
]);

export function isDirectionalIcon(name: string | undefined): boolean {
  return isIconName(name) && DIRECTIONAL_ICONS.has(name);
}
