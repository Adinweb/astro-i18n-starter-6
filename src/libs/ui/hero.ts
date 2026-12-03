import {
  BACKDROP_VARIANTS,
  COLLECTION_HERO_MODES,
  HERO_BACKGROUNDS,
  HERO_LAYOUTS,
  HERO_OVERLAYS,
  HERO_SURFACES,
} from '../../../scripts/lib/schema-rules.mjs';

export type BackdropVariant = (typeof BACKDROP_VARIANTS)[number];
export type PageHeroBackground = (typeof HERO_BACKGROUNDS)[number];
export type PageHeroLayout = (typeof HERO_LAYOUTS)[number];
export type PageHeroOverlay = (typeof HERO_OVERLAYS)[number];
export type PageHeroSurface = (typeof HERO_SURFACES)[number];
export type CollectionHeroMode = (typeof COLLECTION_HERO_MODES)[number];

export interface HeroViewConfig {
  mode?: CollectionHeroMode;
  background?: PageHeroBackground;
  backdrop?: BackdropVariant;
  surface?: PageHeroSurface;
  overlay?: PageHeroOverlay;
  image?: string;
  icon?: string;
}

export interface CollectionHeroConfig {
  index?: HeroViewConfig;
  entry?: HeroViewConfig;
}

export interface HeroFrontmatterOverrides {
  hero?: boolean | CollectionHeroMode;
  heroBackground?: PageHeroBackground;
  heroBackdrop?: BackdropVariant;
  heroSurface?: PageHeroSurface;
  heroOverlay?: PageHeroOverlay;
  heroIcon?: string;
}

export type HeroViewRole =
  | 'page'
  | 'blog-index'
  | 'blog-entry'
  | 'collection-index'
  | 'collection-entry';

export interface ResolvedViewHero {
  mode: CollectionHeroMode;
  isFullHero: boolean;
  isDefaultHero: boolean;
  isMinimalHero: boolean;
  isSplitHero: boolean;
  layout: PageHeroLayout;
  background: PageHeroBackground;
  backdrop: BackdropVariant;
  surface: PageHeroSurface;
  overlay: PageHeroOverlay;
  /** Surface passed to inner typography components (`HeroCopy` / `Breadcrumbs`) for contrast. */
  effectiveSurface: PageHeroSurface;
  configImage?: string;
  icon?: string;
}

/** Shared base background + foreground classes for sections, headers, and heroes. */
export const SURFACE_BASE_CLASSES: Record<PageHeroSurface, string> = {
  hero: 'bg-hero-base text-hero-fg print:bg-bg print:text-fg',
  default: 'bg-bg text-fg',
  surface: 'bg-surface text-fg',
  subtle: 'bg-surface/60 text-fg',
};

/**
 * Returns semantic surface + border classes for `<PageHero>` and Hero section blocks.
 * - `'box'` (Hero blocks): full border on `'surface'`/`'subtle'`, bottom border on `'default'`.
 * - `'bottom'` (`<PageHero>`): bottom divider border on all light/dark adaptive surfaces.
 */
export function getHeroBandSurfaceClasses(
  surface: PageHeroSurface,
  borderStyle: 'box' | 'bottom' = 'box'
): string {
  if (surface === 'hero') return SURFACE_BASE_CLASSES.hero;
  if (surface === 'default') return `border-b border-border ${SURFACE_BASE_CLASSES.default}`;
  const borderClass = borderStyle === 'bottom' ? 'border-b border-border' : 'border border-border';
  return `${borderClass} ${SURFACE_BASE_CLASSES[surface]}`;
}

const HERO_PHOTO_OVERLAY_MAP: Record<PageHeroOverlay, readonly string[]> = {
  dark: [
    'absolute inset-0 bg-hero-base/55',
    'absolute inset-0 bg-linear-to-t from-hero-base/95 via-hero-base/55 to-hero-base/40',
    'absolute inset-x-0 top-0 h-36 bg-linear-to-b from-hero-base/75 to-transparent',
  ],
  subtle: [
    'absolute inset-0 bg-hero-base/25',
    'absolute inset-0 bg-linear-to-t from-hero-base/85 via-hero-base/35 to-hero-base/20',
    'absolute inset-x-0 top-0 h-36 bg-linear-to-b from-hero-base/75 to-transparent',
  ],
  gradient: [
    'absolute inset-0 bg-hero-base/30',
    'absolute inset-0 bg-linear-to-t from-hero-base/90 from-8% via-hero-base/50 via-50% to-transparent to-90%',
    'absolute inset-0 bg-linear-to-r from-hero-base/80 from-10% via-hero-base/35 via-55% to-transparent rtl:bg-linear-l',
    'absolute inset-x-0 top-0 h-36 bg-linear-to-b from-hero-base/75 to-transparent',
  ],
  hero: [
    'absolute inset-0 bg-hero-base/35',
    'absolute inset-0 bg-linear-to-t from-hero-base/95 from-8% via-hero-base/70 via-48% to-transparent to-90%',
    'absolute inset-x-0 top-0 h-36 bg-linear-to-b from-hero-base/75 to-transparent',
  ],
};

const PARALLAX_PHOTO_OVERLAY_MAP: Record<PageHeroOverlay, readonly string[]> = {
  dark: [
    'absolute inset-0 bg-hero-base/55',
    'absolute inset-0 bg-linear-to-t from-hero-base/80 via-hero-base/30 to-hero-base/35',
  ],
  subtle: [
    'absolute inset-0 bg-hero-base/25',
    'absolute inset-0 bg-linear-to-t from-hero-base/75 via-hero-base/25 to-hero-base/20',
  ],
  gradient: [
    'absolute inset-0 bg-hero-base/35',
    'absolute inset-0 bg-linear-to-t from-hero-base/85 from-5% via-hero-base/45 via-55% to-hero-base/25',
    'absolute inset-0 bg-linear-to-r from-hero-base/85 from-10% via-hero-base/45 via-55% to-transparent rtl:bg-linear-l',
  ],
  hero: [
    'absolute inset-0 bg-hero-base/35',
    'absolute inset-0 bg-linear-to-b from-hero-base/55 via-hero-base/30 to-hero-base/80',
  ],
};

/** Returns scrim gradient layer classes for photo hero or parallax sections. */
export function getPhotoOverlayLayers(
  overlay: PageHeroOverlay = 'hero',
  mode: 'hero' | 'parallax' = 'hero'
): readonly string[] {
  const map = mode === 'parallax' ? PARALLAX_PHOTO_OVERLAY_MAP : HERO_PHOTO_OVERLAY_MAP;
  return map[overlay] ?? map.hero;
}

/** Extracts hero override fields from a content entry `data` frontmatter object. */
export function extractHeroFrontmatter(
  data: Record<string, unknown> | null | undefined
): HeroFrontmatterOverrides {
  if (!data) return {};
  return {
    hero: data.hero as boolean | CollectionHeroMode | undefined,
    heroBackground: data.heroBackground as PageHeroBackground | undefined,
    heroBackdrop: data.heroBackdrop as BackdropVariant | undefined,
    heroSurface: data.heroSurface as PageHeroSurface | undefined,
    heroOverlay: data.heroOverlay as PageHeroOverlay | undefined,
    heroIcon: typeof data.heroIcon === 'string' ? data.heroIcon : undefined,
  };
}

const ROLE_DEFAULT_MODES: Record<HeroViewRole, CollectionHeroMode> = {
  page: 'none',
  'blog-index': 'default',
  'blog-entry': 'default',
  'collection-index': 'minimal',
  'collection-entry': 'default',
};

export function normalizeHeroMode(
  raw: boolean | CollectionHeroMode | undefined,
  fallback: CollectionHeroMode
): CollectionHeroMode {
  if (raw === true) return 'default';
  if (raw === false) return 'none';
  if (raw === 'default' || raw === 'minimal' || raw === 'split' || raw === 'none') {
    return raw;
  }
  return fallback;
}

export function resolveViewHeroConfig(options: {
  role: HeroViewRole;
  typeHero?: HeroViewConfig;
  frontmatter?: HeroFrontmatterOverrides;
}): ResolvedViewHero {
  const { role, typeHero, frontmatter } = options;
  const roleDefaultMode = ROLE_DEFAULT_MODES[role];
  const fallbackMode = typeHero?.mode ?? roleDefaultMode;
  const mode = normalizeHeroMode(frontmatter?.hero, fallbackMode);

  const explicitBackdrop = frontmatter?.heroBackdrop ?? typeHero?.backdrop;
  const explicitSurface = frontmatter?.heroSurface ?? typeHero?.surface;
  const overlay: PageHeroOverlay = frontmatter?.heroOverlay ?? typeHero?.overlay ?? 'hero';

  const isSplitHero = mode === 'split';
  const isDefaultHero = mode === 'default';
  const isMinimalHero = mode === 'minimal';
  const isFullHero = isDefaultHero || isSplitHero;
  const layout: PageHeroLayout = isSplitHero ? 'split' : 'band';

  const hasEntryExplicitBackdrop =
    Boolean(frontmatter?.heroBackdrop) && frontmatter?.heroBackdrop !== 'none';
  const hasTypeExplicitBackdrop =
    Boolean(typeHero?.backdrop) && typeHero?.backdrop !== 'none';

  let background: PageHeroBackground;
  if (frontmatter?.heroBackground) {
    background = frontmatter.heroBackground;
  } else if (hasEntryExplicitBackdrop || frontmatter?.hero === 'split') {
    background = 'backdrop';
  } else if (typeHero?.background) {
    background = typeHero.background;
  } else if (isSplitHero || hasTypeExplicitBackdrop) {
    background = 'backdrop';
  } else if (isMinimalHero) {
    background = 'none';
  } else {
    background = 'image-blur';
  }

  const backdrop: BackdropVariant =
    explicitBackdrop ??
    (background === 'backdrop' ? 'glow' : background === 'geometric' ? 'grid' : 'none');

  const surface: PageHeroSurface =
    explicitSurface ?? (isMinimalHero ? 'default' : 'hero');

  const hasPhotoBackdrop =
    isFullHero && (background === 'image-blur' || background === 'image');

  const effectiveSurface: PageHeroSurface = hasPhotoBackdrop ? 'hero' : surface;

  return {
    mode,
    isFullHero,
    isDefaultHero,
    isMinimalHero,
    isSplitHero,
    layout,
    background,
    backdrop,
    surface,
    overlay,
    effectiveSurface,
    configImage: typeHero?.image,
    icon: frontmatter?.heroIcon ?? typeHero?.icon,
  };
}
