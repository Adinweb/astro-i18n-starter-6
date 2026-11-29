import fs from 'node:fs';
import path from 'node:path';

/**
 * Resolves the `@fontsource-variable/*` npm packages required by the active
 * `brand.fontPreset` and `brand.rtlFontPreset` from `theme-presets.json`.
 *
 * In development (`includeAll: true`), returns all preset packages so the live
 * DevThemePreview studio can switch any Latin/RTL font immediately. In
 * production builds (`includeAll: false`), returns only the active presets so
 * unused font CSS and `.woff2` subsets are excluded from `dist/`.
 */

/**
 * @param {{
 *   latinFonts?: Record<string, { packages?: string[] }>;
 *   rtlFonts?: Record<string, { packages?: string[] }>;
 * }} presets
 * @param {{ fontPreset?: string; rtlFontPreset?: string } | undefined} brand
 * @param {boolean} [includeAll=false]
 * @returns {string[]}
 */
export function resolveBrandFontPackages(presets, brand, includeAll = false) {
  const packages = new Set();

  if (includeAll) {
    for (const spec of Object.values(presets?.latinFonts ?? {})) {
      for (const pkg of spec?.packages ?? []) packages.add(pkg);
    }
    for (const spec of Object.values(presets?.rtlFonts ?? {})) {
      for (const pkg of spec?.packages ?? []) packages.add(pkg);
    }
    return [...packages];
  }

  const latinKey = brand?.fontPreset || 'system';
  const rtlKey = brand?.rtlFontPreset || 'vazirmatn';
  const latinSpec = presets?.latinFonts?.[latinKey] ?? presets?.latinFonts?.system;
  const rtlSpec = presets?.rtlFonts?.[rtlKey] ?? presets?.rtlFonts?.vazirmatn;

  for (const pkg of latinSpec?.packages ?? []) packages.add(pkg);
  for (const pkg of rtlSpec?.packages ?? []) packages.add(pkg);

  return [...packages];
}

/**
 * Derives expected `@fontsource-variable/*` variable `.woff2` asset paths inside
 * `node_modules/` dynamically from a package name so OG rendering never relies on
 * a hardcoded per-package lookup table.
 *
 * @param {string} pkg
 * @returns {string[]}
 */
export function resolveFontsourceOgWoff2Files(pkg) {
  if (typeof pkg !== 'string' || !pkg.startsWith('@fontsource-variable/')) return [];
  const slug = pkg.slice('@fontsource-variable/'.length);
  if (!slug) return [];
  return [
    `node_modules/${pkg}/files/${slug}-arabic-wght-normal.woff2`,
    `node_modules/${pkg}/files/${slug}-latin-wght-normal.woff2`,
  ];
}

/**
 * Selects primary built `.woff2` asset filenames from `dist/_astro` to preload
 * per writing direction so webfont swaps do not cause layout shifts (CLS).
 *
 * @param {string[]} assetFiles
 * @param {{
 *   latinFonts?: Record<string, { packages?: string[] }>;
 *   rtlFonts?: Record<string, { packages?: string[] }>;
 * }} presets
 * @param {{ fontPreset?: string; rtlFontPreset?: string } | undefined} brand
 * @returns {{ rtl: string[]; ltr: string[] }}
 */
export function resolveBrandFontPreloadFiles(assetFiles, presets, brand) {
  const woff2 = assetFiles.filter((f) => f.endsWith('.woff2')).sort();
  const latinKey = brand?.fontPreset || 'system';
  const rtlKey = brand?.rtlFontPreset || 'vazirmatn';
  const latinSpec = presets?.latinFonts?.[latinKey] ?? presets?.latinFonts?.system;
  const rtlSpec = presets?.rtlFonts?.[rtlKey] ?? presets?.rtlFonts?.vazirmatn;

  const ltr = [];
  for (const pkg of latinSpec?.packages ?? []) {
    const slug = pkg.replace(/^@fontsource-variable\//, '');
    const match = woff2.find((f) => f.startsWith(`${slug}-latin-wght-normal.`));
    if (match) ltr.push(match);
  }

  const rtl = [];
  for (const pkg of rtlSpec?.packages ?? []) {
    const slug = pkg.replace(/^@fontsource-variable\//, '');
    const match = woff2.find((f) => f.startsWith(`${slug}-arabic-wght-normal.`));
    if (match) rtl.push(match);
  }

  return { rtl, ltr };
}

/**
 * Injects `<link rel="preload" as="font" ...>` tags into built HTML files inside
 * `outDir` according to each page's `<html dir="...">` direction.
 *
 * @param {string} outDir
 * @param {{
 *   latinFonts?: Record<string, { packages?: string[] }>;
 *   rtlFonts?: Record<string, { packages?: string[] }>;
 * }} presets
 * @param {{ fontPreset?: string; rtlFontPreset?: string } | undefined} brand
 * @returns {number} Number of HTML files updated.
 */
export function injectFontPreloadsIntoDist(outDir, presets, brand) {
  const astroDir = path.join(outDir, '_astro');
  if (!fs.existsSync(astroDir)) return 0;

  const assetFiles = fs.readdirSync(astroDir);
  const { rtl, ltr } = resolveBrandFontPreloadFiles(assetFiles, presets, brand);
  if (rtl.length === 0 && ltr.length === 0) return 0;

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
      const isRtl = /<html\b[^>]*\bdir=(?:"rtl"|'rtl'|rtl\b)/i.test(html);
      const targets = isRtl ? [...rtl, ...ltr] : ltr;
      if (targets.length === 0) continue;

      const tags = targets
        .map((file) => `<link rel="preload" as="font" type="font/woff2" href="/_astro/${file}" crossorigin>`)
        .filter((tag) => !html.includes(`href="/_astro/${tag.match(/href="\/_astro\/([^"]+)"/)?.[1]}"`))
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

export const COMMERCIAL_RTL_FONT_SPECS = /** @type {const} */ ({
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
 * Inspects whether a commercial Persian font preset (`iransans`, `yekan-bakh`,
 * `peyda`) has an active `@font-face` declaration in `client/styles.css` and
 * whether any local `/fonts/...` assets referenced in that block exist in `public/`.
 *
 * @param {string} rootDir
 * @param {string | undefined} rtlFontPreset
 */
export function inspectCommercialRtlFontSetup(rootDir, rtlFontPreset) {
  const key = typeof rtlFontPreset === 'string' ? rtlFontPreset.trim() : '';
  const spec = key && Object.prototype.hasOwnProperty.call(COMMERCIAL_RTL_FONT_SPECS, key)
    ? COMMERCIAL_RTL_FONT_SPECS[/** @type {keyof typeof COMMERCIAL_RTL_FONT_SPECS} */ (key)]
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


