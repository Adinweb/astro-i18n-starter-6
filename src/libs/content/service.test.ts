import { describe, it, expect } from 'vitest';
import {
  buildBreadcrumbSchema,
  buildSiteRoutes,
  getBreadcrumbs,
  getBlogIndexHref,
  getBlogPageHref,
  getBlogPostHref,
  getCollectionFeedHref,
  getCollectionPageHref,
  getFeedContentTypes,
  getRssFeedHref,
  isBlogFeedEnabled,
  isCollectionFeedEnabled,
  resolveLiveLocales,
  type SiteRoute,
  type SiteRouteProps,
} from './service';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/locales';
import { localizeHref } from '@/i18n/paths';
import { POSTS_PER_PAGE } from '@/libs/config/app';
import * as m from '@/paraglide/messages';

const nonDefaultLocales = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);
const secondaryLocale: Locale | undefined = nonDefaultLocales[0];

function pageEntry(
  id: string,
  data: Partial<{ title: string; slug: string; draft: boolean; noindex: boolean }> = {}
) {
  return {
    id,
    data: {
      title: data.title ?? id,
      slug: data.slug ?? id.split('/')[0],
      draft: data.draft ?? false,
      noindex: data.noindex ?? false,
    },
  } as any;
}

function postEntry(
  id: string,
  data: Partial<{ title: string; slug: string; draft: boolean; publishedAt: Date }> = {}
) {
  return {
    id,
    data: {
      title: data.title ?? id,
      slug: data.slug ?? id.split('/')[0],
      publishedAt: data.publishedAt ?? new Date('2026-01-01T00:00:00Z'),
      draft: data.draft ?? false,
    },
  } as any;
}

describe('src/libs/content/service.ts', () => {
  type BlogIndexRoute = SiteRoute & {
    props: Extract<SiteRouteProps, { routeType: 'blog-index' }>;
  };

  const isBlogIndexRoute = (route: SiteRoute): route is BlogIndexRoute =>
    route.props.routeType === 'blog-index';

  describe('getBreadcrumbs', () => {
    it('returns a single home crumb for the home page', () => {
      expect(
        getBreadcrumbs(localizeHref('/', DEFAULT_LOCALE), DEFAULT_LOCALE, {
          home: m.nav_home({}, { locale: DEFAULT_LOCALE }),
          blog: m.nav_blog({}, { locale: DEFAULT_LOCALE }),
        })
      ).toEqual([
        {
          label: m.nav_home({}, { locale: DEFAULT_LOCALE }),
          href: localizeHref('/', DEFAULT_LOCALE),
        },
      ]);
    });

    it('returns home and blog crumbs for the blog index', () => {
      expect(
        getBreadcrumbs(getBlogIndexHref(DEFAULT_LOCALE), DEFAULT_LOCALE, {
          home: m.nav_home({}, { locale: DEFAULT_LOCALE }),
          blog: m.nav_blog({}, { locale: DEFAULT_LOCALE }),
        })
      ).toEqual([
        {
          label: m.nav_home({}, { locale: DEFAULT_LOCALE }),
          href: localizeHref('/', DEFAULT_LOCALE),
        },
        {
          label: m.nav_blog({}, { locale: DEFAULT_LOCALE }),
          href: getBlogIndexHref(DEFAULT_LOCALE),
        },
      ]);
    });

    it('returns a complete crumb chain for a blog article', () => {
      const url = getBlogPostHref('first-post', DEFAULT_LOCALE);
      expect(
        getBreadcrumbs(url, DEFAULT_LOCALE, {
          home: m.nav_home({}, { locale: DEFAULT_LOCALE }),
          blog: m.nav_blog({}, { locale: DEFAULT_LOCALE }),
          current: 'First Post',
        })
      ).toEqual([
        {
          label: m.nav_home({}, { locale: DEFAULT_LOCALE }),
          href: localizeHref('/', DEFAULT_LOCALE),
        },
        {
          label: m.nav_blog({}, { locale: DEFAULT_LOCALE }),
          href: getBlogIndexHref(DEFAULT_LOCALE),
        },
        { label: 'First Post', href: url },
      ]);
    });

    it.runIf(Boolean(secondaryLocale))('localizes breadcrumb hrefs for a non-default locale', () => {
      const testLocale = secondaryLocale!;
      const url = getBlogPostHref('first-post', testLocale);
      const crumbs = getBreadcrumbs(url, testLocale, {
        home: m.nav_home({}, { locale: testLocale }),
        blog: m.nav_blog({}, { locale: testLocale }),
        current: 'First Post',
      });

      expect(crumbs[0].href).toBe(localizeHref('/', testLocale));
      expect(crumbs[1].href).toBe(getBlogIndexHref(testLocale));
      expect(crumbs[2].href).toBe(url);
    });

    it.runIf(Boolean(secondaryLocale))('links the first crumb at the home the locale actually builds', () => {
      const testLocale = secondaryLocale!;
      const crumbs = getBreadcrumbs(localizeHref('/about-alt', testLocale), testLocale, {
        home: m.nav_home({}, { locale: testLocale }),
        // A partially translated locale has pages but no `/<locale>/` yet.
        homeHref: '/',
        blog: m.nav_blog({}, { locale: testLocale }),
        current: 'About',
      });

      expect(crumbs[0].href).toBe('/');
    });

    it.runIf(Boolean(secondaryLocale))('does not duplicate the home or blog index crumb in non-default locales', () => {
      const testLocale = secondaryLocale!;
      const localizedHome = localizeHref('/', testLocale);
      expect(
        getBreadcrumbs(localizedHome, testLocale, {
          home: m.nav_home({}, { locale: testLocale }),
          blog: m.nav_blog({}, { locale: testLocale }),
          current: m.nav_home({}, { locale: testLocale }),
        })
      ).toEqual([
        {
          label: m.nav_home({}, { locale: testLocale }),
          href: localizedHome,
        },
      ]);

      const localizedBlog = getBlogIndexHref(testLocale);
      expect(
        getBreadcrumbs(localizedBlog, testLocale, {
          home: m.nav_home({}, { locale: testLocale }),
          blog: m.nav_blog({}, { locale: testLocale }),
          current: m.nav_blog({}, { locale: testLocale }),
        })
      ).toEqual([
        {
          label: m.nav_home({}, { locale: testLocale }),
          href: localizedHome,
        },
        {
          label: m.nav_blog({}, { locale: testLocale }),
          href: localizedBlog,
        },
      ]);

      const localizedAbout = localizeHref(`/about-${testLocale}`, testLocale);
      expect(
        getBreadcrumbs(localizedAbout, testLocale, {
          home: m.nav_home({}, { locale: testLocale }),
          blog: m.nav_blog({}, { locale: testLocale }),
          current: 'About',
        })
      ).toEqual([
        {
          label: m.nav_home({}, { locale: testLocale }),
          href: localizedHome,
        },
        {
          label: 'About',
          href: localizedAbout,
        },
      ]);
    });
  });

  describe('buildSiteRoutes', () => {
    it('requires a home page for the default locale', () => {
      expect(() => buildSiteRoutes([], [])).toThrow(/Missing ".*" home page/);
    });

    it('builds localized page, blog index, and article routes with alternates', () => {
      const routes = buildSiteRoutes(
        [
          pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' }),
          pageEntry(`about/${DEFAULT_LOCALE}`, { slug: 'about' }),
          ...(secondaryLocale
            ? [
                pageEntry(`home/${secondaryLocale}`, { slug: '' }),
                pageEntry(`about/${secondaryLocale}`, { slug: `about-${secondaryLocale}` }),
              ]
            : []),
        ],
        LOCALES.map((loc) => postEntry(`first-post/${loc}`))
      );

      const defaultHome = routes.find(
        (route) => route.props.routeType === 'page' && route.props.url === '/'
      );
      expect(defaultHome).toBeDefined();
      expect(defaultHome!.props.alternates[DEFAULT_LOCALE]).toBe('/');

      const blogIndex = routes.filter((route) => route.props.routeType === 'blog-index');
      expect(blogIndex).toHaveLength(LOCALES.length);
      expect(blogIndex.map((route) => route.props.url)).toContain(
        getBlogIndexHref(DEFAULT_LOCALE)
      );

      const defaultArticle = routes.find(
        (route) => route.props.routeType === 'blog-entry' && route.props.locale === DEFAULT_LOCALE
      );
      expect(defaultArticle!.props.url).toBe(getBlogPostHref('first-post', DEFAULT_LOCALE));
      expect(defaultArticle!.props.url.endsWith('/')).toBe(true);

      if (secondaryLocale) {
        expect(defaultHome!.props.alternates[secondaryLocale]).toBe(
          localizeHref('/', secondaryLocale)
        );

        const translatedPage = routes.find(
          (route) =>
            route.props.routeType === 'page' &&
            route.props.locale === secondaryLocale &&
            route.props.url.includes(`/about-${secondaryLocale}/`)
        );
        expect(translatedPage!.props.url).toBe(`/${secondaryLocale}/about-${secondaryLocale}/`);

        const article = routes.find(
          (route) => route.props.routeType === 'blog-entry' && route.props.locale === secondaryLocale
        );
        expect(article!.props.url).toBe(getBlogPostHref('first-post', secondaryLocale));
        expect(article!.props.url.endsWith('/')).toBe(true);
      }
    });

    it('skips drafts and reports duplicate URLs as collisions', () => {
      const routes = buildSiteRoutes(
        [
          pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' }),
          pageEntry(`about/${DEFAULT_LOCALE}`, { slug: 'contact' }),
          pageEntry(`draft/${DEFAULT_LOCALE}`, { slug: 'hidden', draft: true }),
        ],
        [
          postEntry(`hidden-post/${DEFAULT_LOCALE}`, { slug: 'hidden-post', draft: true }),
        ]
      );

      expect(routes.some((route) => route.props.url.includes('hidden'))).toBe(false);
      expect(() =>
        buildSiteRoutes(
          [
            pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' }),
            pageEntry(`about/${DEFAULT_LOCALE}`, { slug: 'contact' }),
            pageEntry(`pricing/${DEFAULT_LOCALE}`, { slug: 'contact' }),
          ],
          []
        )
      ).toThrow(/Duplicate route collision/);
      expect(routes.length).toBeGreaterThan(0);
    });

    it('supports multi-segment nested subpage slugs and preserves localized parent breadcrumbs', () => {
      const routes = buildSiteRoutes(
        [
          pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' }),
          pageEntry(`components/${DEFAULT_LOCALE}`, { slug: 'components', title: 'Components' }),
          pageEntry(`components-herosections/${DEFAULT_LOCALE}`, {
            slug: 'components/herosections',
            title: 'Hero Sections',
          }),
          ...(secondaryLocale
            ? [
                pageEntry(`home/${secondaryLocale}`, { slug: '' }),
                pageEntry(`components/${secondaryLocale}`, {
                  slug: `components-${secondaryLocale}`,
                  title: 'Components Localized',
                }),
                pageEntry(`components-herosections/${secondaryLocale}`, {
                  slug: `components-${secondaryLocale}/herosections`,
                  title: 'Hero Sections Localized',
                }),
              ]
            : []),
        ],
        []
      );

      const defaultSub = routes.find((route) => route.props.url === '/components/herosections/');
      expect(defaultSub).toBeDefined();
      if (secondaryLocale) {
        expect(defaultSub!.props.alternates[secondaryLocale]).toBe(
          `/${secondaryLocale}/components-${secondaryLocale}/herosections/`
        );
      }

      const crumbs = getBreadcrumbs('/components/herosections/', DEFAULT_LOCALE, {
        home: 'Home',
        blog: 'Blog',
        parents: [{ label: 'Components', href: '/components/' }],
        current: 'Hero Sections',
      });
      expect(crumbs).toEqual([
        { label: 'Home', href: '/' },
        { label: 'Components', href: '/components/' },
        { label: 'Hero Sections', href: '/components/herosections/' },
      ]);
    });

    it('rejects a blog post using the reserved pagination slug "page"', () => {
      expect(() =>
        buildSiteRoutes(
          [pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' })],
          [postEntry(`bad-post/${DEFAULT_LOCALE}`, { slug: 'page' })]
        )
      ).toThrow(/reserved pagination slug "page"/);
    });

    it.runIf(Boolean(secondaryLocale))('excludes noindex entries from SEO alternates while keeping switcherAlternates for UI', () => {
      const testLocale = secondaryLocale!;
      const routes = buildSiteRoutes(
        [
          pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' }),
          pageEntry(`about/${DEFAULT_LOCALE}`, { slug: 'about' }),
          pageEntry(`about/${testLocale}`, { slug: `about-${testLocale}`, noindex: true }),
        ],
        []
      );

      const indexedAbout = routes.find((route) => route.props.url === '/about/');
      const noindexAbout = routes.find(
        (route) => route.props.url === `/${testLocale}/about-${testLocale}/`
      );

      expect(indexedAbout?.props.alternates).toEqual({ [DEFAULT_LOCALE]: '/about/' });
      expect(indexedAbout?.props.switcherAlternates).toEqual(
        Object.fromEntries([
          [DEFAULT_LOCALE, '/about/'],
          [testLocale, `/${testLocale}/about-${testLocale}/`],
        ])
      );
      expect(noindexAbout?.props.alternates).toEqual({});
      expect(noindexAbout?.props.switcherAlternates).toEqual(
        Object.fromEntries([
          [DEFAULT_LOCALE, '/about/'],
          [testLocale, `/${testLocale}/about-${testLocale}/`],
        ])
      );
    });
  });

  describe('blog index pagination', () => {
    const manyPosts = (count: number, locale: Locale, drafts = 0) =>
      Array.from({ length: count }, (_, index) => {
        const slug = `post-${String(index + 1).padStart(2, '0')}`;
        return postEntry(`${slug}/${locale}`, { slug, draft: index < drafts });
      });

    it('builds the href of every page via getBlogPageHref and getCollectionPageHref', () => {
      expect(getBlogPageHref(1, DEFAULT_LOCALE)).toBe(getBlogIndexHref(DEFAULT_LOCALE));
      expect(getBlogPageHref(2, DEFAULT_LOCALE)).toBe('/blog/page/2/');
      expect(getCollectionPageHref('docs', 1, DEFAULT_LOCALE)).toBe('/docs/');
      expect(getCollectionPageHref('/docs/', 2, DEFAULT_LOCALE)).toBe('/docs/page/2/');
      if (secondaryLocale) {
        expect(getBlogPageHref(3, secondaryLocale)).toBe(`/${secondaryLocale}/blog/page/3/`);
        expect(getCollectionPageHref('/docs/', 2, secondaryLocale)).toBe(
          `/${secondaryLocale}/docs/page/2/`
        );
      }
    });

    it('registers one route per page of the index', () => {
      const routes = buildSiteRoutes(
        [pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' })],
        manyPosts(POSTS_PER_PAGE * 2 + 2, DEFAULT_LOCALE)
      );

      const indexRoutes = routes.filter(
        (route): route is BlogIndexRoute =>
          isBlogIndexRoute(route) && route.props.locale === DEFAULT_LOCALE
      );

      expect(indexRoutes.map((route) => route.props.url)).toEqual([
        '/blog/',
        '/blog/page/2/',
        '/blog/page/3/',
      ]);
      expect(indexRoutes.map((route) => route.props.page)).toEqual([1, 2, 3]);
      expect(indexRoutes.every((route) => route.props.totalPages === 3)).toBe(true);
      expect(indexRoutes.every((route) => route.props.perPage === POSTS_PER_PAGE)).toBe(true);
    });

    it('points the alternates of a page at the same page of every locale', () => {
      const routes = buildSiteRoutes(
        [pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' })],
        LOCALES.flatMap((locale) => manyPosts(POSTS_PER_PAGE + 1, locale))
      );

      const secondPage = routes.find((route) => route.props.url === '/blog/page/2/');
      expect(secondPage).toBeDefined();
      expect(secondPage!.props.alternates[DEFAULT_LOCALE]).toBe('/blog/page/2/');
      if (secondaryLocale) {
        expect(secondPage!.props.alternates[secondaryLocale]).toBe(
          `/${secondaryLocale}/blog/page/2/`
        );
      }
    });

    it.runIf(Boolean(secondaryLocale))('drops a locale that has no published content from alternates and the switcher', () => {
      const testLocale = secondaryLocale!;
      const routes = buildSiteRoutes(
        [pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' })],
        manyPosts(POSTS_PER_PAGE * 2 + 1, DEFAULT_LOCALE)
      );

      const thirdPage = routes.find((route) => route.props.url === '/blog/page/3/');
      expect(thirdPage).toBeDefined();
      // `testLocale` is configured but has published nothing, so it owns no blog
      // index at all. Linking hreflang or the switcher to it would 404.
      expect(thirdPage!.props.alternates[DEFAULT_LOCALE]).toBe('/blog/page/3/');
      expect(thirdPage!.props.alternates[testLocale]).toBeUndefined();
      expect(thirdPage!.props.switcherAlternates?.[testLocale]).toBeUndefined();
    });

    it.runIf(Boolean(secondaryLocale))('clamps the switcher to the last page of a live locale with fewer pages', () => {
      const testLocale = secondaryLocale!;
      const routes = buildSiteRoutes(
        [
          pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' }),
          pageEntry(`home/${testLocale}`, { slug: '' }),
        ],
        [
          ...manyPosts(POSTS_PER_PAGE * 2 + 1, DEFAULT_LOCALE),
          ...manyPosts(1, testLocale),
        ]
      );

      const thirdPage = routes.find((route) => route.props.url === '/blog/page/3/');
      expect(thirdPage!.props.alternates[testLocale]).toBeUndefined();
      expect(thirdPage!.props.switcherAlternates?.[testLocale]).toBe(getBlogIndexHref(testLocale));

      const firstPage = routes.find((route) => route.props.url === '/blog/');
      expect(firstPage!.props.alternates[testLocale]).toBe(getBlogIndexHref(testLocale));
    });

    it('counts only published posts', () => {
      const routes = buildSiteRoutes(
        [pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' })],
        manyPosts(POSTS_PER_PAGE + 1, DEFAULT_LOCALE, 1)
      );

      const indexRoutes = routes.filter(
        (route): route is BlogIndexRoute =>
          isBlogIndexRoute(route) && route.props.locale === DEFAULT_LOCALE
      );
      expect(indexRoutes).toHaveLength(1);
      expect(indexRoutes[0].props.url).toBe('/blog/');
    });
  });

  describe('getRssFeedHref, isBlogFeedEnabled and buildBreadcrumbSchema', () => {
    it('reflects blog content type enabled & feed configuration in isBlogFeedEnabled()', () => {
      expect(typeof isBlogFeedEnabled()).toBe('boolean');
      expect(isBlogFeedEnabled()).toBe(true);
    });

    it('returns /rss.xml for DEFAULT_LOCALE and /rss/<locale>.xml for non-default locales', () => {
      expect(getRssFeedHref(DEFAULT_LOCALE)).toBe('/rss.xml');
      expect(getCollectionFeedHref('blog', DEFAULT_LOCALE)).toBe('/rss.xml');
      for (const locale of nonDefaultLocales) {
        expect(getRssFeedHref(locale)).toBe(`/rss/${locale}.xml`);
        expect(getCollectionFeedHref('blog', locale)).toBe(`/rss/${locale}.xml`);
        expect(getCollectionFeedHref('projects', locale)).toBe(`/rss/projects/${locale}.xml`);
      }
      expect(getCollectionFeedHref('projects', DEFAULT_LOCALE)).toBe('/rss/projects.xml');
      expect(isCollectionFeedEnabled('blog')).toBe(true);
      expect(isCollectionFeedEnabled('pages')).toBe(false);
      expect(getFeedContentTypes().map((t) => t.key)).toContain('blog');
    });

    it('builds valid Schema.org BreadcrumbList JSON-LD with 1-based positions', () => {
      const targetLocale = secondaryLocale ?? DEFAULT_LOCALE;
      const crumbs = getBreadcrumbs(getBlogPostHref('first-post', targetLocale), targetLocale, {
        home: 'Home',
        blog: 'Blog',
        current: 'First Post',
      });
      const schema = buildBreadcrumbSchema(crumbs, (pathname) => `https://example.com${pathname}`);

      expect(schema).toEqual({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Home',
            item: `https://example.com${localizeHref('/', targetLocale)}`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Blog',
            item: `https://example.com${getBlogIndexHref(targetLocale)}`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'First Post',
            item: `https://example.com${getBlogPostHref('first-post', targetLocale)}`,
          },
        ],
      });
    });

    it('resolves live locales strictly from published entries across pages, blog, and extra collections', () => {
      if (!secondaryLocale) {
        const liveDefault = resolveLiveLocales([pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' })], []);
        expect(liveDefault).toEqual([DEFAULT_LOCALE]);
        return;
      }

      const testLocale = secondaryLocale;
      const liveOnlyDefault = resolveLiveLocales(
        [
          pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' }),
          pageEntry(`about/${testLocale}`, { slug: `about-${testLocale}`, draft: true }),
        ],
        []
      );
      expect(liveOnlyDefault).toEqual([DEFAULT_LOCALE]);

      const liveViaCollection = resolveLiveLocales(
        [pageEntry(`home/${DEFAULT_LOCALE}`, { slug: '' })],
        [],
        { projects: [postEntry(`case-1/${testLocale}`, { draft: false })] }
      );
      expect(liveViaCollection).toContain(DEFAULT_LOCALE);
      expect(liveViaCollection).toContain(testLocale);
    });
  });
});
