import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_COLLECTION_SCHEMAS,
  getCanonicalFilterParam,
  resolveCollectionSchema,
  toFilterFieldDefs,
} from './schema-config';
import {
  formatEntryFieldForDisplay,
  serializeCollectionEntries,
  sortCollectionEntries,
} from './catalog-utils';
import { formatYear } from '@/i18n/format';
import { DEFAULT_LOCALE } from '@/i18n/locales';
import { buildSyncedPagesYml } from '../../../scripts/content-sync.mjs';
import { getKnownTypes } from '../../../scripts/lib/content-types.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../..');

describe('src/libs/content/schema-config.ts & collection browser integration', () => {
  it('resolves built-in projects and blog schemas with full backward compatibility', () => {
    const projectsSchema = resolveCollectionSchema('projects');
    expect(projectsSchema.sortBy).toBe('year');
    expect(projectsSchema.sortOrder).toBe('desc');
    expect(projectsSchema.card.badgeField).toBe('stack');
    expect(projectsSchema.card.metaFields).toEqual(['client', 'year']);

    const defs = toFilterFieldDefs(projectsSchema.fields);
    expect(defs.map((d) => [d.name, d.param, d.mode])).toEqual([
      ['categories', 'category', 'single'],
      ['stack', 'stack', 'multi'],
    ]);

    const blogSchema = resolveCollectionSchema('blog');
    expect(blogSchema.sortBy).toBe('publishedAt');
    expect(DEFAULT_COLLECTION_SCHEMAS.blog.card.badgeField).toBe('categories');
  });

  it('merges custom fields onto built-in collections and resolves custom schemas like gallery', () => {
    const gallerySchema = resolveCollectionSchema('gallery', {
      fields: [
        {
          name: 'medium',
          type: 'enum',
          options: ['oil', 'watercolor', 'digital'],
          labels: { en: 'Medium', fa: 'تکنیک' },
          filter: { enabled: true, mode: 'single' },
          showOnCard: 'badge',
        },
        {
          name: 'year',
          type: 'number',
          min: 2000,
          max: 2030,
          labels: { en: 'Year', fa: 'سال' },
          filter: { enabled: true, mode: 'range' },
          showOnCard: 'meta',
        },
        {
          name: 'featured',
          type: 'boolean',
          labels: { en: 'Featured', fa: 'ویژه' },
          filter: { enabled: true, mode: 'toggle' },
        },
      ],
      card: { aspectRatio: 'square', layout: 'gallery', badgeLimit: 2 },
      sortBy: 'year',
      sortOrder: 'desc',
    });

    expect(gallerySchema.card).toEqual({
      layout: 'gallery',
      aspectRatio: 'square',
      badgeField: 'medium',
      badgeLimit: 2,
      metaFields: ['year'],
    });
    expect(toFilterFieldDefs(gallerySchema.fields).map((d) => [d.name, d.mode])).toEqual([
      ['medium', 'single'],
      ['year', 'range'],
      ['featured', 'toggle'],
    ]);
    expect(getCanonicalFilterParam({ name: 'categories' })).toBe('category');
    expect(getCanonicalFilterParam({ name: 'tags' })).toBe('tag');
  });

  it('sorts and serializes generic collection entries for catalog APIs', async () => {
    const entries = [
      {
        id: `beta/${DEFAULT_LOCALE}`,
        data: {
          title: 'Beta Work',
          slug: 'beta',
          description: 'Second item',
          client: 'Acme',
          year: 2023,
          categories: ['engineering'],
          stack: ['Astro'],
        },
      },
      {
        id: `alpha/${DEFAULT_LOCALE}`,
        data: {
          title: 'Alpha Work',
          slug: 'alpha',
          description: 'First item',
          client: 'Nova',
          year: 2025,
          categories: ['design'],
          stack: ['React', 'Tailwind'],
        },
      },
    ];

    const config = {
      key: 'projects',
      ...resolveCollectionSchema('projects'),
    };
    const expectedYear = formatYear(2025, DEFAULT_LOCALE);
    const sorted = sortCollectionEntries([...entries], config, DEFAULT_LOCALE);
    expect(sorted.map((item) => item.data.slug)).toEqual(['alpha', 'beta']);
    expect(formatEntryFieldForDisplay('projects', 'year', 2025, config, DEFAULT_LOCALE)).toBe(
      expectedYear
    );

    const catalog = await serializeCollectionEntries('projects', entries, config, DEFAULT_LOCALE);
    expect(catalog).toHaveLength(2);
    expect(catalog[0]).toMatchObject({
      title: 'Alpha Work',
      client: 'Nova',
      year: 2025,
      badges: ['React', 'Tailwind'],
      metaText: `Nova · ${expectedYear}`,
    });
    expect(catalog[0]?.values).toMatchObject({
      client: 'Nova',
      year: 2025,
      categories: ['design'],
      stack: ['React', 'Tailwind'],
    });
  });

  it('keeps CollectionBrowser.astro RTL-safe, ChronoTrig-compliant, and zero raw-SVG', () => {
    const source = fs.readFileSync(
      path.join(rootDir, 'src/components/core/CollectionBrowser.astro'),
      'utf-8'
    );
    expect(source).not.toMatch(/<svg[\s>]/i);
    expect(source).not.toMatch(/data-trig-direction\s*=\s*["'](?:left|right)["']/);
    expect(source).toContain('resolveComponentLocale');
    expect(source).toContain('replayStaggerGrid(grid)');
    expect(source).toContain('data-trig-once="true"');
    expect(source).toContain('data-trig-stagger');
    expect(source).toContain('data-pagefind-ignore');
    expect(source).toMatch(/<details\b[^>]*\bopen\b[^>]*data-collection-filter/);
    expect(source).toContain('collection_filters_title');
    expect(source).toContain('group-open:rotate-180');
    const summaryMatch = source.match(/<summary\b[\s\S]*?<\/summary>/);
    expect(summaryMatch?.[0]).toContain('data-collection-count');
    expect(summaryMatch?.[0]).not.toMatch(/<(?:button|input|select)\b/i);
  });

  it('recognizes config-defined collections in scripts and syncs .pages.yml cleanly', () => {
    const customConfig = {
      content: {
        types: {
          pages: { enabled: true },
          blog: { enabled: true },
          projects: { enabled: true },
          gallery: {
            enabled: true,
            base: 'gallery',
            labels: { en: 'Gallery', fa: 'گالری' },
            fields: [
              {
                name: 'medium',
                type: 'enum',
                options: ['oil', 'digital'],
                required: true,
                labels: { en: 'Medium', fa: 'تکنیک' },
                filter: { enabled: true, mode: 'single' },
              },
            ],
          },
        },
      },
    };

    const known = getKnownTypes(rootDir, customConfig);
    expect(known).toContain('gallery');

    const existingPagesYml = fs.readFileSync(path.join(rootDir, '.pages.yml'), 'utf-8');
    const synced = buildSyncedPagesYml(existingPagesYml, [
      { key: 'pages', enabled: true },
      { key: 'blog', enabled: true },
      { key: 'projects', enabled: true },
      {
        key: 'gallery',
        enabled: true,
        labels: { en: 'Gallery', fa: 'گالری' },
        fields: customConfig.content.types.gallery.fields,
      },
    ]);

    expect(synced).toContain('- name: gallery');
    expect(synced).toContain('path: src/content/gallery');
    expect(synced).toContain('values: ["oil", "digital"]');
    expect(synced).toContain('- name: settings');

    // Clean baseline repo produces byte-identical .pages.yml
    const unchanged = buildSyncedPagesYml(existingPagesYml, [
      { key: 'pages', enabled: true },
      { key: 'blog', enabled: true },
      { key: 'projects', enabled: true },
    ]);
    expect(unchanged).toBe(existingPagesYml);

    // Disabled built-in blog/projects are omitted while pages and enabled custom collections stay synced
    const disabledBuiltIns = buildSyncedPagesYml(existingPagesYml, [
      { key: 'pages', enabled: true },
      { key: 'blog', enabled: false },
      { key: 'projects', enabled: false },
      {
        key: 'gallery',
        enabled: true,
        labels: { en: 'Gallery', fa: 'گالری' },
        fields: customConfig.content.types.gallery.fields,
      },
    ]);
    expect(disabledBuiltIns).toContain('- name: pages');
    expect(disabledBuiltIns).not.toContain('- name: blog');
    expect(disabledBuiltIns).not.toContain('- name: projects');
    expect(disabledBuiltIns).toContain('- name: gallery');

    // Dynamic locales update topBanner.badgeByLocale & stacked items[*].badgeByLocale automatically
    const withGerman = buildSyncedPagesYml(
      existingPagesYml,
      [
        { key: 'pages', enabled: true },
        { key: 'blog', enabled: true },
        { key: 'projects', enabled: true },
      ],
      {
        defaultLocale: 'en',
        locales: ['en', 'fa', 'de'],
        metadata: { en: { name: 'English' }, fa: { name: 'فارسی' }, de: { name: 'Deutsch' } },
      }
    );
    expect(withGerman).toContain('- name: de');
    expect(withGerman).toContain('label: German (de)');
    expect(withGerman).toContain('- name: items');

    // Labels containing YAML-special tokens (colons, hashes, keywords) are quoted safely
    const withSpecialLabel = buildSyncedPagesYml(existingPagesYml, [
      { key: 'pages', enabled: true },
      { key: 'blog', enabled: true },
      { key: 'projects', enabled: true },
      {
        key: 'catalog',
        enabled: true,
        labels: { en: 'Catalog: Pro #1' },
        fields: [
          { name: 'price', type: 'number', label: 'Price: Base #1' },
        ],
      },
    ]);
    expect(withSpecialLabel).toContain('label: "Catalog: Pro #1"');
    expect(withSpecialLabel).toContain('label: "Price: Base #1"');
  });

  it('unifies BlogIndexView onto CollectionBrowser engine with full catalog totals and deterministic sorting', () => {
    const blogIndexSrc = fs.readFileSync(path.join(rootDir, 'src/views/BlogIndexView.astro'), 'utf-8');
    const browserSrc = fs.readFileSync(path.join(rootDir, 'src/components/core/CollectionBrowser.astro'), 'utf-8');
    expect(blogIndexSrc).toContain('<CollectionBrowser');
    expect(blogIndexSrc).toContain('collection="blog"');
    expect(browserSrc).toContain('data-total={String(published.length)}');
    expect(browserSrc).toContain('coverSrcSet');
    expect(browserSrc).toContain('data-icon-template="globe"');

    // Equal publishedAt breaks ties deterministically by entry id
    const blogConfig = { key: 'blog', ...resolveCollectionSchema('blog') };
    const tied = [
      { id: `zeta/${DEFAULT_LOCALE}`, data: { slug: 'zeta', publishedAt: new Date('2026-01-01T00:00:00Z') } },
      { id: `alpha/${DEFAULT_LOCALE}`, data: { slug: 'alpha', publishedAt: new Date('2026-01-01T00:00:00Z') } },
    ];
    const sorted = sortCollectionEntries(tied, blogConfig, DEFAULT_LOCALE);
    expect(sorted.map((item) => item.id)).toEqual([`alpha/${DEFAULT_LOCALE}`, `zeta/${DEFAULT_LOCALE}`]);
  });
});
