import { getCollection } from 'astro:content';
import { getLocaleMeta, type Locale } from '@/i18n/locales';
import { absoluteUrl, siteConfig } from '@/libs/config/app';
import { sortCollectionEntries } from '@/libs/content/catalog-utils';
import { parseContentEntryId } from '@/libs/content/entries';
import {
  getCollectionFeedHref,
  getHomeHref,
  isCollectionFeedEnabled,
} from '@/libs/content/service';
import { resolveLocalizedSiteName } from '@/libs/content/seo';
import { getCategoryLabel, getCollectionCategoryLabel, getTagLabel } from '@/libs/content/taxonomy';
import {
  getContentType,
  getContentTypeDescription,
  getContentTypeEntryHref,
  getContentTypeIndexHref,
  getContentTypeLabel,
  getContentTypeOptionLabel,
  type ContentTypeKey,
} from '@/libs/content/types';
import * as m from '@/paraglide/messages';

import { escapeXml } from '../../../scripts/lib/xml.mjs';

function toValidDate(raw: unknown): Date | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

/**
 * Builds a single-language Atom 1.0 feed for any feed-enabled collection
 * declared in `content.types`, with localized metadata and `xml:lang`.
 */
export async function buildCollectionAtomFeed(
  contentType: ContentTypeKey,
  locale: Locale
): Promise<Response> {
  if (!isCollectionFeedEnabled(contentType)) {
    return new Response(null, { status: 404 });
  }

  const typeConfig = getContentType(contentType);
  const meta = getLocaleMeta(locale);
  const localizedSiteName = resolveLocalizedSiteName(siteConfig, locale, m.site_name({}, { locale }));
  const isBlog = contentType === 'blog';

  const rawEntries = (await getCollection(contentType as 'projects')) as Array<{
    id: string;
    data: Record<string, unknown>;
  }>;

  const filtered = rawEntries.filter((entry) => {
    if (entry.data.draft === true || entry.data.noindex === true) return false;
    return parseContentEntryId(entry.id).locale === locale;
  });

  sortCollectionEntries(filtered, typeConfig, locale);

  const fallbackIso = new Date(0).toISOString();
  const entriesWithTimestamps = filtered.map((entry) => {
    const publishedDate =
      toValidDate(entry.data.publishedAt) ??
      (typeof entry.data.year === 'number' && Number.isFinite(entry.data.year)
        ? new Date(Date.UTC(entry.data.year, 0, 1))
        : null);
    const updatedDate = toValidDate(entry.data.updatedAt) ?? publishedDate;
    return {
      entry,
      publishedIso: publishedDate ? publishedDate.toISOString() : null,
      updatedIso: updatedDate ? updatedDate.toISOString() : fallbackIso,
      updatedMs: updatedDate ? updatedDate.getTime() : 0,
    };
  });

  const latestTimestamp = entriesWithTimestamps.reduce(
    (latest, item) => Math.max(latest, item.updatedMs),
    0
  );
  const latest =
    latestTimestamp > 0 ? new Date(latestTimestamp).toISOString() : new Date().toISOString();

  const entries = entriesWithTimestamps
    .map(({ entry, publishedIso, updatedIso }) => {
      const slug = String(entry.data.slug ?? '');
      const url = absoluteUrl(getContentTypeEntryHref(contentType, slug, locale));
      const title = String(entry.data.title ?? slug);
      const description = typeof entry.data.description === 'string' ? entry.data.description : '';
      const authorName =
        typeof entry.data.author === 'string' && entry.data.author.trim()
          ? entry.data.author
          : localizedSiteName;

      const rawCategories = Array.isArray(entry.data.categories)
        ? entry.data.categories.map(String)
        : [];
      const rawTags = Array.isArray(entry.data.tags) ? entry.data.tags.map(String) : [];

      const terms: string[] = [];
      if (isBlog) {
        terms.push(
          ...rawCategories.map((key) => getCategoryLabel(key, locale)),
          ...rawTags.map((key) => getTagLabel(key, locale))
        );
      } else {
        terms.push(...rawCategories.map((key) => getCollectionCategoryLabel(contentType, key, locale)));
        const badgeFieldName = typeConfig.card.badgeField;
        if (badgeFieldName && badgeFieldName !== 'categories') {
          const badgeVal = entry.data[badgeFieldName];
          const badgeDef = typeConfig.fields.find((f) => f.name === badgeFieldName);
          const items = Array.isArray(badgeVal)
            ? badgeVal.map(String)
            : badgeVal !== undefined && badgeVal !== null && String(badgeVal).trim() !== ''
              ? [String(badgeVal)]
              : [];
          for (const item of items) {
            terms.push(
              badgeDef
                ? getContentTypeOptionLabel(contentType, badgeDef, item, locale)
                : item
            );
          }
        }
      }

      const categoryNodes = [...new Set(terms)]
        .filter(Boolean)
        .map((term) => `    <category term="${escapeXml(term)}" />`)
        .join('\n');

      return `  <entry xml:lang="${escapeXml(meta.htmlLang)}">
    <title>${escapeXml(title)}</title>
    <link rel="alternate" type="text/html" hreflang="${escapeXml(meta.htmlLang)}" href="${escapeXml(url)}" />
    <id>${escapeXml(url)}</id>${publishedIso ? `\n    <published>${publishedIso}</published>` : ''}
    <updated>${updatedIso === fallbackIso ? latest : updatedIso}</updated>
    <author>
      <name>${escapeXml(authorName)}</name>
    </author>
    <summary>${escapeXml(description)}</summary>${categoryNodes ? `\n${categoryNodes}` : ''}
  </entry>`;
    })
    .join('\n');

  const alternateUrl = isBlog
    ? absoluteUrl(await getHomeHref(locale))
    : typeConfig.index
      ? absoluteUrl(getContentTypeIndexHref(contentType, locale))
      : absoluteUrl(await getHomeHref(locale));
  const selfFeedUrl = absoluteUrl(getCollectionFeedHref(contentType, locale));
  const feedTitle = isBlog
    ? `${localizedSiteName} — ${meta.name}`
    : `${localizedSiteName} — ${getContentTypeLabel(contentType, locale)} (${meta.name})`;
  const subtitle = isBlog
    ? m.site_description({}, { locale })
    : getContentTypeDescription(contentType, locale);

  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${escapeXml(meta.htmlLang)}">
  <title>${escapeXml(feedTitle)}</title>
  <subtitle>${escapeXml(subtitle)}</subtitle>
  <link rel="alternate" type="text/html" hreflang="${escapeXml(meta.htmlLang)}" href="${escapeXml(alternateUrl)}" />
  <link rel="self" type="application/atom+xml" href="${escapeXml(selfFeedUrl)}" />
  <id>${escapeXml(selfFeedUrl)}</id>
  <updated>${latest}</updated>
  <author>
    <name>${escapeXml(localizedSiteName)}</name>
  </author>
${entries}
</feed>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/atom+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}

/**
 * Builds a single-language Atom 1.0 feed containing only the published blog
 * articles of `locale`, with localized metadata and `xml:lang`.
 */
export async function buildLocaleAtomFeed(locale: Locale): Promise<Response> {
  return buildCollectionAtomFeed('blog', locale);
}
