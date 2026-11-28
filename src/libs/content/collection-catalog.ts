import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import { formatDate, formatNumber } from '@/i18n/format';
import type { Locale } from '@/i18n/locales';
import { getReadingTime } from '@/libs/content/blog';
import type { SerializedGenericCollectionEntry } from '@/libs/content/collection-filters';
import {
  formatEntryFieldForDisplay,
  serializeCollectionEntries,
  sortCollectionEntries,
} from '@/libs/content/catalog-utils';
import { resolveAssetImage } from '@/libs/content/assets';
import { resolveCatalogCover } from '@/libs/content/media';
import { parseContentEntryId } from '@/libs/content/entries';
import { getCategoryLabel, getTagLabel } from '@/libs/content/taxonomy';
import { getContentType, getContentTypeEntryHref, type ContentTypeKey } from '@/libs/content/types';
import * as m from '@/paraglide/messages';

export { formatEntryFieldForDisplay, sortCollectionEntries };

/**
 * Builds the serialized entry catalog for any collection declared in
 * `content.types`. Shared by `/api/collections/<type>/<locale>.json` so
 * paginated collection listings filter cleanly across all pages.
 */
export async function buildSerializedCollectionCatalog(
  contentType: ContentTypeKey,
  targetLocale?: Locale
): Promise<SerializedGenericCollectionEntry[]> {
  const typeConfig = getContentType(contentType);
  if (!typeConfig.enabled || contentType === 'pages') return [];

  const allEntries = (await getCollection(contentType as 'projects')) as Array<{
    id: string;
    body?: string;
    data: Record<string, unknown>;
  }>;

  const serialized = await serializeCollectionEntries(
    contentType,
    allEntries,
    typeConfig,
    targetLocale,
    async (rawImage) => {
      const resolved =
        typeof rawImage === 'string' || (rawImage && typeof rawImage === 'object')
          ? await resolveAssetImage(rawImage as never)
          : rawImage;
      return resolveCatalogCover(resolved, getImage);
    }
  );

  if (contentType !== 'blog') {
    return serialized;
  }

  const byHref = new Map<string, (typeof allEntries)[number]>();
  for (const entry of allEntries) {
    if (entry.data.draft === true) continue;
    const slug = String(entry.data.slug ?? '');
    const { locale: entryLocale } = parseContentEntryId(entry.id);
    byHref.set(getContentTypeEntryHref('blog', slug, entryLocale), entry);
  }

  return serialized.map((item) => {
    const rawEntry = byHref.get(item.href);
    const entryLocale = item.locale as Locale;
    const categories = Array.isArray(rawEntry?.data.categories)
      ? rawEntry.data.categories.map(String)
      : item.categories;
    const tags = Array.isArray(rawEntry?.data.tags) ? rawEntry.data.tags.map(String) : [];
    const visibleTags = tags.slice(0, 2);
    const publishedAtRaw = rawEntry?.data.publishedAt;
    const publishedAt =
      publishedAtRaw instanceof Date
        ? publishedAtRaw
        : publishedAtRaw
          ? new Date(String(publishedAtRaw))
          : null;
    const readingTime = getReadingTime(rawEntry?.body);

    return {
      ...item,
      categoryLabel: categories[0] ? getCategoryLabel(categories[0], entryLocale) : null,
      tagLabels: visibleTags.map((tag) => getTagLabel(tag, entryLocale)),
      hiddenTagCount: Math.max(0, tags.length - visibleTags.length),
      publishedIso: publishedAt && !Number.isNaN(publishedAt.getTime()) ? publishedAt.toISOString() : undefined,
      formattedDate:
        publishedAt && !Number.isNaN(publishedAt.getTime())
          ? formatDate(publishedAt, entryLocale, 'short')
          : undefined,
      readingTimeLabel: m.blog_read_time(
        { count: formatNumber(readingTime, entryLocale) },
        { locale: entryLocale }
      ),
    };
  });
}
