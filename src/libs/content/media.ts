import type { ImageMetadata } from 'astro';
import type { getImage } from 'astro:assets';

/**
 * Unified image value accepted across content schemas, declarative `sections`
 * props, `<SectionComposer />`, and `<ResponsiveImage />`:
 * - `ImageMetadata` resolved from `src/assets/` or `src/content/` via Astro/Vite
 * - Root-relative `public/` paths (such as Studio uploads `/uploads/...`) or `https://...` URLs
 */
export type ContentImage = ImageMetadata | string;

const DEFAULT_CATALOG_COVER_WIDTHS = [320, 480, 640, 800] as const;
const DEFAULT_CATALOG_COVER_SIZES =
  '(min-width: 1280px) 390px, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 94vw';

export interface CatalogCoverResolution {
  src: string | null;
  srcSet: string | null;
  sizes: string | null;
  width: number | null;
  height: number | null;
}

export function isImageMetadata(value: unknown): value is ImageMetadata {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ImageMetadata).src === 'string' &&
    typeof (value as ImageMetadata).width === 'number' &&
    typeof (value as ImageMetadata).height === 'number'
  );
}

export function isSvgMetadata(value: unknown): value is ImageMetadata & { format: 'svg' } {
  return isImageMetadata(value) && value.format === 'svg';
}

/**
 * Computes strictly ascending responsive `widths` capped at both the container's
 * largest target width and the source asset's intrinsic width so Astro never
 * upscales raster images or leaks oversized full-bleed candidates into small slots.
 */
export function computeWidths(source: ImageMetadata, targets: readonly number[]): number[] {
  const validTargets = targets.filter((w) => Number.isFinite(w) && w > 0);
  const maxTarget = validTargets.length > 0 ? Math.max(...validTargets) : source.width;
  const candidates =
    source.width <= maxTarget ? [...validTargets, source.width] : validTargets;
  const unique = [...new Set(candidates)]
    .filter((w) => w <= source.width)
    .sort((a, b) => a - b);
  return unique.length > 0 ? unique : [source.width];
}

/**
 * Resolves either an `ImageMetadata` object or a string path/URL into a usable URL.
 */
export function resolveContentImageUrl(
  image: ContentImage | null | undefined,
  toAbsolute: (path: string) => string = (value) => value
): string | undefined {
  if (!image) return undefined;
  if (typeof image === 'string') {
    const trimmed = image.trim();
    return trimmed ? toAbsolute(trimmed) : undefined;
  }
  return image.src ? toAbsolute(image.src) : undefined;
}

export interface HeroMediaPreset {
  widths: readonly number[];
  sizes: string;
  format: 'webp';
  quality: number;
}

/**
 * Single source of truth for responsive hero media presets shared between
 * `<ResponsiveImage>` / `<PageHero>` markup and `<link rel="preload" as="image">`.
 */
export const HERO_MEDIA_PRESETS = {
  pageHeroBand: {
    widths: [480, 768, 1024, 1280, 1920, 2560],
    sizes: '100vw',
    format: 'webp',
    quality: 70,
  },
  pageHeroSplit: {
    widths: [480, 640, 800, 1024],
    sizes: '(min-width: 1280px) 490px, (min-width: 1024px) 38vw, 94vw',
    format: 'webp',
    quality: 80,
  },
  landingHeroSplit: {
    widths: [480, 640, 880, 1080, 1280],
    sizes: '(min-width: 1280px) 600px, (min-width: 1024px) 46vw, 94vw',
    format: 'webp',
    quality: 78,
  },
  heroOrbCutout: {
    widths: [360, 512, 768, 864],
    sizes: '(min-width: 1024px) 26rem, 84vw',
    format: 'webp',
    quality: 78,
  },
  heroOrbCard: {
    widths: [360, 512, 768, 864],
    sizes: '(min-width: 1024px) 24rem, 80vw',
    format: 'webp',
    quality: 78,
  },
  heroShowcase: {
    widths: [720, 1080, 1440],
    sizes: '(min-width: 1024px) 62rem, 94vw',
    format: 'webp',
    quality: 78,
  },
  heroParallax: {
    widths: [480, 768, 1024, 1440],
    sizes: '(min-width: 1280px) 1280px, 100vw',
    format: 'webp',
    quality: 75,
  },
} as const satisfies Record<string, HeroMediaPreset>;

export interface HeroImagePreload {
  href: string;
  imageSrcSet?: string;
  imageSizes?: string;
  type?: string;
}

/**
 * Resolves a `<link rel="preload" as="image">` descriptor whose `imagesrcset` and
 * `imagesizes` match the rendered WebP variants of `<ResponsiveImage>` / `<PageHero>`.
 */
export async function resolveHeroImagePreload(
  rawImage: ContentImage | null | undefined,
  getImageFn: typeof getImage,
  preset: HeroMediaPreset,
  resolveAssetFn?: (value: ContentImage) => Promise<ContentImage | undefined>
): Promise<HeroImagePreload | undefined> {
  if (!rawImage) return undefined;
  const resolved = resolveAssetFn ? ((await resolveAssetFn(rawImage)) ?? rawImage) : rawImage;

  if (typeof resolved === 'string') {
    const trimmed = resolved.trim();
    return trimmed ? { href: trimmed } : undefined;
  }

  if (!isImageMetadata(resolved)) return undefined;

  if (resolved.format === 'svg') {
    return resolved.src ? { href: resolved.src } : undefined;
  }

  const responsiveWidths = computeWidths(resolved, preset.widths);
  const variants = await Promise.all(
    responsiveWidths.map(async (width) => {
      const optimized = await getImageFn({
        src: resolved,
        width,
        format: preset.format,
        quality: preset.quality,
      });
      return { width, src: optimized.src };
    })
  );
  const largest = variants[variants.length - 1];
  if (!largest?.src) return undefined;

  return {
    href: largest.src,
    imageSrcSet: variants.map((v) => `${v.src} ${v.width}w`).join(', '),
    imageSizes: preset.sizes,
    type: `image/${preset.format}`,
  };
}

/**
 * Resolves the `<head>` image preload hint for views rendering `<PageHero>`
 * (both photo-backed full heroes and split heroes).
 */
export async function resolvePageHeroPreload(options: {
  heroConfig: {
    isFullHero: boolean;
    isSplitHero: boolean;
    background: string;
  };
  heroImage: ContentImage | undefined;
  defaultHeroImage: ContentImage;
  getImageFn: typeof getImage;
  resolveAssetFn?: (value: ContentImage) => Promise<ContentImage | undefined>;
}): Promise<HeroImagePreload | undefined> {
  const { heroConfig, heroImage, defaultHeroImage, getImageFn, resolveAssetFn } = options;
  if (!heroConfig.isFullHero) return undefined;

  if (heroConfig.isSplitHero && heroImage) {
    return resolveHeroImagePreload(
      heroImage,
      getImageFn,
      HERO_MEDIA_PRESETS.pageHeroSplit,
      resolveAssetFn
    );
  }

  const hasPhotoBackdrop =
    heroConfig.background === 'image' || heroConfig.background === 'image-blur';
  if (hasPhotoBackdrop) {
    return resolveHeroImagePreload(
      heroImage ?? defaultHeroImage,
      getImageFn,
      HERO_MEDIA_PRESETS.pageHeroBand,
      resolveAssetFn
    );
  }

  return undefined;
}

/**
 * Resolves a preload hint when the first declarative section block is a hero
 * with an above-the-fold eager image (split media, orbital showcase, bottom
 * showcase, or hero parallax background).
 */
export async function resolveFirstSectionHeroPreload(options: {
  sections: ReadonlyArray<{ block: string; props?: Record<string, unknown> }>;
  defaultHeroImage: ContentImage;
  getImageFn: typeof getImage;
  resolveAssetFn?: (value: ContentImage) => Promise<ContentImage | undefined>;
}): Promise<HeroImagePreload | undefined> {
  const first = options.sections[0];
  if (!first) return undefined;
  const props = first.props ?? {};
  if (props.compact === true) return undefined;

  const toContentImage = (value: unknown): ContentImage | undefined => {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (isImageMetadata(value)) return value;
    return undefined;
  };

  let targetImage: ContentImage | undefined;
  let targetPreset: HeroMediaPreset | undefined;

  if (first.block === 'LandingHeroSplit') {
    if (props.image !== null) {
      targetImage = toContentImage(props.image) ?? options.defaultHeroImage;
      targetPreset = HERO_MEDIA_PRESETS.landingHeroSplit;
    }
  } else if (first.block === 'HeroFloatingOrbSplit') {
    if (props.image !== null) {
      targetImage = toContentImage(props.image) ?? options.defaultHeroImage;
      targetPreset =
        props.mediaStyle === 'cutout'
          ? HERO_MEDIA_PRESETS.heroOrbCutout
          : HERO_MEDIA_PRESETS.heroOrbCard;
    }
  } else if (first.block === 'HeroDashboardShowcase') {
    const img = toContentImage(props.image);
    if (img) {
      targetImage = img;
      targetPreset = HERO_MEDIA_PRESETS.heroShowcase;
    }
  } else if (first.block === 'HeroCenteredEditorial') {
    const img = toContentImage(props.bottomImage);
    if (img) {
      targetImage = img;
      targetPreset = HERO_MEDIA_PRESETS.heroShowcase;
    }
  }

  if (!targetImage || !targetPreset) {
    const parallax = toContentImage(props.parallaxImage);
    if (parallax) {
      targetImage = parallax;
      targetPreset = HERO_MEDIA_PRESETS.heroParallax;
    }
  }

  if (!targetImage || !targetPreset) return undefined;
  return resolveHeroImagePreload(
    targetImage,
    options.getImageFn,
    targetPreset,
    options.resolveAssetFn
  );
}

/**
 * Shared cover-image resolver for serialized JSON catalogs (`/api/blog-posts*.json`
 * and `/api/collections/.../*.json`). Optimizes Astro `ImageMetadata` covers to
 * responsive WebP variants (`src` + `srcSet` + `sizes`) and preserves `/uploads/...`
 * or external string URLs cleanly.
 */
export async function resolveCatalogCover(
  rawImage: unknown,
  getImageFn: typeof getImage,
  maxWidth = 800,
  widths: readonly number[] = DEFAULT_CATALOG_COVER_WIDTHS
): Promise<CatalogCoverResolution> {
  if (!rawImage) {
    return { src: null, srcSet: null, sizes: null, width: null, height: null };
  }

  if (typeof rawImage === 'string') {
    const trimmed = rawImage.trim();
    return {
      src: trimmed || null,
      srcSet: null,
      sizes: null,
      width: null,
      height: null,
    };
  }

  if (!isImageMetadata(rawImage)) {
    return { src: null, srcSet: null, sizes: null, width: null, height: null };
  }

  if (rawImage.format === 'svg') {
    return {
      src: rawImage.src,
      srcSet: null,
      sizes: null,
      width: rawImage.width || null,
      height: rawImage.height || null,
    };
  }

  const cappedMaxWidth = Math.min(maxWidth, rawImage.width);
  const candidateTargets = widths.filter((w) => w > 0 && w <= cappedMaxWidth);
  const responsiveWidths = computeWidths(
    { ...rawImage, width: cappedMaxWidth },
    candidateTargets
  );

  const optimizedVariants = await Promise.all(
    responsiveWidths.map(async (width) => {
      const optimized = await getImageFn({
        src: rawImage,
        width,
        format: 'webp',
        quality: 75,
      });
      return {
        width,
        src: optimized.src,
        attrWidth: Number(optimized.attributes.width) || width,
        attrHeight:
          Number(optimized.attributes.height) ||
          Math.round((width * rawImage.height) / rawImage.width),
      };
    })
  );

  const largest = optimizedVariants[optimizedVariants.length - 1];
  const srcSet = optimizedVariants.map((variant) => `${variant.src} ${variant.width}w`).join(', ');

  return {
    src: largest.src,
    srcSet,
    sizes: DEFAULT_CATALOG_COVER_SIZES,
    width: largest.attrWidth,
    height: largest.attrHeight,
  };
}
