import { describe, it, expect } from 'vitest';
import {
  stripLocale,
  localizeHref,
  localeHref,
  getPathname,
  isRoutePrefixExcluded,
  withTrailingSlash,
} from './paths';
import { DEFAULT_LOCALE, LOCALES } from './locales';

const nonDefaultLocales = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);
const secondaryLocale = nonDefaultLocales[0];
const tertiaryLocale = nonDefaultLocales[1];

describe('src/i18n/paths.ts', () => {
  describe('getPathname', () => {
    it('strips query strings and hashes', () => {
      expect(getPathname('/about?ref=nav')).toBe('/about');
      expect(getPathname('/de/blog/#top')).toBe('/de/blog');
    });

    it('normalizes leading and trailing slashes', () => {
      expect(getPathname('')).toBe('/');
      expect(getPathname('about')).toBe('/about');
      expect(getPathname('/about/')).toBe('/about');
      expect(getPathname('/')).toBe('/');
    });
  });

  describe('withTrailingSlash', () => {
    it('canonicalizes page paths', () => {
      expect(withTrailingSlash('/')).toBe('/');
      expect(withTrailingSlash('/about')).toBe('/about/');
      expect(withTrailingSlash('/about/')).toBe('/about/');
      expect(withTrailingSlash('/fr/blog')).toBe('/fr/blog/');
    });

    it('preserves file extensions, queries, and hashes', () => {
      expect(withTrailingSlash('/sitemap.xml')).toBe('/sitemap.xml');
      expect(withTrailingSlash('/rss.xml')).toBe('/rss.xml');
      expect(withTrailingSlash('/about?ref=nav')).toBe('/about/?ref=nav');
      expect(withTrailingSlash('/about#main')).toBe('/about/#main');
    });
  });

  describe('stripLocale', () => {
    it('detects the default locale for unprefixed paths', () => {
      expect(stripLocale('/')).toEqual({ locale: DEFAULT_LOCALE, pathname: '/' });
      expect(stripLocale('/about')).toEqual({ locale: DEFAULT_LOCALE, pathname: '/about' });
      expect(stripLocale('/blog/first-post')).toEqual({
        locale: DEFAULT_LOCALE,
        pathname: '/blog/first-post',
      });
    });

    it.runIf(Boolean(secondaryLocale))('detects non-default locale prefixes and strips them', () => {
      const loc = secondaryLocale!;
      expect(stripLocale(`/${loc}`)).toEqual({ locale: loc, pathname: '/' });
      expect(stripLocale(`/${loc}/`)).toEqual({ locale: loc, pathname: '/' });
      expect(stripLocale(`/${loc}/about`)).toEqual({
        locale: loc,
        pathname: '/about',
      });
    });
  });

  describe('localizeHref', () => {
    it('returns prefix-less paths for the default locale', () => {
      expect(localizeHref('/', DEFAULT_LOCALE)).toBe('/');
      expect(localizeHref('/about', DEFAULT_LOCALE)).toBe('/about/');
      expect(localizeHref('/blog/post-1', DEFAULT_LOCALE)).toBe('/blog/post-1/');
      if (secondaryLocale) {
        // Strips a non-default prefix when converting to the default locale.
        expect(localizeHref(`/${secondaryLocale}/about`, DEFAULT_LOCALE)).toBe('/about/');
      }
    });

    it.runIf(Boolean(secondaryLocale))('returns prefixed paths for non-default locales', () => {
      const loc1 = secondaryLocale!;
      expect(localizeHref('/', loc1)).toBe(`/${loc1}/`);
      expect(localizeHref('/about', loc1)).toBe(`/${loc1}/about/`);

      if (tertiaryLocale) {
        expect(localizeHref('/', tertiaryLocale)).toBe(`/${tertiaryLocale}/`);
        expect(localizeHref('/about', tertiaryLocale)).toBe(`/${tertiaryLocale}/about/`);
        expect(localizeHref(`/${loc1}/about`, tertiaryLocale)).toBe(
          `/${tertiaryLocale}/about/`
        );
      }
    });

    it('does not double-prefix an already-localized path', () => {
      expect(localizeHref('/about/', DEFAULT_LOCALE)).toBe('/about/');
      if (secondaryLocale) {
        expect(localizeHref(`/${secondaryLocale}/about/`, secondaryLocale)).toBe(
          `/${secondaryLocale}/about/`
        );
      }
    });

    it('preserves pure #hash anchors and external/contact URLs untouched', () => {
      expect(localizeHref('#pricing', DEFAULT_LOCALE)).toBe('#pricing');
      expect(localizeHref('mailto:hello@example.com', DEFAULT_LOCALE)).toBe(
        'mailto:hello@example.com'
      );
      expect(localizeHref('https://example.com/docs', DEFAULT_LOCALE)).toBe(
        'https://example.com/docs'
      );
      expect(localizeHref('//cdn.example.com/asset.css', DEFAULT_LOCALE)).toBe(
        '//cdn.example.com/asset.css'
      );
      if (secondaryLocale) {
        expect(localizeHref('#pricing', secondaryLocale)).toBe('#pricing');
        expect(localizeHref('mailto:hello@example.com', secondaryLocale)).toBe(
          'mailto:hello@example.com'
        );
        expect(localizeHref('https://example.com/docs', secondaryLocale)).toBe(
          'https://example.com/docs'
        );
        expect(localizeHref('/about#team', secondaryLocale)).toBe(
          `/${secondaryLocale}/about/#team`
        );
      }
    });
  });

  describe('localeHref', () => {
    it.runIf(Boolean(secondaryLocale))('switches locale using the stripped path when no alternates exist', () => {
      const loc1 = secondaryLocale!;
      expect(localeHref('/about', loc1)).toBe(`/${loc1}/about/`);
      expect(localeHref(`/${loc1}/about`, DEFAULT_LOCALE)).toBe('/about/');
      expect(localeHref(`/${loc1}`, DEFAULT_LOCALE)).toBe('/');
      expect(localeHref('/', loc1)).toBe(`/${loc1}/`);
    });

    it('uses the alternates mapping for translated slugs', () => {
      if (!secondaryLocale) {
        expect(
          localeHref('/blog/first-post', DEFAULT_LOCALE, {
            [DEFAULT_LOCALE]: '/blog/first-post/',
          })
        ).toBe('/blog/first-post/');
        return;
      }

      const loc1 = secondaryLocale;
      const alternates: Record<string, string> = Object.fromEntries([
        [DEFAULT_LOCALE, '/blog/first-post/'],
        [loc1, `/${loc1}/blog/post-${loc1}/`],
      ]);

      expect(localeHref('/blog/first-post', loc1, alternates)).toBe(
        `/${loc1}/blog/post-${loc1}/`
      );
      expect(
        localeHref(`/${loc1}/blog/post-${loc1}`, DEFAULT_LOCALE, alternates)
      ).toBe('/blog/first-post/');
    });
  });

  describe('isRoutePrefixExcluded', () => {
    it('strips locale prefixes and matches exact or nested route segments', () => {
      expect(isRoutePrefixExcluded('/blog/', ['/blog'])).toBe(true);
      expect(isRoutePrefixExcluded('/blog/my-post/?ref=1', ['/blog'])).toBe(true);
      if (secondaryLocale) {
        expect(isRoutePrefixExcluded(`/${secondaryLocale}/blog/my-post/`, ['/blog/'])).toBe(true);
        expect(isRoutePrefixExcluded(`/${secondaryLocale}/`, ['/'])).toBe(true);
      }
      expect(isRoutePrefixExcluded('/blog-archive/', ['/blog'])).toBe(false);
      expect(isRoutePrefixExcluded('/', ['/'])).toBe(true);
      expect(isRoutePrefixExcluded('/about/', ['/'])).toBe(false);
      expect(isRoutePrefixExcluded('/about/', [])).toBe(false);
    });
  });
});

