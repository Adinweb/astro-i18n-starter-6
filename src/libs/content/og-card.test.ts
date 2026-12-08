import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import sharp from 'sharp';
import { describe, it, expect } from 'vitest';
import {
  buildOgRouteKey,
  escapeXml,
  extractFontFamilyNames,
  getBrandedOgHref,
  loadDeterministicOgFonts,
  measureVisualWidth,
  needsSystemFontFallback,
  renderBrandedOgPng,
  renderBrandedOgSvg,
  resolveCustomOgFontFile,
  wrapTextLines,
} from './og-card';
import { buildFaqSchema } from './faq';
import { resolveFontsourceOgWoff2Files } from '../../../scripts/lib/brand-fonts.mjs';

describe('src/libs/content/og-card.ts & faq.ts', () => {
  it('builds deterministic ASCII route keys and /og/*.png hrefs', () => {
    const key = buildOgRouteKey('page', { group: 'about', locale: 'fa' });
    expect(key).toBe('pages/about/fa');
    expect(getBrandedOgHref(key)).toBe('/og/pages/about/fa.png');
    expect(buildOgRouteKey('blog-index', { locale: 'en', page: 2 })).toBe('blog/index-en-p2');
    expect(
      buildOgRouteKey('collection-entry', { contentType: 'projects', group: 'atlas', locale: 'en' })
    ).toBe('projects/atlas/en');
  });

  it('escapes XML special characters and strips ASCII control characters', () => {
    expect(escapeXml('<script attr="x">&\'test\u0007')).toBe(
      '&lt;script attr=&quot;x&quot;&gt;&amp;&apos;test'
    );
  });

  it('wraps long headlines cleanly within maxLines with ellipsis overflow', () => {
    const lines = wrapTextLines(
      'Production-grade multi-lingual Astro starter architecture with native RTL and LTR support',
      24,
      3
    );
    expect(lines).toHaveLength(3);
    expect(lines.every((line) => line.length <= 25)).toBe(true);
    expect(lines[2].endsWith('…')).toBe(true);
  });

  it('renders LTR SVG with start anchoring, RTL SVG with end anchoring, and optional logo badge', () => {
    const ltrSvg = renderBrandedOgSvg({
      routeKey: 'pages/home/en',
      title: 'Fast Client <Starter> & Kit',
      subtitle: 'Zero runtime bloat.',
      kicker: 'Overview',
      locale: 'en',
    });
    expect(ltrSvg).toContain('text-anchor="start"');
    expect(ltrSvg).toContain('&lt;Starter&gt; &amp;');
    expect(ltrSvg).toContain('>Kit</tspan>');
    expect(ltrSvg).toContain('Plus Jakarta Sans');
    expect(ltrSvg).not.toContain('<script>');

    const rtlSvg = renderBrandedOgSvg(
      {
        routeKey: 'pages/home/fa',
        title: 'معماری سریع برای وب‌سایت‌های مدرن',
        subtitle: 'پشتیبانی کامل از فارسی و راست‌به‌چپ',
        kicker: 'معرفی',
        locale: 'fa',
      },
      { logoDataUri: 'data:image/png;base64,iVBORw0KGgo=' }
    );
    expect(rtlSvg).toContain('text-anchor="end"');
    expect(rtlSvg).toContain('direction="rtl"');
    expect(rtlSvg).toContain('unicode-bidi="embed"');
    expect(rtlSvg).toContain('Vazirmatn');
    expect(rtlSvg).toContain('<image href="data:image/png;base64,iVBORw0KGgo="');
  });

  it('loads bundled Vazirmatn/Jakarta TTF font buffers and rasterizes both LTR and RTL Persian 1200x630 PNGs', async () => {
    const fonts = await loadDeterministicOgFonts();
    expect(fonts.length).toBeGreaterThanOrEqual(2);

    const pngEn = await renderBrandedOgPng({
      routeKey: 'blog/first-post/en',
      title: 'Shipping Multilingual Sites in Hours',
      subtitle: 'SSOT configuration, RTL parity, and automated OG generation.',
      kicker: 'Journal',
      locale: 'en',
    });
    expect(pngEn.length).toBeGreaterThan(1024);
    expect(pngEn.toString('ascii', 1, 4)).toBe('PNG');
    expect(pngEn.readUInt32BE(16)).toBe(1200);
    expect(pngEn.readUInt32BE(20)).toBe(630);

    const tinyLogo = await sharp({
      create: { width: 24, height: 24, channels: 4, background: { r: 245, g: 158, b: 11, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const pngFa = await renderBrandedOgPng(
      {
        routeKey: 'pages/home/fa',
        title: 'معماری سریع برای وب‌سایت‌های دو‌زبانه',
        subtitle: 'تولید تصویر اجتماعی قطعی با فونت وزیرمتن',
        kicker: 'مقاله',
        locale: 'fa',
      },
      { logoDataUri: `data:image/png;base64,${tinyLogo.toString('base64')}` }
    );
    expect(pngFa.length).toBeGreaterThan(1024);
    expect(pngFa.readUInt32BE(16)).toBe(1200);
    expect(pngFa.readUInt32BE(20)).toBe(630);
    expect(pngFa.equals(pngEn)).toBe(false);

    // Ensure embedded Persian copy actually draws bright glyphs near the RTL start edge (right side)
    const { data, info } = await sharp(pngFa).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let rightSideBrightPixels = 0;
    for (let y = 180; y < 380; y += 1) {
      for (let x = 700; x < 1120; x += 1) {
        const idx = (y * info.width + x) * info.channels;
        if (data[idx] > 210 && data[idx + 1] > 210 && data[idx + 2] > 210) {
          rightSideBrightPixels += 1;
        }
      }
    }
    expect(rightSideBrightPixels).toBeGreaterThan(150);
  });

  it('supports per-locale typography preset overrides in SVG and rasterized PNGs', async () => {
    const editorialSvg = renderBrandedOgSvg(
      {
        routeKey: 'pages/about/en',
        title: 'Custom Typography Preset',
        subtitle: 'Matches brand font selection.',
        locale: 'en',
      },
      {
        brand: { themeColor: '#10b981', preset: 'emerald' },
        typography: { bodyPreset: 'editorial' },
      }
    );
    expect(editorialSvg).toContain('Fraunces');

    const notoRtlSvg = renderBrandedOgSvg(
      {
        routeKey: 'pages/about/fa',
        title: 'تایپوگرافی اختصاصی فارسی',
        subtitle: 'هماهنگ با فونت برند.',
        locale: 'fa',
      },
      {
        brand: { themeColor: '#10b981', preset: 'emerald' },
        typography: { bodyPreset: 'noto-arabic' },
      }
    );
    expect(notoRtlSvg).toContain('Noto Sans Arabic');

    const presetFonts = await loadDeterministicOgFonts({
      locale: 'en',
      typography: { bodyPreset: 'outfit' },
    });
    expect(presetFonts.length).toBeGreaterThanOrEqual(1);

    const pngPreset = await renderBrandedOgPng(
      {
        routeKey: 'pages/pricing/en',
        title: 'Outfit Branded Card',
        locale: 'en',
      },
      {
        brand: { themeColor: '#4f46e5', preset: 'indigo' },
        typography: { bodyPreset: 'outfit' },
      }
    );
    expect(pngPreset.readUInt32BE(16)).toBe(1200);
    expect(pngPreset.readUInt32BE(20)).toBe(630);
  });

  it('reuses cached PNG bytes cleanly across repeated renders', async () => {
    const ctx = {
      routeKey: 'pages/cache-test/en',
      title: 'Deterministic Cache Verification',
      subtitle: 'Reuses SHA-256 fingerprint buffer cleanly.',
      locale: 'en' as const,
    };
    const first = await renderBrandedOgPng(ctx, { cache: true });
    const second = await renderBrandedOgPng(ctx, { cache: true });
    expect(first.equals(second)).toBe(true);
    expect(second.readUInt32BE(16)).toBe(1200);
  });

  it('builds valid Schema.org FAQPage JSON-LD', () => {
    const schema = buildFaqSchema([
      { question: 'How fast is the build?', answer: 'Static HTML ships in milliseconds.' },
    ]);
    expect(schema['@type']).toBe('FAQPage');
    expect(Array.isArray(schema.mainEntity)).toBe(true);
    expect((schema.mainEntity as Array<{ name: string }>)[0].name).toBe('How fast is the build?');
  });

  it('wraps CJK headlines using visual width so unbroken strings fit inside maxChars', () => {
    const cjkTitle = '日本語のテストタイトルがとても長い場合の折り返し処理を確認する';
    const lines = wrapTextLines(cjkTitle, 26, 3);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(lines.every((line) => measureVisualWidth(line) <= 27)).toBe(true);
  });

  it('triggers system font fallback only when text contains glyphs outside bundled Latin/Arabic fonts', () => {
    expect(needsSystemFontFallback('Multilingual Astro Starter — Fast & Clean')).toBe(false);
    expect(needsSystemFontFallback('معماری سریع برای وب‌سایت‌های دو‌زبانه، «تست»')).toBe(false);
    expect(needsSystemFontFallback('日本語タイトル')).toBe(true);
    expect(needsSystemFontFallback('Привет мир')).toBe(true);
    expect(needsSystemFontFallback('שלום עולם')).toBe(true);
    expect(needsSystemFontFallback('Fast 🚀 Launch')).toBe(true);
  });

  it('extracts OpenType family names, enforces path confinement, and rasterizes OG PNGs with custom client fonts', async () => {
    const require = createRequire(import.meta.url);
    const decompress = require('wawoff2/decompress') as (input: Buffer) => Promise<Uint8Array>;
    const woff2Rel = 'node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2';
    const latinWoff2Rel = 'node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2';

    const tmpFontDir = path.join(process.cwd(), '.astro', 'tmp-og-font-test');
    fs.mkdirSync(tmpFontDir, { recursive: true });
    const ttfRel = '.astro/tmp-og-font-test/client-rtl.ttf';
    const woff2CopyRel = '.astro/tmp-og-font-test/client-latin.woff2';

    try {
      const ttfBuf = Buffer.from(await decompress(fs.readFileSync(path.join(process.cwd(), woff2Rel))));
      fs.writeFileSync(path.join(process.cwd(), ttfRel), ttfBuf);
      fs.copyFileSync(path.join(process.cwd(), latinWoff2Rel), path.join(process.cwd(), woff2CopyRel));

      const families = extractFontFamilyNames(ttfBuf);
      expect(families.some((name) => /Vazirmatn/i.test(name))).toBe(true);

      // Path confinement rejects traversal outside rootDir and remote URLs
      expect(resolveCustomOgFontFile('../../etc/passwd')).toBeNull();
      expect(resolveCustomOgFontFile('https://evil.example/font.ttf')).toBeNull();
      expect(resolveCustomOgFontFile(ttfRel)).toBe(path.join(process.cwd(), ttfRel));
      expect(resolveCustomOgFontFile(woff2CopyRel)).toBe(path.join(process.cwd(), woff2CopyRel));

      const svg = renderBrandedOgSvg(
        {
          routeKey: 'pages/custom-font/fa',
          title: 'تایپوگرافی اختصاصی برند',
          locale: 'fa',
        },
        {
          brand: {
            themeColor: '#4f46e5',
          },
          typography: {
            bodyPreset: 'vazirmatn',
            ogFontPath: ttfRel,
          },
        }
      );
      expect(svg).toMatch(/font-family="[^"]*Vazirmatn/);

      const loadedCustomFonts = await loadDeterministicOgFonts({
        locale: 'fa',
        brand: { ogFontPath: woff2CopyRel },
        typography: { bodyPreset: 'vazirmatn', ogFontPath: ttfRel },
      });
      expect(loadedCustomFonts.length).toBeGreaterThanOrEqual(2);

      const png = await renderBrandedOgPng(
        {
          routeKey: 'pages/custom-font/fa',
          title: 'فونت اختصاصی در کارت اجتماعی',
          locale: 'fa',
        },
        {
          cache: false,
          brand: {
            themeColor: '#4f46e5',
            ogFontPath: woff2CopyRel,
          },
          typography: {
            bodyPreset: 'vazirmatn',
            ogFontPath: ttfRel,
          },
        }
      );
      expect(png.readUInt32BE(16)).toBe(1200);
      expect(png.readUInt32BE(20)).toBe(630);
    } finally {
      fs.rmSync(tmpFontDir, { recursive: true, force: true });
    }
  });

  it('uses context.siteName when provided and derives Fontsource OG font paths dynamically', () => {
    const svg = renderBrandedOgSvg({
      routeKey: 'pages/home/fa',
      title: 'صفحه اصلی',
      kicker: 'نام فارسی سایت',
      siteName: 'نام فارسی سایت',
      locale: 'fa',
    });
    expect(svg).toContain('>نام فارسی سایت</text>');

    expect(resolveFontsourceOgWoff2Files('@fontsource-variable/manrope')).toEqual([
      'node_modules/@fontsource-variable/manrope/files/manrope-arabic-wght-normal.woff2',
      'node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',
      'node_modules/@fontsource-variable/manrope/files/manrope-latin-ext-wght-normal.woff2',
    ]);
    expect(resolveFontsourceOgWoff2Files('@fontsource-variable/fraunces', 'latin')).toContain(
      'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-ext-opsz-normal.woff2'
    );
    expect(resolveFontsourceOgWoff2Files('system')).toEqual([]);
  });
});

