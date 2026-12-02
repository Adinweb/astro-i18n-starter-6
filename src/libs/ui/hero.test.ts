import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SURFACE_BASE_CLASSES,
  extractHeroFrontmatter,
  getHeroBandSurfaceClasses,
  getPhotoOverlayLayers,
  normalizeHeroMode,
  resolveViewHeroConfig,
} from './hero';
import { DEFAULT_LOCALE } from '@/i18n/locales';
import { contentTypeSchema } from '@/libs/config/app';
import { validateAndNormalizeContentType } from '../../../scripts/lib/studio/validators.mjs';
import { saveContentEntry } from '../../../scripts/lib/studio/handlers-content.mjs';
import { validateSiteSpec } from '../../../scripts/lib/site-apply.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

describe('src/libs/ui/hero.ts & configurable collection/page heroes', () => {
  it('preserves legacy default hero modes and backgrounds when unconfigured', () => {
    expect(normalizeHeroMode(true, 'none')).toBe('default');
    expect(normalizeHeroMode(false, 'default')).toBe('none');
    expect(normalizeHeroMode('split', 'none')).toBe('split');

    expect(resolveViewHeroConfig({ role: 'page' })).toMatchObject({
      mode: 'none',
      isFullHero: false,
      background: 'image-blur',
      backdrop: 'none',
      surface: 'hero',
      effectiveSurface: 'hero',
    });

    expect(resolveViewHeroConfig({ role: 'blog-index' })).toMatchObject({
      mode: 'default',
      isFullHero: true,
      layout: 'band',
      background: 'image-blur',
      backdrop: 'none',
      effectiveSurface: 'hero',
    });

    expect(resolveViewHeroConfig({ role: 'collection-index' })).toMatchObject({
      mode: 'minimal',
      isFullHero: false,
      isMinimalHero: true,
      background: 'none',
      backdrop: 'none',
      surface: 'default',
      effectiveSurface: 'default',
    });

    expect(resolveViewHeroConfig({ role: 'collection-entry' })).toMatchObject({
      mode: 'default',
      isFullHero: true,
      background: 'image-blur',
      effectiveSurface: 'hero',
    });
  });

  it('applies collection hero.{index,entry} config and lets entry frontmatter override cleanly', () => {
    const resolvedIndex = resolveViewHeroConfig({
      role: 'collection-index',
      typeHero: {
        mode: 'default',
        background: 'backdrop',
        backdrop: 'aurora',
        surface: 'hero',
        image: 'src/assets/hero/hero-0.jpg',
      },
    });
    expect(resolvedIndex).toMatchObject({
      mode: 'default',
      isFullHero: true,
      layout: 'band',
      background: 'backdrop',
      backdrop: 'aurora',
      surface: 'hero',
      effectiveSurface: 'hero',
      configImage: 'src/assets/hero/hero-0.jpg',
    });

    // Split mode defaults background to 'backdrop' + 'glow' if not specified
    const splitDefault = resolveViewHeroConfig({
      role: 'collection-entry',
      typeHero: { mode: 'split', surface: 'surface' },
    });
    expect(splitDefault).toMatchObject({
      mode: 'split',
      isFullHero: true,
      isSplitHero: true,
      layout: 'split',
      background: 'backdrop',
      backdrop: 'glow',
      surface: 'surface',
      effectiveSurface: 'surface',
    });

    // Explicit heroBackdrop on an entry switches background automatically from image-blur to backdrop
    const frontmatterBackdrop = resolveViewHeroConfig({
      role: 'blog-entry',
      typeHero: { mode: 'default', background: 'image-blur' },
      frontmatter: { heroBackdrop: 'stripes', heroSurface: 'default' },
    });
    expect(frontmatterBackdrop).toMatchObject({
      mode: 'default',
      background: 'backdrop',
      backdrop: 'stripes',
      surface: 'default',
      effectiveSurface: 'default',
    });

    // Photo backdrop forces effectiveSurface to 'hero' even if a light surface was configured
    const crispPhoto = resolveViewHeroConfig({
      role: 'collection-entry',
      frontmatter: { heroBackground: 'image', heroSurface: 'surface', heroOverlay: 'gradient' },
    });
    expect(crispPhoto).toMatchObject({
      background: 'image',
      surface: 'surface',
      effectiveSurface: 'hero',
      overlay: 'gradient',
    });
  });

  it('parses hero.{index,entry} via contentTypeSchema and validates Studio/site-spec hero configs', () => {
    const parsedType = contentTypeSchema.parse({
      enabled: true,
      base: 'services',
      hero: {
        index: {
          mode: 'minimal',
          backdrop: 'spotlight',
          surface: 'surface',
        },
        entry: {
          mode: 'split',
          background: 'backdrop',
          backdrop: 'aurora',
          surface: 'hero',
          image: 'src/assets/hero/hero-0.jpg',
        },
      },
    });
    expect(parsedType.hero?.index?.backdrop).toBe('spotlight');
    expect(parsedType.hero?.entry?.mode).toBe('split');

    expect(() =>
      contentTypeSchema.parse({
        base: 'services',
        hero: { index: { backdrop: 'invalid-pattern' } },
      })
    ).toThrow();

    const normalized = validateAndNormalizeContentType(
      {
        key: 'services',
        base: 'services',
        hero: {
          index: { mode: 'default', background: 'backdrop', backdrop: 'dots', surface: 'hero' },
          entry: { mode: 'split', backdrop: 'grid', surface: 'surface' },
        },
      },
      { content: { types: { pages: { enabled: true }, blog: { enabled: true }, projects: { enabled: true } } } },
      repoRoot
    );
    expect((normalized.config as Record<string, unknown>).hero).toEqual({
      index: { mode: 'default', background: 'backdrop', backdrop: 'dots', surface: 'hero' },
      entry: { mode: 'split', backdrop: 'grid', surface: 'surface' },
    });

    expect(() =>
      validateAndNormalizeContentType(
        {
          key: 'services',
          base: 'services',
          hero: { entry: { image: 'relative-unsafe.png' } },
        },
        { content: { types: { pages: { enabled: true } } } },
        repoRoot
      )
    ).toThrow(/src\/assets\//);

    const specErrors = validateSiteSpec(
      {
        content: {
          types: {
            blog: {
              hero: {
                index: { mode: 'default', background: 'invalid-bg' },
              },
            },
          },
        },
        pages: {
          about: { hero: 'split', heroBackdrop: 'bogus' },
        },
      },
      { rootDir: repoRoot }
    );
    expect(specErrors.some((e) => e.includes('content.types.blog.hero.index.background'))).toBe(true);
    expect(specErrors.some((e) => e.includes('pages.about.heroBackdrop'))).toBe(true);
  });

  describe('Studio entry CRUD preserves hero* frontmatter overrides', () => {
    let tmpRoot: string;

    beforeEach(() => {
      tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hero-studio-'));
      for (const relFile of ['app.config.json', 'client/config.json', 'client/cms.json', 'client/locales.json']) {
        const dest = path.join(tmpRoot, relFile);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(path.join(repoRoot, relFile), dest);
      }
      fs.mkdirSync(path.join(tmpRoot, 'src/content/blog'), { recursive: true });
    });

    afterEach(() => {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    it('saves and validates hero, heroBackground, heroBackdrop, heroSurface, and heroOverlay on blog entries', () => {
      const saved = saveContentEntry(tmpRoot, {
        collection: 'blog',
        group: 'custom-hero-post',
        locale: DEFAULT_LOCALE,
        frontmatter: {
          title: 'Custom Hero Post',
          slug: 'custom-hero-post',
          publishedAt: '2026-04-01',
          hero: 'split',
          heroBackground: 'backdrop',
          heroBackdrop: 'aurora',
          heroSurface: 'hero',
          heroOverlay: 'gradient',
        },
        body: 'Hello world.',
      });
      expect(saved.ok).toBe(true);
      expect(saved.frontmatter).toMatchObject({
        hero: 'split',
        heroBackground: 'backdrop',
        heroBackdrop: 'aurora',
        heroSurface: 'hero',
        heroOverlay: 'gradient',
      });

      expect(() =>
        saveContentEntry(tmpRoot, {
          collection: 'blog',
          group: 'custom-hero-post',
          locale: DEFAULT_LOCALE,
          frontmatter: {
            title: 'Bad Hero Post',
            slug: 'bad-hero-post',
            publishedAt: '2026-04-01',
            heroBackdrop: 'not-a-backdrop',
          },
          body: 'Bad backdrop.',
        })
      ).toThrow(/heroBackdrop/);
    });
  });

  it('provides SSOT surface classes, overlay scrim layers, and hero frontmatter extraction', () => {
    expect(SURFACE_BASE_CLASSES.hero).toContain('bg-hero-base');
    expect(getHeroBandSurfaceClasses('hero', 'box')).toBe(SURFACE_BASE_CLASSES.hero);
    expect(getHeroBandSurfaceClasses('surface', 'box')).toContain('border border-border');
    expect(getHeroBandSurfaceClasses('surface', 'bottom')).toContain('border-b border-border');
    expect(getHeroBandSurfaceClasses('default', 'box')).toContain('border-b border-border');

    expect(getPhotoOverlayLayers('gradient', 'hero').some((cls) => cls.includes('rtl:bg-linear-l'))).toBe(true);
    expect(getPhotoOverlayLayers('dark', 'parallax')).toHaveLength(2);

    expect(extractHeroFrontmatter(null)).toEqual({});
    expect(
      extractHeroFrontmatter({
        hero: 'split',
        heroBackground: 'backdrop',
        heroBackdrop: 'aurora',
        heroSurface: 'hero',
        heroOverlay: 'dark',
        unrelated: 'ignored',
      })
    ).toEqual({
      hero: 'split',
      heroBackground: 'backdrop',
      heroBackdrop: 'aurora',
      heroSurface: 'hero',
      heroOverlay: 'dark',
    });
  });
});
