import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import { LOCALES, type Locale } from '@/i18n/locales';
import { formatDate, formatNumber } from '@/i18n/format';
import { getReadingTime, type SerializedBlogPost } from '@/libs/content/blog';
import { getSortedLocaleEntries } from '@/libs/content/entries';
import { resolveAssetImage } from '@/libs/content/assets';
import {
  resolveCatalogCover,
  type CatalogCoverResolution,
  type ContentImage,
} from '@/libs/content/media';
import { getBlogPostHref, isBlogEnabled } from '@/libs/content/service';
import { getCategoryLabel, getTagLabel } from '@/libs/content/taxonomy';
import * as m from '@/paraglide/messages';

export interface BlogEntryDisplayMeta {
  categoryLabel: string | null;
  tagLabels: string[];
  hiddenTagCount: number;
  publishedIso: string | undefined;
  formattedDate: string | undefined;
  readingTimeLabel: string;
}

/**
 * Shared SSOT cover-image resolver for JSON catalog builders: resolves
 * `src/assets/...` or relative asset references before delegating responsive
 * WebP variant generation to `resolveCatalogCover()`.
 */
export async function resolveAssetCatalogCover(
  rawImage: unknown
): Promise<CatalogCoverResolution> {
  const resolved =
    typeof rawImage === 'string' || (rawImage && typeof rawImage === 'object')
      ? await resolveAssetImage(rawImage as ContentImage)
      : undefined;
  return resolveCatalogCover(resolved, getImage);
}

/**
 * Computes localized category/tag labels, publication date metadata, and
 * reading time strings in one SSOT helper shared by `/api/blog-posts*.json`
 * and `/api/collections/blog/*.json`.
 */
export function buildBlogEntryDisplayMeta(options: {
  locale: Locale;
  categories: readonly string[];
  tags: readonly string[];
  publishedAt: unknown;
  body?: string;
}): BlogEntryDisplayMeta {
  const { locale, categories, tags, publishedAt, body } = options;
  const visibleTags = tags.slice(0, 2);
  const readingTime = getReadingTime(body);
  const parsedDate =
    publishedAt instanceof Date
      ? publishedAt
      : publishedAt
        ? new Date(String(publishedAt))
        : null;
  const validDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;

  return {
    categoryLabel: categories[0] ? getCategoryLabel(categories[0], locale) : null,
    tagLabels: visibleTags.map((tag) => getTagLabel(tag, locale)),
    hiddenTagCount: Math.max(0, tags.length - visibleTags.length),
    publishedIso: validDate ? validDate.toISOString() : undefined,
    formattedDate: validDate ? formatDate(validDate, locale, 'short') : undefined,
    readingTimeLabel: m.blog_read_time(
      { count: formatNumber(readingTime, locale) },
      { locale }
    ),
  };
}

/**
 * Builds the serialized blog post catalog for either a single locale or all
 * registered locales. Shared by `/api/blog-posts/<locale>.json` (lightweight
 * per-locale client filter payload) and `/api/blog-posts.json` (combined index).
 */
export async function buildSerializedBlogCatalog(
  targetLocale?: Locale
): Promise<SerializedBlogPost[]> {
  if (!isBlogEnabled()) return [];
  const allEntries = await getCollection('blog');
  const localesToInclude = targetLocale ? [targetLocale] : LOCALES;
  const payload: SerializedBlogPost[] = [];

  for (const locale of localesToInclude) {
    const posts = getSortedLocaleEntries(allEntries, locale);
    for (const post of posts) {
      const { title, description, image, categories, tags, publishedAt } = post.data;
      const {
        src: coverSrc,
        srcSet: coverSrcSet,
        sizes: coverSizes,
        width: coverWidth,
        height: coverHeight,
      } = await resolveAssetCatalogCover(image);
      const meta = buildBlogEntryDisplayMeta({
        locale,
        categories,
        tags,
        publishedAt,
        body: post.body,
      });

      payload.push({
        locale,
        href: getBlogPostHref(post.data.slug, locale),
        title,
        description: description ?? '',
        coverSrc,
        coverSrcSet,
        coverSizes,
        coverWidth,
        coverHeight,
        categoryLabel: meta.categoryLabel,
        tagLabels: meta.tagLabels,
        hiddenTagCount: meta.hiddenTagCount,
        publishedIso: meta.publishedIso ?? publishedAt.toISOString(),
        formattedDate: meta.formattedDate ?? formatDate(publishedAt, locale, 'short'),
        readingTimeLabel: meta.readingTimeLabel,
        categories: [...categories],
        tags: [...tags],
      });
    }
  }

  return payload;
}
