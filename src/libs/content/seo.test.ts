import { describe, expect, it } from 'vitest';
import {
  buildRobotsTxt,
  formatDocumentTitle,
  isStagingNoindex,
  isTruthyEnvFlag,
  resolveLocalizedSiteName,
} from './seo';

describe('seo helpers', () => {
  it('deduplicates identical or already-suffixed document titles', () => {
    expect(formatDocumentTitle('Astro i18n Starter', 'Astro i18n Starter')).toBe(
      'Astro i18n Starter'
    );
    expect(formatDocumentTitle('استارتر چندزبانه Astro', 'استارتر چندزبانه Astro')).toBe(
      'استارتر چندزبانه Astro'
    );
    expect(formatDocumentTitle('About', 'Astro i18n Starter')).toBe('About | Astro i18n Starter');
    expect(formatDocumentTitle('About | Astro i18n Starter', 'Astro i18n Starter')).toBe(
      'About | Astro i18n Starter'
    );
  });

  it('resolves localized site names with agency customization priority', () => {
    expect(
      resolveLocalizedSiteName(
        { name: 'Astro i18n Starter' },
        'fa',
        'استارتر چندزبانه Astro'
      )
    ).toBe('استارتر چندزبانه Astro');

    expect(
      resolveLocalizedSiteName(
        { name: 'Acme Corp', localizedNames: { fa: 'شرکت اَکمی' } },
        'fa',
        'استارتر چندزبانه Astro'
      )
    ).toBe('شرکت اَکمی');

    expect(
      resolveLocalizedSiteName({ name: 'Acme Corp' }, 'fa', 'استارتر چندزبانه Astro')
    ).toBe('Acme Corp');
  });

  it('detects STAGING_NOINDEX env flags and robotsPolicy and renders matching robots.txt', () => {
    expect(isTruthyEnvFlag('true')).toBe(true);
    expect(isTruthyEnvFlag('1')).toBe(true);
    expect(isTruthyEnvFlag('YES')).toBe(true);
    expect(isTruthyEnvFlag('false')).toBe(false);
    expect(isTruthyEnvFlag('')).toBe(false);

    expect(isStagingNoindex('staging-noindex', '')).toBe(true);
    expect(isStagingNoindex('index', 'true')).toBe(true);
    expect(isStagingNoindex('index', 'false')).toBe(false);

    const stagingTxt = buildRobotsTxt({
      sitemapUrl: 'https://staging.example/sitemap-index.xml',
      stagingNoindex: true,
    });
    expect(stagingTxt).toContain('Disallow: /');
    expect(stagingTxt).not.toContain('Sitemap:');

    const prodTxt = buildRobotsTxt({
      sitemapUrl: 'https://example.com/sitemap-index.xml',
      stagingNoindex: false,
    });
    expect(prodTxt).toContain('Allow: /');
    expect(prodTxt).toContain('Sitemap: https://example.com/sitemap-index.xml');
  });
});
