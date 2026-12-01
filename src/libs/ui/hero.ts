export type BackdropVariant =
  | 'glow'
  | 'grid'
  | 'dots'
  | 'orbital'
  | 'wash'
  | 'noise'
  | 'net'
  | 'aurora'
  | 'stripes'
  | 'spotlight'
  | 'none';

export type PageHeroBackground = 'image-blur' | 'image' | 'backdrop' | 'none';
export type PageHeroLayout = 'band' | 'split';
export type PageHeroOverlay = 'hero' | 'gradient' | 'dark' | 'subtle';
export type PageHeroSurface = 'hero' | 'default' | 'surface' | 'subtle';

export type CollectionHeroMode = 'default' | 'minimal' | 'split' | 'none';

export interface HeroViewConfig {
  mode?: CollectionHeroMode;
  background?: PageHeroBackground;
  backdrop?: BackdropVariant;
  surface?: PageHeroSurface;
  overlay?: PageHeroOverlay;
  image?: string;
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
    explicitBackdrop ?? (background === 'backdrop' ? 'glow' : 'none');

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
  };
}
