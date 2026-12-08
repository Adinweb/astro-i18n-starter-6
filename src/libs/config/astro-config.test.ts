import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import astroConfig from '../../../astro.config.mjs';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

type AliasMap = Record<string, string>;
type ViteConfig = { vite?: { resolve?: { alias?: AliasMap } } };

const alias = (astroConfig as ViteConfig).vite?.resolve?.alias ?? {};

/**
 * `astro:transitions` is a virtual module, so the import it carries —
 * `astro/components/ClientRouter.astro` — is resolved with a virtual importer
 * that has no directory of its own. Vite then has to look the `astro` package
 * up to apply its `exports` map. When that lookup comes up empty the bare
 * specifier survives the SSR import analysis and Node's native ESM loader is
 * asked to import a `.astro` file, which it refuses:
 * `TypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".astro"`.
 *
 * The alias in `astro.config.mjs` replaces that package lookup with a plain
 * file resolution. These tests pin the two things it must keep true.
 */
describe('astro.config.mjs — the astro/components alias', () => {
  it('maps astro/components to an absolute path', () => {
    const target = alias['astro/components'];
    expect(target).toBeDefined();
    expect(path.isAbsolute(target)).toBe(true);
  });

  it('points at the directory that really holds ClientRouter.astro', () => {
    const target = alias['astro/components'];
    expect(target).toBeDefined();
    expect(fs.existsSync(path.join(target, 'ClientRouter.astro'))).toBe(true);
  });

  it('resolves to the very file the package exports map resolves to', () => {
    const target = alias['astro/components'];
    expect(target).toBeDefined();
    // The alias is a shortcut, not a redirect: it must land on the same file
    // the package's own resolution would have produced.
    expect(path.join(target, 'ClientRouter.astro')).toBe(
      require.resolve('astro/components/ClientRouter.astro')
    );
  });

  it('uses trailingSlash: "ignore" so slash-less unknown URLs render custom 404.astro', () => {
    expect((astroConfig as { trailingSlash?: string }).trailingSlash).toBe('ignore');
  });
});

import presets from './theme-presets.json';
import { resolveLocaleFontPackages } from '../../../scripts/lib/brand-fonts.mjs';

describe('resolveLocaleFontPackages — selective per-locale font bundle loading', () => {
  it('loads only the active locale font presets in production build mode', () => {
    expect(
      resolveLocaleFontPackages(
        presets,
        {
          locales: ['en', 'fa'],
          metadata: {
            en: { dir: 'ltr', typography: { bodyPreset: 'system', italic: false, opsz: false } },
            fa: { dir: 'rtl', typography: { bodyPreset: 'vazirmatn', italic: false, opsz: false } },
          },
        },
        false
      )
    ).toEqual(['@fontsource-variable/vazirmatn']);

    expect(
      resolveLocaleFontPackages(
        presets,
        {
          locales: ['de', 'ar'],
          metadata: {
            de: {
              dir: 'ltr',
              typography: { bodyPreset: 'manrope', displayPreset: 'outfit', italic: false, opsz: false },
            },
            ar: { dir: 'rtl', typography: { bodyPreset: 'noto-arabic', italic: false, opsz: false } },
          },
        },
        false
      )
    ).toEqual([
      '@fontsource-variable/manrope',
      '@fontsource-variable/outfit',
      '@fontsource-variable/dm-sans',
      '@fontsource-variable/noto-sans-arabic',
    ]);
  });

  it('loads all font packages in dev mode so DevThemePreview works instantaneously', () => {
    const devPackages = resolveLocaleFontPackages(
      presets,
      {
        locales: ['en', 'fa'],
        metadata: {
          en: { dir: 'ltr', typography: { bodyPreset: 'system' } },
          fa: { dir: 'rtl', typography: { bodyPreset: 'vazirmatn' } },
        },
      },
      true
    );
    expect(devPackages.length).toBeGreaterThanOrEqual(7);
    expect(devPackages).toContain('@fontsource-variable/fraunces');
    expect(devPackages).toContain('@fontsource-variable/noto-sans-arabic');
  });

  it('configures bunfig.toml with hoisted linker and gates dev font preloading behind DEV_ALL_FONTS + lazy loaders', () => {
    const bunfig = fs.readFileSync(path.join(rootDir, 'bunfig.toml'), 'utf-8');
    const astroCfgSrc = fs.readFileSync(path.join(rootDir, 'astro.config.mjs'), 'utf-8');
    const devPreviewSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/core/DevThemePreview.astro'),
      'utf-8'
    );

    expect(bunfig).toMatch(/linker\s*=\s*"hoisted"/);
    expect(astroCfgSrc).toContain('DEV_ALL_FONTS');
    expect(astroCfgSrc).toContain('virtual:brand-font-loaders');
    expect(devPreviewSrc).toContain("from 'virtual:brand-font-loaders'");
  });

  it('auto-selects latin-ext/opsz/italic profiles for European languages and zero-tracking Noto Arabic for Arabic', async () => {
    const {
      resolveDefaultLocaleTypography,
      resolveLocaleFontPreloadFiles,
    } = await import('../../../scripts/lib/brand-fonts.mjs');

    expect(resolveDefaultLocaleTypography('de', 'ltr')).toMatchObject({
      bodyPreset: 'outfit',
      italic: true,
      opsz: true,
      letterSpacing: 'natural',
    });
    expect(resolveDefaultLocaleTypography('fr', 'ltr')).toMatchObject({
      bodyPreset: 'outfit',
      italic: true,
      opsz: true,
    });
    expect(resolveDefaultLocaleTypography('ar', 'rtl')).toMatchObject({
      bodyPreset: 'noto-arabic',
      lineHeight: 1.8,
      letterSpacing: 'zero',
    });

    const packages = resolveLocaleFontPackages(
      presets,
      {
        locales: ['de', 'fr', 'ar'],
        metadata: {
          de: { dir: 'ltr', typography: resolveDefaultLocaleTypography('de', 'ltr') },
          fr: { dir: 'ltr', typography: resolveDefaultLocaleTypography('fr', 'ltr') },
          ar: { dir: 'rtl', typography: resolveDefaultLocaleTypography('ar', 'rtl') },
        },
      },
      false
    );
    expect(packages).toContain('@fontsource-variable/dm-sans/opsz.css');
    expect(packages).toContain('@fontsource-variable/dm-sans/opsz-italic.css');
    expect(packages).toContain('@fontsource-variable/noto-sans-arabic');
    expect(packages).not.toContain('@fontsource-variable/vazirmatn');

    const preloads = resolveLocaleFontPreloadFiles(
      [
        'outfit-latin-wght-normal.abc.woff2',
        'dm-sans-latin-opsz-normal.def.woff2',
        'noto-sans-arabic-arabic-wght-normal.ghi.woff2',
      ],
      presets,
      {
        locales: ['de', 'fr', 'ar'],
        metadata: {
          de: { dir: 'ltr', typography: resolveDefaultLocaleTypography('de', 'ltr') },
          fr: { dir: 'ltr', typography: resolveDefaultLocaleTypography('fr', 'ltr') },
          ar: { dir: 'rtl', typography: resolveDefaultLocaleTypography('ar', 'rtl') },
        },
      }
    );
    expect(preloads.ar).toEqual(['noto-sans-arabic-arabic-wght-normal.ghi.woff2']);
    expect(preloads.de).toEqual([
      'outfit-latin-wght-normal.abc.woff2',
      'dm-sans-latin-opsz-normal.def.woff2',
    ]);
  });
});

