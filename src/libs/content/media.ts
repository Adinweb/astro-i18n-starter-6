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
