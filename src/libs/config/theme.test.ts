import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  BRAND_PRESET_KEYS,
  BRAND_SURFACE_KEYS,
  RADIUS_PRESET_TOKENS,
  buildBrandThemeCss,
  contrastRatio,
  oklchToRgb,
  parseHexRgb,
  pickContrastForeground,
  resolveBrandTheme,
  rgbToOklch,
  type BrandSurfaceKey,
  type BrandSurfaceOverrides,
  type BrandSurfacesInput,
} from './theme';
import {
  HEX_COLOR_RE,
  SAFE_LOCALE_RE,
  SAFE_KEY_RE,
  GA4_ID_RE,
  GTM_ID_RE,
  isValidPageSlug,
  isUnsafeProtocolHref,
} from '../../../scripts/lib/schema-rules.mjs';

function parseOklchString(str: string) {
  const m = str.match(/^oklch\(([0-9.]+)%\s+([0-9.]+)\s+([0-9.]+)\)$/);
  if (!m) throw new Error(`Invalid oklch string: ${str}`);
  return { l: Number(m[1]) / 100, c: Number(m[2]), h: Number(m[3]) };
}

describe('src/libs/config/theme.ts', () => {
  it('round-trips sRGB through OKLCH with high accuracy', () => {
    const samples: [number, number, number][] = [
      [67, 56, 202],
      [4, 120, 87],
      [190, 18, 60],
      [15, 23, 42],
      [250, 204, 21],
    ];
    for (const rgb of samples) {
      const roundTripped = oklchToRgb(rgbToOklch(rgb));
      expect(Math.abs(roundTripped[0] - rgb[0])).toBeLessThanOrEqual(2);
      expect(Math.abs(roundTripped[1] - rgb[1])).toBeLessThanOrEqual(2);
      expect(Math.abs(roundTripped[2] - rgb[2])).toBeLessThanOrEqual(2);
    }
  });

  it('picks high-contrast foreground ink (>= 4.5:1 WCAG AA) across presets and extreme colors', () => {
    const testColors = ['#facc15', '#0f172a', '#ec4899', '#10b981', '#ffffff', '#000000'];
    for (const hex of testColors) {
      const rgb = parseHexRgb(hex)!;
      const bgOklch = rgbToOklch(rgb);
      const fgOklch = parseOklchString(pickContrastForeground(bgOklch));
      const ratio = contrastRatio(rgb, oklchToRgb(fgOklch));
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }

    for (const preset of BRAND_PRESET_KEYS) {
      const resolved = resolveBrandTheme({
        preset,
        themeColor: '#4338ca',
      });
      if (!resolved.isCustomPalette) continue;
      for (const modeVars of [resolved.light, resolved.dark]) {
        const pairs: [string, string][] = [
          ['--theme-primary', '--theme-primary-fg'],
          ['--theme-secondary', '--theme-secondary-fg'],
          ['--theme-accent', '--theme-accent-fg'],
        ];
        for (const [bgKey, fgKey] of pairs) {
          const bgRgb = oklchToRgb(parseOklchString(modeVars[bgKey]));
          const fgRgb = oklchToRgb(parseOklchString(modeVars[fgKey]));
          expect(contrastRatio(bgRgb, fgRgb)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('emits empty CSS when using the default indigo preset and no locale overrides', () => {
    const css = buildBrandThemeCss(
      {
        preset: 'indigo',
        themeColor: '#4338ca',
      },
      {}
    );
    expect(css).toBe('');
  });

  it('emits light, dark, and per-locale :lang() typography rules in @layer base', () => {
    const css = buildBrandThemeCss(
      {
        preset: 'emerald',
        themeColor: '#047857',
      },
      {
        en: {
          dir: 'ltr',
          htmlLang: 'en',
          typography: { bodyPreset: 'editorial', letterSpacing: 'natural', lineHeight: 1.65 },
        },
        de: {
          dir: 'ltr',
          htmlLang: 'de',
          typography: { bodyPreset: 'outfit', italic: true, opsz: true, letterSpacing: 'natural', lineHeight: 1.6 },
        },
        ar: {
          dir: 'rtl',
          htmlLang: 'ar-SA',
          typography: { bodyPreset: 'noto-arabic', letterSpacing: 'zero', lineHeight: 1.8 },
        },
      }
    );
    expect(css).toContain(':root{');
    expect(css).toContain(':root[data-theme="dark"]{');
    expect(css).toContain('--theme-primary:');
    expect(css).toContain('--theme-primary-fg:');
    expect(css).toContain('@layer base{');
    expect(css).toContain(':where(:lang(en)){');
    expect(css).toContain('Fraunces Variable');
    expect(css).toContain(':where(:lang(de)){');
    expect(css).toContain('--locale-tracking-display:normal');
    expect(css).toContain(':where(:lang(ar)){');
    expect(css).toContain(':where(:lang(ar-SA)){');
    expect(css).toContain('Noto Sans Arabic');
    expect(css).toContain('--locale-tracking-display:0');
    expect(css).toContain('letter-spacing:0');
  });

  it('supports commercial Persian RTL font presets (IRANSansX, Yekan Bakh, Peyda) with Vazirmatn fallback', () => {
    for (const preset of ['iransans', 'yekan-bakh', 'peyda'] as const) {
      const css = buildBrandThemeCss(
        {
          preset: 'indigo',
          themeColor: '#4338ca',
        },
        {
          fa: {
            dir: 'rtl',
            htmlLang: 'fa',
            typography: { bodyPreset: preset, letterSpacing: 'zero', lineHeight: 1.75 },
          },
        }
      );
      expect(css).toContain(':where(:lang(fa)){');
      expect(css).toContain('--locale-font-sans:');
      expect(css).toContain('Vazirmatn Variable');
      expect(css).toContain('letter-spacing:0');
    }
  });

  it('exposes consistent SSOT schema-rules validators for CLI scripts and runtime Zod schemas', () => {
    expect(HEX_COLOR_RE.test('#4338ca')).toBe(true);
    expect(HEX_COLOR_RE.test('#fff')).toBe(false);
    expect(SAFE_LOCALE_RE.test('fa-IR')).toBe(true);
    expect(SAFE_LOCALE_RE.test('en_US')).toBe(false);

    expect(isValidPageSlug('خدمات/ما')).toBe(true);
    expect(isValidPageSlug('/leading-slash')).toBe(false);
    expect(isValidPageSlug('a/../b')).toBe(false);

    expect(SAFE_KEY_RE.test('gallery-2026')).toBe(true);
    expect(SAFE_KEY_RE.test('../escape')).toBe(false);

    expect(isUnsafeProtocolHref('/about/')).toBe(false);
    expect(isUnsafeProtocolHref('https://example.com')).toBe(false);
    expect(isUnsafeProtocolHref('javascript:alert(1)')).toBe(true);

    expect(GA4_ID_RE.test('G-ABCD1234EF')).toBe(true);
    expect(GA4_ID_RE.test('UA-1234-1')).toBe(false);
    expect(GTM_ID_RE.test('GTM-AB12CD3')).toBe(true);
    expect(GTM_ID_RE.test('GTM-1')).toBe(false);
  });

  it('supports brand.radiusPreset, brand.strictBrandColor, and brand.surfaces overrides', () => {
    const softCss = buildBrandThemeCss({
      preset: 'indigo',
      themeColor: '#4338ca',
      radiusPreset: 'soft',
    });
    expect(softCss).toContain('--theme-radius-control:0.75rem');
    expect(softCss).toContain('--theme-radius-header:1rem');
    expect(softCss).toContain('--theme-radius-card:0.75rem');

    const sharpCss = buildBrandThemeCss({
      preset: 'indigo',
      themeColor: '#4338ca',
      radiusPreset: 'sharp',
    });
    expect(sharpCss).toContain('--theme-radius-control:0.25rem');
    expect(sharpCss).toContain('--theme-radius-chip:0.25rem');

    const brightBrand = '#facc15';
    const expectedOklch = rgbToOklch(parseHexRgb(brightBrand)!);
    const strictResolved = resolveBrandTheme({
      preset: 'indigo',
      themeColor: '#4338ca',
      primaryColor: brightBrand,
      strictBrandColor: true,
    });
    const strictPrimary = parseOklchString(strictResolved.light['--theme-primary']);
    expect(strictPrimary.l).toBeCloseTo(expectedOklch.l, 2);
    const strictFgRgb = oklchToRgb(parseOklchString(strictResolved.light['--theme-primary-fg']));
    expect(contrastRatio(oklchToRgb(strictPrimary), strictFgRgb)).toBeGreaterThanOrEqual(4.5);

    const surfaceKey: BrandSurfaceKey = 'heroBase';
    const sampleOverrides: BrandSurfaceOverrides = { [surfaceKey]: '#050507' };
    const sampleSurfaces: BrandSurfacesInput = {
      light: { bg: '#fafaf9', surface: '#ffffff', border: '#e7e5e4' },
      dark: { bg: '#09090b', surface: '#18181b', fg: '#fafafa', ...sampleOverrides },
    };
    expect(BRAND_SURFACE_KEYS).toContain('heroBase');
    expect(Object.keys(RADIUS_PRESET_TOKENS.soft)).toEqual(
      Object.keys(RADIUS_PRESET_TOKENS.sharp)
    );

    const surfaceCss = buildBrandThemeCss({
      preset: 'indigo',
      themeColor: '#4338ca',
      surfaces: sampleSurfaces,
    });
    expect(surfaceCss).toContain('--theme-bg:');
    expect(surfaceCss).toContain('--theme-surface:');
    expect(surfaceCss).toContain('--theme-glass:');
    expect(surfaceCss).toContain('--theme-border:');
    expect(surfaceCss).toContain('--theme-fg:');
    expect(surfaceCss).toContain('--theme-hero-base:');

    const previewSrc = fs.readFileSync(
      path.resolve(import.meta.dirname, '../../components/core/DevThemePreview.astro'),
      'utf-8'
    );
    expect(previewSrc).toContain('data-initial-strict');
    expect(previewSrc).toContain('data-initial-accent');
    expect(previewSrc).toContain('data-initial-surfaces');
    expect(previewSrc).toContain('data-dev-strict-checkbox');
  });
});

