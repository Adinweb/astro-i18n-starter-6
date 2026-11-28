import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import { LOCALES, type Locale } from '@/i18n/locales';
import { formatDate, formatNumber } from '@/i18n/format';
import { getReadingTime, type SerializedBlogPost } from '@/libs/content/blog';
import { getSortedLocaleEntries } from '@/libs/content/entries';
import { resolveAssetImage } from '@/libs/content/assets';
import { resolveCatalogCover } from '@/libs/content/media';
import { getBlogPostHref, isBlogEnabled } from '@/libs/content/service';
import { getCategoryLabel, getTagLabel } from '@/libs/content/taxonomy';
import * as m from '@/paraglide/messages';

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
      const resolvedImage = await resolveAssetImage(image);
      const {
        src: coverSrc,
        srcSet: coverSrcSet,
        sizes: coverSizes,
        width: coverWidth,
        height: coverHeight,
      } = await resolveCatalogCover(resolvedImage, getImage);

      const visibleTags = tags.slice(0, 2);
      const readingTime = getReadingTime(post.body);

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
        categoryLabel: categories[0] ? getCategoryLabel(categories[0], locale) : null,
        tagLabels: visibleTags.map((tag) => getTagLabel(tag, locale)),
        hiddenTagCount: Math.max(0, tags.length - visibleTags.length),
        publishedIso: publishedAt.toISOString(),
        formattedDate: formatDate(publishedAt, locale, 'short'),
        readingTimeLabel: m.blog_read_time(
          { count: formatNumber(readingTime, locale) },
          { locale }
        ),
        categories: [...categories],
        tags: [...tags],
      });
    }
  }

  return payload;
}
