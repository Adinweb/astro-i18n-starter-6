import fs from 'node:fs';
import path from 'node:path';

/**
 * Resolves script-appropriate default per-locale typography configuration when
 * adding a new locale or falling back from incomplete metadata.
 *
 * @param {string} locale
 * @param {'ltr' | 'rtl'} [dir='ltr']
 * @returns {{
 *   bodyPreset: string;
 *   displayPreset?: string;
 *   weights: number[];
 *   italic: boolean;
 *   opsz: boolean;
 *   lineHeight: number;
 *   letterSpacing: 'zero' | 'natural';
 * }}
 */
export function resolveDefaultLocaleTypography(locale, dir = 'ltr') {
  const base = String(locale || '')
    .split(/[-_]/)[0]
    .toLowerCase();

  if (base === 'fa' || base === 'prs') {
    return {
      bodyPreset: 'vazirmatn',
      weights: [400, 500, 600, 700, 800],
      italic: false,
      opsz: false,
      lineHeight: 1.75,
      letterSpacing: 'zero',
    };
  }

  if (['ar', 'ur', 'ps', 'ckb', 'sd', 'ug'].includes(base)) {
    return {
      bodyPreset: 'noto-arabic',
      weights: [400, 500, 600, 700],
      italic: false,
      opsz: false,
      lineHeight: 1.8,
      letterSpacing: 'zero',
    };
  }

  if (dir === 'rtl' || ['he', 'iw', 'yi', 'dv'].includes(base)) {
    return {
      bodyPreset: 'system',
      weights: [400, 500, 600, 700],
      italic: false,
      opsz: false,
      lineHeight: 1.7,
      letterSpacing: 'natural',
    };
  }

  if (
    [
      'de',
      'fr',
      'es',
      'it',
      'nl',
      'pt',
      'pl',
      'cs',
      'sk',
      'ro',
      'hu',
      'tr',
      'sv',
      'da',
      'nb',
      'no',
      'fi',
      'hr',
      'sl',
      'et',
      'lv',
      'lt',
      'is',
      'ca',
      'eu',
      'gl',
    ].includes(base)
  ) {
    return {
      bodyPreset: 'outfit',
      weights: [400, 500, 600, 700],
      italic: true,
      opsz: true,
      lineHeight: 1.6,
      letterSpacing: 'natural',
    };
  }

  return {
    bodyPreset: 'system',
    weights: [400, 500, 600, 700],
    italic: true,
    opsz: false,
    lineHeight: 1.6,
    letterSpacing: 'natural',
  };
}

/**
 * Resolves the effective normalized typography object for one locale entry.
 *
 * @param {string} locale
 * @param {{ dir?: 'ltr' | 'rtl'; typography?: Record<string, any> } | undefined} meta
 * @param {{ typographyPresets?: Record<string, any> }} presets
 */
export function normalizeLocaleTypography(locale, meta, presets) {
  const dir = meta?.dir === 'rtl' ? 'rtl' : 'ltr';
  const fallback = resolveDefaultLocaleTypography(locale, dir);
  const raw = meta?.typography && typeof meta.typography === 'object' ? meta.typography : {};
  const map = presets?.typographyPresets ?? {};

  const bodyPreset =
    typeof raw.bodyPreset === 'string' && raw.bodyPreset in map
      ? raw.bodyPreset
      : fallback.bodyPreset;
  const displayPreset =
    typeof raw.displayPreset === 'string' && raw.displayPreset in map
      ? raw.displayPreset
      : bodyPreset;

  const bodySpec = map[bodyPreset] ?? map.system ?? {};
  const displaySpec = map[displayPreset] ?? bodySpec;

  const weights =
    Array.isArray(raw.weights) && raw.weights.length > 0
      ? raw.weights.filter((w) => Number.isInteger(w) && w >= 100 && w <= 900)
      : [...(bodySpec.defaultWeights ?? fallback.weights)];

  const italic =
    typeof raw.italic === 'boolean'
      ? raw.italic
      : Boolean(bodySpec.supportsItalic || displaySpec.supportsItalic);
  const opsz =
    typeof raw.opsz === 'boolean'
      ? raw.opsz
      : Boolean(bodySpec.supportsOpsz || displaySpec.supportsOpsz);
  const lineHeight =
    typeof raw.lineHeight === 'number' && Number.isFinite(raw.lineHeight) && raw.lineHeight > 0.8
      ? raw.lineHeight
      : typeof bodySpec.recommendedLineHeight === 'number'
        ? bodySpec.recommendedLineHeight
        : fallback.lineHeight;
  const letterSpacing =
    raw.letterSpacing === 'zero' || raw.letterSpacing === 'natural'
      ? raw.letterSpacing
      : bodySpec.defaultLetterSpacing === 'zero' || bodySpec.defaultLetterSpacing === 'natural'
        ? bodySpec.defaultLetterSpacing
        : fallback.letterSpacing;

  const ogFontPath =
    typeof raw.ogFontPath === 'string' && raw.ogFontPath.trim() ? raw.ogFontPath.trim() : undefined;

  return {
    bodyPreset,
    displayPreset,
    bodySpec,
    displaySpec,
    weights,
    italic,
    opsz,
    lineHeight,
    letterSpacing,
    ...(ogFontPath ? { ogFontPath } : {}),
  };
}

/**
 * Expands a typography preset's base, italic, and opsz CSS entrypoints into
 * `@fontsource-variable/*` module specifiers based on locale options.
 *
 * @param {{ packages?: string[]; italicPackages?: string[]; opszPackages?: string[] } | undefined} spec
 * @param {{ italic?: boolean; opsz?: boolean }} [opts]
 * @returns {string[]}
 */
function expandPresetPackages(spec, opts = {}) {
  if (!spec) return [];
  const imports = new Set();
  for (const pkg of spec.packages ?? []) imports.add(pkg);
  if (opts.opsz && Array.isArray(spec.opszPackages) && spec.opszPackages.length > 0) {
    for (const pkg of spec.opszPackages) {
      if (!opts.italic && pkg.endsWith('-italic.css')) continue;
      imports.add(pkg);
    }
  } else if (opts.italic && Array.isArray(spec.italicPackages)) {
    for (const pkg of spec.italicPackages) imports.add(pkg);
  }
  return [...imports];
}

/**
 * Resolves the `@fontsource-variable/*` CSS imports required for the active locales
 * in `client/locales.json` (or all presets in `includeAll` dev mode).
 *
 * @param {{ typographyPresets?: Record<string, any> }} presets
 * @param {{ locales?: string[]; metadata?: Record<string, any> } | undefined} localeConfig
 * @param {boolean} [includeAll=false]
 * @returns {string[]}
 */
export function resolveLocaleFontPackages(presets, localeConfig, includeAll = false) {
  const packages = new Set();
  const map = presets?.typographyPresets ?? {};

  if (includeAll) {
    for (const spec of Object.values(map)) {
      for (const pkg of spec?.packages ?? []) packages.add(pkg);
      for (const pkg of spec?.italicPackages ?? []) packages.add(pkg);
      for (const pkg of spec?.opszPackages ?? []) packages.add(pkg);
    }
    return [...packages];
  }

  const activeLocales = Array.isArray(localeConfig?.locales) ? localeConfig.locales : [];
  for (const loc of activeLocales) {
    const meta = localeConfig?.metadata?.[loc];
    const resolved = normalizeLocaleTypography(loc, meta, presets);
    for (const pkg of expandPresetPackages(resolved.bodySpec, {
      italic: resolved.italic,
      opsz: resolved.opsz,
    })) {
      packages.add(pkg);
    }
    if (resolved.displayPreset !== resolved.bodyPreset) {
      for (const pkg of expandPresetPackages(resolved.displaySpec, {
        italic: resolved.italic,
        opsz: resolved.opsz,
      })) {
        packages.add(pkg);
      }
    }
  }

  return [...packages];
}

/**
 * Extracts `@fontsource-variable/<slug>` package base name from either a package
 * specifier or a CSS subpath like `@fontsource-variable/fraunces/wght-italic.css`.
 *
 * @param {string} pkg
 * @returns {{ basePkg: string; slug: string } | null}
 */
function parseFontsourcePackage(pkg) {
  if (typeof pkg !== 'string' || !pkg.startsWith('@fontsource-variable/')) return null;
  const parts = pkg.split('/');
  if (parts.length < 2 || !parts[1]) return null;
  return {
    basePkg: `${parts[0]}/${parts[1]}`,
    slug: parts[1],
  };
}

/**
 * Derives expected `@fontsource-variable/*` variable `.woff2` asset paths inside
 * `node_modules/` dynamically for OG rendering.
 *
 * @param {string} pkg
 * @param {'auto' | 'arabic' | 'latin'} [script='auto']
 * @returns {string[]}
 */
export function resolveFontsourceOgWoff2Files(pkg, script = 'auto') {
  const parsed = parseFontsourcePackage(pkg);
  if (!parsed) return [];
  const { basePkg, slug } = parsed;
  const arabic = `node_modules/${basePkg}/files/${slug}-arabic-wght-normal.woff2`;
  const latin = `node_modules/${basePkg}/files/${slug}-latin-wght-normal.woff2`;
  const latinExt = `node_modules/${basePkg}/files/${slug}-latin-ext-wght-normal.woff2`;
  const latinOpsz = `node_modules/${basePkg}/files/${slug}-latin-opsz-normal.woff2`;
  const latinExtOpsz = `node_modules/${basePkg}/files/${slug}-latin-ext-opsz-normal.woff2`;
  if (script === 'arabic') return [arabic];
  if (script === 'latin') return [latin, latinExt, latinOpsz, latinExtOpsz];
  return [arabic, latin, latinExt];
}

/**
 * Selects primary built `.woff2` asset filenames from `dist/_astro` per active locale
 * so each HTML route preloads ONLY the font subset required by its active `<html lang="...">`.
 *
 * @param {string[]} assetFiles
 * @param {{ typographyPresets?: Record<string, any> }} presets
 * @param {{ locales?: string[]; metadata?: Record<string, any> } | undefined} localeConfig
 * @returns {Record<string, string[]>}
 */
export function resolveLocaleFontPreloadFiles(assetFiles, presets, localeConfig) {
  const woff2 = assetFiles.filter((f) => f.endsWith('.woff2')).sort();
  /** @type {Record<string, string[]>} */
  const byLocale = {};

  for (const loc of localeConfig?.locales ?? []) {
    const meta = localeConfig?.metadata?.[loc];
    const resolved = normalizeLocaleTypography(loc, meta, presets);
    const files = new Set();

    const collectForSpec = (spec) => {
      if (!spec) return;
      const isArabicScript = spec.script === 'arabic' || spec.script === 'commercial-arabic';
      const subset = isArabicScript ? 'arabic' : 'latin';
      for (const pkg of spec.packages ?? []) {
        const parsed = parseFontsourcePackage(pkg);
        if (!parsed) continue;
        const { slug } = parsed;
        const candidates = [];
        if (resolved.opsz && subset === 'latin') {
          candidates.push(`${slug}-${subset}-opsz-normal.`);
        }
        candidates.push(`${slug}-${subset}-wght-normal.`);
        candidates.push(`${slug}-${subset}-standard-normal.`);
        for (const prefix of candidates) {
          const match = woff2.find((f) => f.startsWith(prefix));
          if (match) {
            files.add(match);
            break;
          }
        }
      }
    };

    collectForSpec(resolved.bodySpec);
    if (resolved.displayPreset !== resolved.bodyPreset) {
      collectForSpec(resolved.displaySpec);
    }

    byLocale[loc] = [...files];
  }

  return byLocale;
}

/**
 * Resolves the configured locale key from a built HTML `<html lang="...">` tag.
 *
 * @param {string} html
 * @param {{ locales?: string[]; defaultLocale?: string; metadata?: Record<string, any> } | undefined} localeConfig
 * @returns {string | undefined}
 */
function matchLocaleFromHtmlTag(html, localeConfig) {
  const langMatch = html.match(/<html\b[^>]*\blang=(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  const rawLang = (langMatch?.[1] || langMatch?.[2] || langMatch?.[3] || '').trim().toLowerCase();
  const locales = localeConfig?.locales ?? [];
  if (locales.length === 0) return undefined;

  if (rawLang) {
    const exact = locales.find((loc) => {
      const htmlLang = String(localeConfig?.metadata?.[loc]?.htmlLang ?? loc).trim().toLowerCase();
      return loc.toLowerCase() === rawLang || htmlLang === rawLang;
    });
    if (exact) return exact;

    const baseLang = rawLang.split(/[-_]/)[0];
    const baseMatch = locales.find((loc) => {
      const htmlBase = String(localeConfig?.metadata?.[loc]?.htmlLang ?? loc)
        .trim()
        .toLowerCase()
        .split(/[-_]/)[0];
      return loc.toLowerCase().split(/[-_]/)[0] === baseLang || htmlBase === baseLang;
    });
    if (baseMatch) return baseMatch;
  }

  return localeConfig?.defaultLocale || locales[0];
}

/**
 * Injects `<link rel="preload" as="font" ...>` tags into built HTML files inside
 * `outDir` according to each page's `<html lang="...">` locale and its active
 * `typography` profile in `client/locales.json`.
 *
 * @param {string} outDir
 * @param {{ typographyPresets?: Record<string, any> }} presets
 * @param {{ locales?: string[]; defaultLocale?: string; metadata?: Record<string, any> } | undefined} localeConfig
 * @returns {number} Number of HTML files updated.
 */
export function injectFontPreloadsIntoDist(outDir, presets, localeConfig) {
  const astroDir = path.join(outDir, '_astro');
  if (!fs.existsSync(astroDir)) return 0;

  const assetFiles = fs.readdirSync(astroDir);
  const preloadsByLocale = resolveLocaleFontPreloadFiles(assetFiles, presets, localeConfig);
  const hasAny = Object.values(preloadsByLocale).some((arr) => arr.length > 0);
  if (!hasAny) return 0;

  let updatedCount = 0;

  /** @param {string} dir */
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith('.html')) continue;

      const html = fs.readFileSync(fullPath, 'utf-8');
      const locale = matchLocaleFromHtmlTag(html, localeConfig);
      const targets = (locale && preloadsByLocale[locale]) || [];
      if (targets.length === 0) continue;

      const tags = targets
        .filter((file) => !html.includes(`href="/_astro/${file}"`))
        .map((file) => `<link rel="preload" as="font" type="font/woff2" href="/_astro/${file}" crossorigin>`)
        .join('');
      if (!tags) continue;

      const nextHtml = html.includes('<link rel="stylesheet"')
        ? html.replace('<link rel="stylesheet"', `${tags}<link rel="stylesheet"`)
        : html.replace('</head>', `${tags}</head>`);
      if (nextHtml !== html) {
        fs.writeFileSync(fullPath, nextHtml, 'utf-8');
        updatedCount += 1;
      }
    }
  };

  walk(outDir);
  return updatedCount;
}

export const COMMERCIAL_FONT_SPECS = /** @type {const} */ ({
  iransans: {
    label: 'IRANSansX',
    families: ['IRANSansX', 'IRANSans'],
    sampleFiles: ['public/fonts/IRANSansXVF.woff2', 'public/fonts/IRANSansX-Regular.woff2'],
  },
  'yekan-bakh': {
    label: 'Yekan Bakh',
    families: ['Yekan Bakh', 'YekanBakh'],
    sampleFiles: ['public/fonts/YekanBakh-VF.woff2', 'public/fonts/YekanBakh-Regular.woff2'],
  },
  peyda: {
    label: 'Peyda',
    families: ['Peyda', 'PeydaWeb'],
    sampleFiles: ['public/fonts/PeydaWebVF.woff2', 'public/fonts/PeydaWeb-Regular.woff2'],
  },
});

/**
 * Inspects whether a commercial font preset (`iransans`, `yekan-bakh`, `peyda`)
 * has an active `@font-face` declaration in `client/styles.css` and whether any
 * local `/fonts/...` assets referenced in that block exist in `public/`.
 *
 * @param {string} rootDir
 * @param {string | undefined} presetKey
 */
export function inspectCommercialFontSetup(rootDir, presetKey) {
  const key = typeof presetKey === 'string' ? presetKey.trim() : '';
  const spec = key && Object.prototype.hasOwnProperty.call(COMMERCIAL_FONT_SPECS, key)
    ? COMMERCIAL_FONT_SPECS[/** @type {keyof typeof COMMERCIAL_FONT_SPECS} */ (key)]
    : null;

  if (!spec) {
    return {
      isCommercial: false,
      preset: key,
      label: '',
      hasFontFace: true,
      missingFiles: /** @type {string[]} */ ([]),
      ok: true,
    };
  }

  const stylesPath = path.join(rootDir, 'client', 'styles.css');
  const rawCss = fs.existsSync(stylesPath) ? fs.readFileSync(stylesPath, 'utf-8') : '';
  const uncommentedCss = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const expectedFamilies = new Set(spec.families.map((f) => f.toLowerCase()));
  const publicRoot = path.resolve(rootDir, 'public');

  let hasFontFace = false;
  const referencedLocalFiles = new Set();

  for (const match of uncommentedCss.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
    const block = match[1] || '';
    const familyMatch = block.match(/font-family\s*:\s*(['"]?)([^;'"]+)\1/i);
    if (!familyMatch) continue;
    const family = familyMatch[2].trim().toLowerCase();
    if (!expectedFamilies.has(family)) continue;
    hasFontFace = true;

    for (const urlMatch of block.matchAll(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi)) {
      const urlRef = urlMatch[2].trim();
      if (!urlRef || /^(?:https?:|data:|blob:)/i.test(urlRef)) continue;
      if (urlRef.startsWith('/') && !urlRef.startsWith('//')) {
        referencedLocalFiles.add(urlRef);
      }
    }
  }

  const missingFiles = [];
  for (const ref of referencedLocalFiles) {
    const cleanRel = ref.replace(/^\/+/, '').split('?')[0].split('#')[0];
    const abs = path.resolve(publicRoot, cleanRel);
    if (!abs.startsWith(publicRoot + path.sep) || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      missingFiles.push(ref);
    }
  }

  return {
    isCommercial: true,
    preset: key,
    label: spec.label,
    hasFontFace,
    missingFiles,
    ok: hasFontFace && missingFiles.length === 0,
  };
}
