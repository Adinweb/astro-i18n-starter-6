import type { ImageMetadata } from 'astro';
import { describe, it, expect, vi } from 'vitest';
import {
  computeWidths,
  isImageMetadata,
  isSvgMetadata,
  resolveCatalogCover,
  resolveContentImageUrl,
} from './media';
import { isValidSocialImagePath } from '../../../scripts/lib/schema-rules.mjs';
import { externalOrPublicImageSchema } from './zod-schema';

const sampleMeta: ImageMetadata = {
  src: '/_astro/hero.hash.jpg',
  width: 1200,
  height: 800,
  format: 'jpg',
};

const sampleSvgMeta: ImageMetadata = {
  src: '/_astro/diagram.hash.svg',
  width: 640,
  height: 360,
  format: 'svg',
};

describe('src/libs/content/media.ts & externalOrPublicImageSchema', () => {
  it('distinguishes Astro ImageMetadata and SVGs from string paths cleanly', () => {
    expect(isImageMetadata(sampleMeta)).toBe(true);
    expect(isSvgMetadata(sampleMeta)).toBe(false);
    expect(isSvgMetadata(sampleSvgMeta)).toBe(true);
    expect(isImageMetadata('/uploads/hero.png')).toBe(false);
    expect(isImageMetadata(null)).toBe(false);
    expect(isImageMetadata({ src: '/x.png' })).toBe(false);
  });

  it('caps and deduplicates responsive widths at the source intrinsic width and target maximum', () => {
    expect(computeWidths(sampleMeta, [480, 960, 1200, 1600])).toEqual([480, 960, 1200]);
    expect(computeWidths({ ...sampleMeta, width: 320 }, [480, 960])).toEqual([320]);
    expect(computeWidths({ ...sampleMeta, width: 700 }, [480, 960])).toEqual([480, 700]);
    expect(computeWidths({ ...sampleMeta, width: 2400 }, [80, 160])).toEqual([80, 160]);
    expect(computeWidths({ ...sampleMeta, width: 1376 }, [560, 880])).toEqual([560, 880]);
  });

  it('prunes unreferenced raw PNG/JPG assets in dist/_astro while keeping referenced ones', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const { pruneUnusedAstroRawAssets } = await import('../../../scripts/lib/dist-assets.mjs');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-assets-'));
    try {
      const astroDir = path.join(tmpDir, '_astro');
      fs.mkdirSync(astroDir, { recursive: true });
      fs.writeFileSync(path.join(astroDir, 'unused.ABC123.png'), 'png');
      fs.writeFileSync(path.join(astroDir, 'unused-photo.XYZ999.jpg'), 'jpg');
      fs.writeFileSync(path.join(astroDir, 'used-og.DEF456.png'), 'png');
      fs.writeFileSync(path.join(astroDir, 'hero.GHI789_opt.webp'), 'webp');
      fs.writeFileSync(
        path.join(tmpDir, 'index.html'),
        '<img src="/_astro/hero.GHI789_opt.webp"><meta property="og:image" content="https://example.org/_astro/used-og.DEF456.png">'
      );

      const res = pruneUnusedAstroRawAssets(tmpDir);
      expect(res.removed.sort()).toEqual(['unused-photo.XYZ999.jpg', 'unused.ABC123.png']);
      expect(res.kept).toEqual(['used-og.DEF456.png']);
      expect(fs.existsSync(path.join(astroDir, 'unused.ABC123.png'))).toBe(false);
      expect(fs.existsSync(path.join(astroDir, 'unused-photo.XYZ999.jpg'))).toBe(false);
      expect(fs.existsSync(path.join(astroDir, 'used-og.DEF456.png'))).toBe(true);
      expect(fs.existsSync(path.join(astroDir, 'hero.GHI789_opt.webp'))).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('resolves URLs uniformly for both string paths and ImageMetadata objects', () => {
    const abs = (p: string) => (p.startsWith('http') ? p : `https://example.org${p}`);
    expect(resolveContentImageUrl(sampleMeta, abs)).toBe('https://example.org/_astro/hero.hash.jpg');
    expect(resolveContentImageUrl(' /uploads/cover.webp ', abs)).toBe(
      'https://example.org/uploads/cover.webp'
    );
    expect(resolveContentImageUrl('https://cdn.example.org/img.jpg', abs)).toBe(
      'https://cdn.example.org/img.jpg'
    );
    expect(resolveContentImageUrl('', abs)).toBeUndefined();
    expect(resolveContentImageUrl(null, abs)).toBeUndefined();
  });

  it('resolves catalog covers for Studio strings, SVGs, and responsive raster ImageMetadata', async () => {
    const getImageMock = vi.fn().mockImplementation(async ({ width }: { width: number }) => ({
      src: `/_astro/cover-${width}.hash.webp`,
      attributes: {
        width: String(width),
        height: String(Math.round((width * 800) / 1200)),
      },
    }));

    expect(await resolveCatalogCover('/uploads/photo.jpg', getImageMock as never)).toEqual({
      src: '/uploads/photo.jpg',
      srcSet: null,
      sizes: null,
      width: null,
      height: null,
    });
    expect(getImageMock).not.toHaveBeenCalled();

    expect(await resolveCatalogCover(sampleSvgMeta, getImageMock as never)).toEqual({
      src: '/_astro/diagram.hash.svg',
      srcSet: null,
      sizes: null,
      width: 640,
      height: 360,
    });
    expect(getImageMock).not.toHaveBeenCalled();

    expect(await resolveCatalogCover(sampleMeta, getImageMock as never, 800)).toEqual({
      src: '/_astro/cover-800.hash.webp',
      srcSet:
        '/_astro/cover-320.hash.webp 320w, /_astro/cover-480.hash.webp 480w, /_astro/cover-640.hash.webp 640w, /_astro/cover-800.hash.webp 800w',
      sizes: '(min-width: 1280px) 390px, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 94vw',
      width: 800,
      height: 533,
    });
    expect(getImageMock).toHaveBeenCalledTimes(4);
  });

  it('accepts root-relative public paths, src/assets paths, and https URLs while rejecting relative or unsafe image strings', () => {
    expect(externalOrPublicImageSchema.safeParse('/uploads/cover.webp').success).toBe(true);
    expect(externalOrPublicImageSchema.safeParse('src/assets/uploads/hero.png').success).toBe(true);
    expect(externalOrPublicImageSchema.safeParse('/src/assets/uploads/hero.png').success).toBe(true);
    expect(externalOrPublicImageSchema.safeParse('https://cdn.example.org/a.png').success).toBe(true);
    expect(externalOrPublicImageSchema.safeParse('src/assets/../secret.png').success).toBe(false);
    expect(externalOrPublicImageSchema.safeParse('//evil.example/a.png').success).toBe(false);
    expect(externalOrPublicImageSchema.safeParse('./missing.png').success).toBe(false);
    expect(externalOrPublicImageSchema.safeParse('javascript:alert(1)').success).toBe(false);

    expect(isValidSocialImagePath('/og-default.png')).toBe(true);
    expect(isValidSocialImagePath('src/assets/og-default.png')).toBe(true);
    expect(isValidSocialImagePath('src/assets/uploads/og-cover.jpg')).toBe(true);
    expect(isValidSocialImagePath('/src/assets/brand/logo.png')).toBe(true);
    expect(isValidSocialImagePath('//evil.example/og.png')).toBe(false);
    expect(isValidSocialImagePath('src/assets/../secret.png')).toBe(false);
  });

  it('resolves existing src/assets images and returns undefined for missing src/assets paths', async () => {
    const { normalizePosixAssetPath, resolveAssetImage } = await import('./assets');
    expect(normalizePosixAssetPath('/src/assets/uploads/../hero/hero-0.jpg')).toBe(
      '/src/assets/hero/hero-0.jpg'
    );

    const resolved = await resolveAssetImage('src/assets/hero/hero-0.jpg');
    expect(resolved).toBeTruthy();

    const resolvedOg = await resolveAssetImage('src/assets/og-default.png');
    expect(resolvedOg).toBeTruthy();

    const resolvedHomeContent = await resolveAssetImage('src/assets/content/pages/home/home.png');
    expect(resolvedHomeContent).toBeTruthy();

    const resolvedLeadingSlash = await resolveAssetImage('/src/assets/hero/hero-0.jpg');
    expect(resolvedLeadingSlash).toEqual(resolved);

    const resolvedRelative = await resolveAssetImage('./hero-0.jpg', 'src/assets/hero');
    expect(resolvedRelative).toEqual(resolved);

    expect(await resolveAssetImage('src/assets/does-not-exist.png')).toBeUndefined();
    expect(await resolveAssetImage('/uploads/static.webp')).toBe('/uploads/static.webp');
    expect(await resolveAssetImage('https://cdn.example.org/banner.jpg')).toBe(
      'https://cdn.example.org/banner.jpg'
    );
  });
});
