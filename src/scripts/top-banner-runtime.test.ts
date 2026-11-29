import { describe, it, expect } from 'vitest';
import {
  isTopBannerPathExcluded,
  normalizeRoutePath,
  stripLocaleFromRoutePath,
  syncTopBannersPrepaint,
  TOP_BANNER_PREPAINT_INLINE_SCRIPT,
} from '../../scripts/lib/top-banner-runtime.mjs';

describe('scripts/lib/top-banner-runtime.mjs', () => {
  describe('normalizeRoutePath', () => {
    it('normalizes root, leading/trailing slashes, query/hash suffixes, and duplicate slashes', () => {
      expect(normalizeRoutePath('')).toBe('/');
      expect(normalizeRoutePath('/')).toBe('/');
      expect(normalizeRoutePath('about')).toBe('/about');
      expect(normalizeRoutePath('/about/')).toBe('/about');
      expect(normalizeRoutePath('/fa//blog///post-1/?ref=promo#top')).toBe('/fa/blog/post-1');
      expect(normalizeRoutePath('/fa/بلاگ/معرفی/?utm=1')).toBe('/fa/بلاگ/معرفی');
    });
  });

  describe('stripLocaleFromRoutePath', () => {
    const locales = ['en', 'fa', 'de'] as const;

    it('strips matching locale prefixes and preserves unprefixed default routes', () => {
      expect(stripLocaleFromRoutePath('/', locales)).toEqual({ locale: null, pathname: '/' });
      expect(stripLocaleFromRoutePath('/about/', locales)).toEqual({
        locale: null,
        pathname: '/about',
      });
      expect(stripLocaleFromRoutePath('/fa', locales)).toEqual({ locale: 'fa', pathname: '/' });
      expect(stripLocaleFromRoutePath('/fa/', locales)).toEqual({ locale: 'fa', pathname: '/' });
      expect(stripLocaleFromRoutePath('/fa/بلاگ/مقاله-۱/', locales)).toEqual({
        locale: 'fa',
        pathname: '/بلاگ/مقاله-۱',
      });
      expect(stripLocaleFromRoutePath('/de/pricing/?tab=pro', locales)).toEqual({
        locale: 'de',
        pathname: '/pricing',
      });
    });

    it('does not falsely strip segments that merely start with a locale code', () => {
      expect(stripLocaleFromRoutePath('/faq/', locales)).toEqual({
        locale: null,
        pathname: '/faq',
      });
      expect(stripLocaleFromRoutePath('/english/about/', locales)).toEqual({
        locale: null,
        pathname: '/english/about',
      });
    });
  });

  describe('isTopBannerPathExcluded', () => {
    const locales = ['en', 'fa', 'de'] as const;

    it('matches exact and nested subpaths across default and localized prefixes without false prefix hits', () => {
      expect(isTopBannerPathExcluded('/blog/', ['/blog'], locales)).toBe(true);
      expect(isTopBannerPathExcluded('/blog/2026/release/?utm_source=x', ['/blog'], locales)).toBe(
        true
      );
      expect(isTopBannerPathExcluded('/fa/blog/my-post/', ['/blog/'], locales)).toBe(true);
      expect(isTopBannerPathExcluded('/fa/بلاگ/پست-۱/', ['/بلاگ'], locales)).toBe(true);
      expect(isTopBannerPathExcluded('/contact/', ['/fa/contact/'], locales)).toBe(true);
      expect(isTopBannerPathExcluded('/blog-archive/', ['/blog'], locales)).toBe(false);
    });

    it('treats root "/" as an exact match rather than a wildcard for all routes', () => {
      expect(isTopBannerPathExcluded('/', ['/'], locales)).toBe(true);
      expect(isTopBannerPathExcluded('/fa/', ['/'], locales)).toBe(true);
      expect(isTopBannerPathExcluded('/en/?preview=1', ['/'], locales)).toBe(true);
      expect(isTopBannerPathExcluded('/pricing/', ['/'], locales)).toBe(false);
      expect(isTopBannerPathExcluded('/fa/pricing/', ['/'], locales)).toBe(false);
    });

    it('ignores empty or blank exclude entries gracefully', () => {
      expect(isTopBannerPathExcluded('/about/', [], locales)).toBe(false);
      expect(isTopBannerPathExcluded('/about/', ['', '   '], locales)).toBe(false);
    });
  });

  describe('syncTopBannersPrepaint runtime exclusion & inline serialization', () => {
    const makeBanner = (attrs: Record<string, string>) => ({
      hidden: false,
      getAttribute: (key: string) => (key in attrs ? attrs[key] : null),
    });

    it('hides banners matching data-exclude-paths on localized subpaths and keeps others visible', () => {
      const blogHiddenBanner = makeBanner({
        'data-top-banner-id': 'promo-1',
        'data-exclude-paths': JSON.stringify(['/blog', '/pricing/enterprise']),
        'data-locales': JSON.stringify(['en', 'fa']),
        'data-dismissible': 'false',
      });
      const homeOnlyHiddenBanner = makeBanner({
        'data-top-banner-id': 'promo-home',
        'data-exclude-paths': JSON.stringify(['/']),
        'data-locales': JSON.stringify(['en', 'fa']),
        'data-dismissible': 'false',
      });

      const root = {
        querySelectorAll: () => [blogHiddenBanner, homeOnlyHiddenBanner],
      } as unknown as ParentNode;

      syncTopBannersPrepaint(root, Date.now(), '/fa/blog/deep-dive/');
      expect(blogHiddenBanner.hidden).toBe(true);
      expect(homeOnlyHiddenBanner.hidden).toBe(false);

      syncTopBannersPrepaint(root, Date.now(), '/fa/');
      expect(blogHiddenBanner.hidden).toBe(false);
      expect(homeOnlyHiddenBanner.hidden).toBe(true);
    });

    it('serializes TOP_BANNER_PREPAINT_INLINE_SCRIPT with self-contained route matching syntax', () => {
      expect(TOP_BANNER_PREPAINT_INLINE_SCRIPT).toContain('data-exclude-paths');
      expect(() => new Function('document', TOP_BANNER_PREPAINT_INLINE_SCRIPT)).not.toThrow();
    });
  });
});
