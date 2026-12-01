import type { ContentImage } from '@/libs/content/media';
import { getCollection, type CollectionEntry } from 'astro:content';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/locales';
import { getPathname, localizeHref, stripLocale, withTrailingSlash } from '@/i18n/paths';
import { POSTS_PER_PAGE } from '@/libs/config/app';
import {
  groupPublishedEntries,
  isPublished,
  parseContentEntryId,
  type ContentEntryLike,
} from '@/libs/content/entries';
import { getPageCount } from '@/libs/content/pagination';
import {
  getContentType,
  getContentTypeEntryHref,
  getContentTypeIndexHref,
  getEntryContentTypes,
  getIndexedContentTypes,
  type ContentTypeKey,
} from '@/libs/content/types';

interface GenericCollectionEntryData {
  title: string;
  slug: string;
  description?: string;
  image?: ContentImage;
  draft?: boolean;
  publishedAt?: Date;
  updatedAt?: Date;
  client?: string;
  year?: number;
  link?: string;
  stack?: string[];
  categories?: string[];
  tags?: string[];
  noindex?: boolean;
  [key: string]: unknown;
}

export type GenericCollectionEntry =
  | CollectionEntry<'projects'>
  | {
      id: string;
      collection?: string;
      data: GenericCollectionEntryData;
      body?: string;
    };

interface RouteBase {
  locale: Locale;
  alternates: Partial<Record<Locale, string>>;
  switcherAlternates?: Partial<Record<Locale, string>>;
  url: string;
}

export type SiteRouteProps =
  | (RouteBase & { routeType: 'page'; entry: CollectionEntry<'pages'> })
  | (RouteBase & { routeType: 'blog-entry'; entry: CollectionEntry<'blog'> })
  | (RouteBase & {
      routeType: 'blog-index';
      entry?: undefined;
      /** 1-based number of the page this route serves. */
      page: number;
      /** How many pages the locale's blog index has. */
      totalPages: number;
      /** How many posts a page holds. */
      perPage: number;
    })
  // Every enabled content type other than `pages` and `blog` shares one generic
  // route pair (including custom client collections registered in `client/content.ts`).
  | (RouteBase & {
      routeType: 'collection-index';
      contentType: ContentTypeKey;
      entry?: undefined;
      page: number;
      totalPages: number;
      perPage: number;
    })
  | (RouteBase & {
      routeType: 'collection-entry';
      contentType: ContentTypeKey;
      entry: GenericCollectionEntry;
    });

export interface SiteRoute {
  params: {
    path: string | undefined;
  };
  props: SiteRouteProps;
}

export interface BreadcrumbItem {
  label: string;
  href: string;
}

type EntryLike<T extends 'pages' | 'blog' | 'projects'> = {
  id: string;
  data: CollectionEntry<T>['data'];
};

type ExtraEntryLike = {
  id: string;
  data: GenericCollectionEntryData;
};

/**
 * Route segment of the blog, read from the content-type registry so a project
 * that renames `content.types.blog.base` gets working links everywhere.
 */
const BLOG_BASE = getContentType('blog').base;

function pathToParam(urlPath: string): string | undefined {
  const clean = urlPath.replace(/^\/+|\/+$/g, '');
  return clean === '' ? undefined : clean;
}

function pageSlug(group: string, entry: EntryLike<'pages'>): string {
  if (group === 'home') return '';
  const slug = entry.data.slug;
  if (!slug) {
    throw new Error(
      `[ContentService] Page "${entry.id}" is not the home page but has an empty slug.`
    );
  }
  return slug;
}

export function getBlogIndexHref(locale: Locale): string {
  return getContentTypeIndexHref('blog', locale);
}

/** Whether the blog type is switched on in `app.config.json`. */
export function isBlogEnabled(): boolean {
  return getContentType('blog').enabled;
}

/** Enabled types (besides pages) that publish an Atom feed (`feed: true`). */
export function getFeedContentTypes() {
  return getEntryContentTypes().filter((type) => type.feed);
}

/** Whether a content type has both itself and its Atom feed enabled. */
export function isCollectionFeedEnabled(contentType: ContentTypeKey): boolean {
  const type = getContentType(contentType);
  return type.enabled && type.feed;
}

/** Whether the blog Atom feed is switched on in `app.config.json`. */
export function isBlogFeedEnabled(): boolean {
  return isCollectionFeedEnabled('blog');
}

/**
 * Generic paginated index URL builder for any content collection (`blog`, `docs`, etc.).
 *
 * Page 1 maps to `/<baseSegment>/` (localized) and deeper pages map to
 * `/<baseSegment>/page/<n>/` (localized).
 */
export function getCollectionPageHref(
  baseSegment: string,
  page: number,
  locale: Locale
): string {
  const normalizedBase = baseSegment.replace(/^\/+|\/+$/g, '');
  if (page <= 1) return localizeHref(`/${normalizedBase}`, locale);
  return localizeHref(`/${normalizedBase}/page/${Math.trunc(page)}`, locale);
}

/**
 * Href of one page of the blog index.
 *
 * The first page is the index itself (`/blog/`), every later page lives under
 * `/blog/page/<n>/`. The path is localized like every other URL, so the
 * German third page is `/de/blog/page/3/`.
 */
export function getBlogPageHref(page: number, locale: Locale): string {
  return getCollectionPageHref(BLOG_BASE, page, locale);
}

export function getBlogPostHref(slug: string, locale: Locale): string {
  return getContentTypeEntryHref('blog', slug, locale);
}

/**
 * Public URL of one locale's blog Atom feed. The default locale lives at `/rss.xml`;
 * non-default locales live under `/rss/<locale>.xml` so readers only receive
 * articles in the language they subscribed to.
 */
export function getRssFeedHref(locale: Locale): string {
  return locale === DEFAULT_LOCALE ? '/rss.xml' : `/rss/${locale}.xml`;
}

/**
 * Public URL of a collection's Atom feed in `locale`.
 * `blog` retains `/rss.xml` and `/rss/<locale>.xml`; custom collections use
 * `/rss/<base>.xml` (default locale) and `/rss/<base>/<locale>.xml`.
 */
export function getCollectionFeedHref(contentType: ContentTypeKey, locale: Locale): string {
  if (contentType === 'blog') {
    return getRssFeedHref(locale);
  }
  const { base } = getContentType(contentType);
  return locale === DEFAULT_LOCALE ? `/rss/${base}.xml` : `/rss/${base}/${locale}.xml`;
}

function resolvePageUrl(
  pages: EntryLike<'pages'>[],
  group: string,
  locale: Locale
): string | null {
  const page = pages.find(
    (entry) => entry.id === `${group}/${locale}` && isPublished(entry)
  );
  if (!page) return null;

  const slug = pageSlug(group, page);
  return localizeHref(slug ? `/${slug}` : '/', locale);
}

export function buildSiteRoutes(
  pages: EntryLike<'pages'>[],
  posts: EntryLike<'blog'>[],
  extraCollections: Partial<Record<ContentTypeKey, ExtraEntryLike[]>> = {}
): SiteRoute[] {
  const routes: SiteRoute[] = [];
  const registeredPaths = new Set<string>();

  const registerRoute = (url: string, props: SiteRouteProps) => {
    if (registeredPaths.has(url)) {
      throw new Error(`[ContentService] Duplicate route collision detected at URL: "${url}"`);
    }
    registeredPaths.add(url);

    routes.push({
      params: { path: pathToParam(url) },
      props,
    });
  };

  const pagesByGroup = groupPublishedEntries(pages, 'pages');

  //
  // A locale is *live* once at least one entry of it is published — a page, a
  // post or an entry of any other collection. Until then the locale exists in
  // configuration only, and building its section indexes would ship empty
  // listings whose UI copy is still a `[TODO: …]` placeholder and whose links
  // point at a home page that was never built. One command (`i18n:add-lang`)
  // must never be able to create that state.
  //
  const liveLocales = new Set<Locale>();
  const markLive = (entries: readonly ContentEntryLike[]) => {
    for (const entry of entries) {
      if (isPublished(entry)) liveLocales.add(parseContentEntryId(entry.id).locale);
    }
  };
  markLive(pages);
  markLive(posts);
  for (const entries of Object.values(extraCollections)) markLive(entries ?? []);

  const homePages = pagesByGroup.get('home');
  if (!homePages?.has(DEFAULT_LOCALE)) {
    throw new Error(
      `[ContentService] Missing "${DEFAULT_LOCALE}" home page. Create src/content/pages/home/${DEFAULT_LOCALE}.mdx.`
    );
  }

  for (const [group, localeMap] of pagesByGroup.entries()) {
    const allPublishedAlternates: Partial<Record<Locale, string>> = {};
    const seoAlternates: Partial<Record<Locale, string>> = {};
    let hasNoindexEntry = false;

    for (const locale of LOCALES) {
      const entry = localeMap.get(locale);
      if (!entry) continue;
      const slug = pageSlug(group, entry);
      const href = localizeHref(slug ? `/${slug}` : '/', locale);
      allPublishedAlternates[locale] = href;
      if (entry.data.noindex) {
        hasNoindexEntry = true;
      } else {
        seoAlternates[locale] = href;
      }
    }

    for (const locale of LOCALES) {
      const entry = localeMap.get(locale);
      if (!entry) continue;
      const url = allPublishedAlternates[locale];
      if (!url) continue;

      registerRoute(url, {
        routeType: 'page',
        locale,
        entry: entry as unknown as CollectionEntry<'pages'>,
        alternates: entry.data.noindex ? {} : seoAlternates,
        ...(hasNoindexEntry ? { switcherAlternates: allPublishedAlternates } : {}),
        url,
      });
    }
  }

  // The blog index is paginated, so the post map has to exist before the
  // index routes are registered: the number of pages of a locale follows from
  // the number of published posts that locale has.
  // A disabled blog owns no routes at all — not even an empty index, so the
  // navigation, the sitemap and the build agree that the section is gone.
  const blogType = getContentType('blog');
  const blogEnabled = blogType.enabled;
  const blogIndexEnabled = blogEnabled && blogType.index;
  const postsByGroup = blogEnabled
    ? groupPublishedEntries(posts, 'blog')
    : new Map<string, Map<Locale, EntryLike<'blog'>>>();

  const postsPerLocale = new Map<Locale, number>(LOCALES.map((locale) => [locale, 0]));
  for (const [, localeMap] of postsByGroup) {
    for (const [locale] of localeMap) {
      postsPerLocale.set(locale, (postsPerLocale.get(locale) ?? 0) + 1);
    }
  }

  const pagesPerLocale = new Map<Locale, number>();
  for (const locale of LOCALES) {
    pagesPerLocale.set(
      locale,
      blogIndexEnabled
        ? blogType.paginated
          ? getPageCount(postsPerLocale.get(locale) ?? 0, POSTS_PER_PAGE)
          : 1
        : 0
    );
  }

  // One route per page of the index, per locale.
  // - `alternates` (SEO hreflang & sitemap) includes ONLY locales that genuinely
  //   have `page`, preserving strict bidirectional hreflang reciprocity.
  // - `switcherAlternates` (UI language switcher) clamps to `Math.min(page, otherPages)`
  //   so switching languages on deep pages never leads to a 404.
  for (const locale of LOCALES) {
    if (!liveLocales.has(locale)) continue;

    const totalPages = pagesPerLocale.get(locale)!;
    const perPage = blogType.paginated
      ? POSTS_PER_PAGE
      : Math.max(1, postsPerLocale.get(locale) ?? 0);

    for (let page = 1; page <= totalPages; page += 1) {
      const url = getBlogPageHref(page, locale);
      const alternates: Partial<Record<Locale, string>> = {};
      const switcherAlternates: Partial<Record<Locale, string>> = {};

      for (const other of LOCALES) {
        if (!liveLocales.has(other)) continue;
        const otherPages = pagesPerLocale.get(other)!;
        if (otherPages >= page) {
          alternates[other] = getBlogPageHref(page, other);
        }
        if (otherPages > 0) {
          switcherAlternates[other] = getBlogPageHref(Math.min(page, otherPages), other);
        }
      }

      registerRoute(url, {
        routeType: 'blog-index',
        locale,
        alternates,
        switcherAlternates,
        url,
        page,
        totalPages,
        perPage,
      });
    }
  }

  for (const [, localeMap] of postsByGroup.entries()) {
    const allPublishedAlternates: Partial<Record<Locale, string>> = {};
    const seoAlternates: Partial<Record<Locale, string>> = {};
    let hasNoindexEntry = false;

    for (const locale of LOCALES) {
      const entry = localeMap.get(locale);
      if (!entry) continue;
      if (!entry.data.slug) {
        throw new Error(`[ContentService] Blog entry "${entry.id}" has an empty slug.`);
      }
      if (entry.data.slug === 'page') {
        throw new Error(
          `[ContentService] Blog entry "${entry.id}" uses reserved pagination slug "page".`
        );
      }
      const href = getBlogPostHref(entry.data.slug, locale);
      allPublishedAlternates[locale] = href;
      if (entry.data.noindex) {
        hasNoindexEntry = true;
      } else {
        seoAlternates[locale] = href;
      }
    }

    for (const locale of LOCALES) {
      const entry = localeMap.get(locale);
      if (!entry) continue;
      const url = allPublishedAlternates[locale];
      if (!url) continue;

      registerRoute(url, {
        routeType: 'blog-entry',
        locale,
        entry: entry as unknown as CollectionEntry<'blog'>,
        alternates: entry.data.noindex ? {} : seoAlternates,
        ...(hasNoindexEntry ? { switcherAlternates: allPublishedAlternates } : {}),
        url,
      });
    }
  }

  // --- Content types declared in app.config.json beyond pages and blog ------
  for (const type of getEntryContentTypes()) {
    if (type.key === 'blog') continue;

    const entries = extraCollections[type.key] ?? [];
    const entriesByGroup = groupPublishedEntries(entries, type.key);

    for (const [, localeMap] of entriesByGroup) {
      const allPublishedAlternates: Partial<Record<Locale, string>> = {};
      const seoAlternates: Partial<Record<Locale, string>> = {};
      let hasNoindexEntry = false;

      for (const locale of LOCALES) {
        const entry = localeMap.get(locale);
        if (!entry) continue;
        if (!entry.data.slug) {
          throw new Error(`[ContentService] ${type.key} entry "${entry.id}" has an empty slug.`);
        }
        if (type.paginated && entry.data.slug === 'page') {
          throw new Error(
            `[ContentService] ${type.key} entry "${entry.id}" uses reserved pagination slug "page".`
          );
        }
        const href = getContentTypeEntryHref(type.key, entry.data.slug, locale);
        allPublishedAlternates[locale] = href;
        if (entry.data.noindex) {
          hasNoindexEntry = true;
        } else {
          seoAlternates[locale] = href;
        }
      }

      for (const locale of LOCALES) {
        const entry = localeMap.get(locale);
        const url = allPublishedAlternates[locale];
        if (!entry || !url) continue;

        registerRoute(url, {
          routeType: 'collection-entry',
          contentType: type.key,
          locale,
          entry: entry as unknown as CollectionEntry<'projects'>,
          alternates: entry.data.noindex ? {} : seoAlternates,
          ...(hasNoindexEntry ? { switcherAlternates: allPublishedAlternates } : {}),
          url,
        });
      }
    }

    if (!type.index) continue;

    const entriesPerLocale = new Map<Locale, number>(LOCALES.map((locale) => [locale, 0]));
    for (const [, localeMap] of entriesByGroup) {
      for (const [locale] of localeMap) {
        entriesPerLocale.set(locale, (entriesPerLocale.get(locale) ?? 0) + 1);
      }
    }

    const pageSize = type.perPage ?? POSTS_PER_PAGE;
    const perPage = type.paginated
      ? pageSize
      : Math.max(1, ...entriesPerLocale.values());

    for (const locale of LOCALES) {
      if (!liveLocales.has(locale)) continue;

      const pagesForLocale = (other: Locale) =>
        type.paginated
          ? getPageCount(entriesPerLocale.get(other) ?? 0, perPage)
          : getPageCount(1, 1);
      const totalPages = pagesForLocale(locale);

      for (let page = 1; page <= totalPages; page += 1) {
        const url = getCollectionPageHref(type.base, page, locale);
        const alternates: Partial<Record<Locale, string>> = {};
        const switcherAlternates: Partial<Record<Locale, string>> = {};

        for (const other of LOCALES) {
          if (!liveLocales.has(other)) continue;
          const otherPages = pagesForLocale(other);
          if (otherPages >= page) {
            alternates[other] = getCollectionPageHref(type.base, page, other);
          }
          switcherAlternates[other] = getCollectionPageHref(
            type.base,
            Math.min(page, otherPages),
            other
          );
        }

        registerRoute(url, {
          routeType: 'collection-index',
          contentType: type.key,
          locale,
          alternates,
          switcherAlternates,
          url,
          page,
          totalPages,
          perPage,
        });
      }
    }
  }

  return routes;
}

/**
 * Loads the entries of every enabled collection other than `pages` and `blog`.
 *
 * `blog` keeps its own loader because its index, feed and search catalogs carry
 * blog-only fields.
 */
async function loadExtraEntries(): Promise<Partial<Record<ContentTypeKey, ExtraEntryLike[]>>> {
  const collections: Partial<Record<ContentTypeKey, ExtraEntryLike[]>> = {};

  for (const type of getEntryContentTypes()) {
    if (type.key === 'blog') continue;
    collections[type.key] = (await getCollection(
      type.key as 'projects'
    )) as unknown as ExtraEntryLike[];
  }

  return collections;
}

export function resolveLiveLocales(
  pages: readonly ContentEntryLike[],
  posts: readonly ContentEntryLike[],
  extraCollections: Partial<Record<ContentTypeKey, readonly ContentEntryLike[]>> = {}
): Locale[] {
  const liveSet = new Set<Locale>();
  const markLive = (entries: readonly ContentEntryLike[]) => {
    for (const entry of entries) {
      if (isPublished(entry)) liveSet.add(parseContentEntryId(entry.id).locale);
    }
  };
  markLive(pages);
  markLive(posts);
  for (const entries of Object.values(extraCollections)) markLive(entries ?? []);
  return LOCALES.filter((locale) => liveSet.has(locale));
}

export async function getLiveLocales(): Promise<Locale[]> {
  const [pages, posts, extra] = await Promise.all([
    getCollection('pages'),
    isBlogEnabled() ? getCollection('blog') : Promise.resolve([]),
    loadExtraEntries(),
  ]);

  return resolveLiveLocales(pages, posts, extra);
}

export async function getSiteRoutes(): Promise<SiteRoute[]> {
  const [pages, posts, extra] = await Promise.all([
    getCollection('pages'),
    isBlogEnabled() ? getCollection('blog') : Promise.resolve([]),
    loadExtraEntries(),
  ]);

  return buildSiteRoutes(
    pages as unknown as EntryLike<'pages'>[],
    posts as unknown as EntryLike<'blog'>[],
    extra
  );
}

export async function getPageUrl(group: string, locale: Locale): Promise<string | null> {
  const pages = await getCollection('pages');
  return resolvePageUrl(pages, group, locale);
}

/**
 * Home URL a locale's chrome can link to.
 *
 * A locale becomes live before its home page is translated: publishing
 * `about/de.mdx` already builds `/de/about/`, while `/de/` does not exist until
 * `home/de.mdx` is published. The brand link, the footer and the breadcrumbs
 * always need *a* home, so they resolve the locale's own one and otherwise fall
 * back to the default locale's home instead of guessing `/<locale>/`.
 */
export async function getHomeHref(locale: Locale): Promise<string> {
  return (await getPageUrl('home', locale)) ?? localizeHref('/', DEFAULT_LOCALE);
}

/**
 * Resolves published ancestor pages along a nested page slug such as
 * `"components/herosections"` -> `[{ label: "Components", href: "/components/" }]`.
 */
export async function getPageAncestors(
  slug: string,
  locale: Locale
): Promise<BreadcrumbItem[]> {
  const segments = slug.split('/').filter(Boolean);
  if (segments.length <= 1) return [];

  const pages = await getCollection('pages');
  const bySlug = new Map<string, EntryLike<'pages'>>();

  for (const page of pages) {
    if (!isPublished(page)) continue;
    if (parseContentEntryId(page.id).locale !== locale) continue;
    if (page.data.slug) bySlug.set(page.data.slug, page);
  }

  const ancestors: BreadcrumbItem[] = [];
  for (let i = 1; i < segments.length; i += 1) {
    const prefix = segments.slice(0, i).join('/');
    const match = bySlug.get(prefix);
    if (match) {
      ancestors.push({
        label: match.data.title,
        href: localizeHref(`/${match.data.slug}`, locale),
      });
    }
  }

  return ancestors;
}

export interface BreadcrumbLabels {
  home: string;
  /**
   * Resolved home URL of the locale (`getHomeHref`). Views pass it because only
   * the caller can await content; without it the trail assumes `/<locale>/`,
   * which a partially translated locale does not have.
   */
  homeHref?: string;
  blog: string;
  /**
   * Label and URL of the section a non-blog collection entry belongs to. Views
   * of registry-driven types pass the type's own index so the trail reads
   * `Home → Projects → Entry` without adding a case per collection.
   */
  section?: { label: string; href: string };
  /**
   * Optional ancestor page crumbs for nested multi-segment static pages
   * (for example `Home → Components → Hero Sections`).
   */
  parents?: readonly BreadcrumbItem[];
  current?: string;
}

function pathOnly(pathname: string): string {
  return withTrailingSlash(getPathname(stripLocale(pathname).pathname));
}

export function getBreadcrumbs(
  url: string,
  locale: Locale,
  labels: BreadcrumbLabels
): BreadcrumbItem[] {
  const homeHref = labels.homeHref ?? localizeHref('/', locale);
  const pathname = pathOnly(url);
  const firstSegment = pathname.split('/').filter(Boolean)[0];

  const crumbs: BreadcrumbItem[] = [{ label: labels.home, href: homeHref }];

  if (pathname === '/') return crumbs;

  // Any enabled indexed type owns the first segment as its section, so a new
  // collection gets a correct trail without a case here.
  const section = getIndexedContentTypes().find(
    (type) => type.base !== '' && type.base === firstSegment
  );

  if (section) {
    const sectionHref = getContentTypeIndexHref(section.key, locale);
    const sectionLabel =
      section.key === 'blog'
        ? labels.blog
        : (labels.section?.label ?? section.base);

    crumbs.push({ label: sectionLabel, href: sectionHref });

    if (pathname !== `/${section.base}/` && labels.current) {
      crumbs.push({ label: labels.current, href: url });
    }
  } else {
    if (labels.parents?.length) {
      crumbs.push(...labels.parents);
    }
    if (labels.current) {
      crumbs.push({ label: labels.current, href: url });
    }
  }

  return crumbs;
}

/**
 * Builds a Schema.org `BreadcrumbList` object from localized breadcrumb items.
 */
export function buildBreadcrumbSchema(
  breadcrumbs: readonly BreadcrumbItem[],
  toAbsoluteUrl: (pathname: string) => string
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.label,
      item: toAbsoluteUrl(crumb.href),
    })),
  };
}
