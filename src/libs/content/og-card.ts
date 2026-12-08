import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import sharp from 'sharp';
import { Resvg, type ResvgRenderOptions } from '@resvg/resvg-js';
import {
  DEFAULT_LOCALE,
  getLocaleMeta,
  resolveDefaultLocaleTypography,
  resolveLocaleTypography,
  type Locale,
  type LocaleTypography,
} from '@/i18n/locales';
import { siteConfig } from '@/libs/config/app';
import {
  THEME_PRESETS,
  oklchToRgb,
  parseHexRgb,
  resolveBrandTheme,
  rgbToOklch,
  type BrandThemeInput,
} from '@/libs/config/theme';
import { resolveLocalizedSiteName } from '@/libs/content/seo';
import { resolveFontsourceOgWoff2Files } from '../../../scripts/lib/brand-fonts.mjs';
import { escapeXml } from '../../../scripts/lib/xml.mjs';

export { escapeXml };

export interface SocialCardContext {
  /** Deterministic ASCII-safe key used to address `/og/<routeKey>.png`. */
  routeKey: string;
  title: string;
  subtitle?: string;
  kicker?: string;
  locale: Locale | string;
  siteName?: string;
}

export interface OgCardRenderOptions {
  width?: number;
  height?: number;
  siteName?: string;
  brand?: BrandThemeInput;
  typography?: Partial<LocaleTypography>;
  /** Optional `data:image/...` badge embedded in the top opposite corner (`null` disables auto-logo lookup). */
  logoDataUri?: string | null;
  /** Caches rendered PNGs under `.astro/og-cache` by SVG + font fingerprint (default `true`). */
  cache?: boolean;
  /** Internal extracted font families when async decompression (e.g. `.woff2`) already ran. */
  customFontFamilies?: string[];
}

/**
 * Deterministic ASCII-safe route key shared between page/collection views and
 * `/og/[...slug].png.ts` so every meta tag points at the exact PNG asset emitted
 * at build time, even when a locale uses non-ASCII slugs.
 */
export function buildOgRouteKey(
  routeType: 'page' | 'blog-entry' | 'blog-index' | 'collection-entry' | 'collection-index',
  opts: { group?: string; contentType?: string; page?: number; locale: Locale | string }
): string {
  switch (routeType) {
    case 'page':
      return `pages/${opts.group}/${opts.locale}`;
    case 'blog-entry':
      return `blog/${opts.group}/${opts.locale}`;
    case 'blog-index':
      return `blog/index-${opts.locale}-p${opts.page ?? 1}`;
    case 'collection-entry':
      return `${opts.contentType}/${opts.group}/${opts.locale}`;
    case 'collection-index':
      return `${opts.contentType}/index-${opts.locale}-p${opts.page ?? 1}`;
  }
}

export function getBrandedOgHref(routeKey: string): string {
  const cleanKey = routeKey.replace(/^\/+|\/+$/g, '');
  return `/og/${cleanKey}.png`;
}

function isWideCodePoint(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x11ff) ||
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xffef) ||
    code >= 0x1f300
  );
}

function glyphVisualWidth(ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  return isWideCodePoint(code) ? 1.9 : 1;
}

export function measureVisualWidth(value: string): number {
  let width = 0;
  for (const ch of value) {
    width += glyphVisualWidth(ch);
  }
  return width;
}

function takeWithinVisualWidth(value: string, budget: number): { head: string; tail: string } {
  let width = 0;
  let head = '';
  const chars = [...value];
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const w = glyphVisualWidth(ch);
    if (width + w > budget && head.length > 0) {
      return { head, tail: chars.slice(i).join('') };
    }
    head += ch;
    width += w;
  }
  return { head, tail: '' };
}

function isBundledScriptCodePoint(code: number): boolean {
  return (
    code <= 0x024f ||
    (code >= 0x0600 && code <= 0x06ff) ||
    (code >= 0x0750 && code <= 0x077f) ||
    (code >= 0x2000 && code <= 0x206f) ||
    (code >= 0xfb50 && code <= 0xfdff) ||
    (code >= 0xfe70 && code <= 0xfeff)
  );
}

/**
 * Bundled Vazirmatn / Latin `@fontsource-variable` buffers cover Latin and
 * Arabic/Persian glyphs deterministically. Any text outside those Unicode
 * blocks (CJK, Cyrillic, Hebrew, Devanagari, Emoji, etc.) enables system font
 * fallback in `resvg` so cards never render tofu boxes.
 */
export function needsSystemFontFallback(...texts: Array<string | undefined>): boolean {
  for (const text of texts) {
    if (!text) continue;
    for (const ch of text) {
      const code = ch.codePointAt(0);
      if (code !== undefined && !isBundledScriptCodePoint(code)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Word-wraps copy cleanly for fixed-width SVG `<tspan>` blocks while
 * accounting for wide CJK/fullwidth glyphs and long unbroken runs.
 */
export function wrapTextLines(text: string, maxChars: number, maxLines: number): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized || maxLines <= 0) return [];

  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';

  const pushTruncated = (value: string) => {
    const clean = value.trimEnd();
    if (measureVisualWidth(clean) <= maxChars) return `${clean}…`;
    const { head } = takeWithinVisualWidth(clean, Math.max(1, maxChars - 1));
    return `${head.trimEnd()}…`;
  };

  for (let i = 0; i < words.length; i += 1) {
    let word = words[i];
    if (measureVisualWidth(word) > maxChars) {
      if (current) {
        lines.push(current);
        current = '';
        if (lines.length === maxLines) {
          lines[maxLines - 1] = pushTruncated(lines[maxLines - 1]);
          return lines;
        }
      }
      while (measureVisualWidth(word) > maxChars && lines.length < maxLines) {
        if (lines.length === maxLines - 1) {
          const { head } = takeWithinVisualWidth(word, Math.max(1, maxChars - 1));
          lines.push(`${head.trimEnd()}…`);
          return lines;
        }
        const { head, tail } = takeWithinVisualWidth(word, maxChars);
        lines.push(head);
        word = tail;
      }
    }

    const candidate = current ? `${current} ${word}` : word;
    if (measureVisualWidth(candidate) <= maxChars) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length === maxLines) {
        lines[maxLines - 1] = pushTruncated(lines[maxLines - 1]);
        return lines;
      }
      current = word;
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

function rgbToHex(rgb: readonly [number, number, number]): string {
  return `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

const require = createRequire(import.meta.url);
interface OgFontBundle {
  buffers: Buffer[];
  customFamilies: string[];
  fingerprint: string;
}
const cachedFontBundleMap = new Map<string, Promise<OgFontBundle>>();
const cachedLogoDataUriMap = new Map<string, string | null>();
const CUSTOM_FONT_EXTS = new Set(['.ttf', '.otf', '.woff2']);

interface OgFontResolution {
  primaryFamily: string;
  fontCss: string;
  candidates: string[];
  ogFontPath?: string;
  presetKey: string;
  displayPresetKey: string;
}

function sanitizeCssFontName(name: string): string {
  return name.replace(/['",;<>\\\u0000-\u001F\u007F]/g, '').trim();
}

function decodeUtf16Be(slice: Buffer): string {
  let out = '';
  for (let i = 0; i + 1 < slice.length; i += 2) {
    out += String.fromCharCode((slice[i] << 8) | slice[i + 1]);
  }
  return out;
}

/**
 * Extracts OpenType Typographic Family (nameID 16) and Font Family (nameID 1)
 * directly from an uncompressed `.ttf` / `.otf` buffer so SVG `font-family`
 * deterministically targets the client's font in `resvg`.
 */
export function extractFontFamilyNames(fontBuffer: Buffer): string[] {
  if (fontBuffer.byteLength < 12) return [];
  const numTables = fontBuffer.readUInt16BE(4);
  if (12 + numTables * 16 > fontBuffer.byteLength) return [];

  let nameOffset = 0;
  let nameLength = 0;
  for (let i = 0; i < numTables; i += 1) {
    const recOffset = 12 + i * 16;
    const tag = fontBuffer.toString('ascii', recOffset, recOffset + 4);
    if (tag === 'name') {
      nameOffset = fontBuffer.readUInt32BE(recOffset + 8);
      nameLength = fontBuffer.readUInt32BE(recOffset + 12);
      break;
    }
  }
  if (!nameOffset || nameLength < 6 || nameOffset + nameLength > fontBuffer.byteLength) {
    return [];
  }

  const count = fontBuffer.readUInt16BE(nameOffset + 2);
  const stringOffset = fontBuffer.readUInt16BE(nameOffset + 4);
  const storageStart = nameOffset + stringOffset;
  if (nameOffset + 6 + count * 12 > fontBuffer.byteLength || storageStart > fontBuffer.byteLength) {
    return [];
  }

  const preferred16: string[] = [];
  const fallback1: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const entryOffset = nameOffset + 6 + i * 12;
    const platformId = fontBuffer.readUInt16BE(entryOffset);
    const nameId = fontBuffer.readUInt16BE(entryOffset + 6);
    if (nameId !== 1 && nameId !== 16) continue;

    const length = fontBuffer.readUInt16BE(entryOffset + 8);
    const strOffset = fontBuffer.readUInt16BE(entryOffset + 10);
    const absStart = storageStart + strOffset;
    const absEnd = absStart + length;
    if (absEnd > nameOffset + nameLength || absEnd > fontBuffer.byteLength || length <= 0) {
      continue;
    }

    const slice = fontBuffer.subarray(absStart, absEnd);
    const decoded =
      platformId === 3 || platformId === 0 ? decodeUtf16Be(slice) : slice.toString('latin1');
    const clean = sanitizeCssFontName(decoded);
    if (!clean) continue;

    if (nameId === 16) preferred16.push(clean);
    else fallback1.push(clean);
  }

  return [...new Set([...preferred16, ...fallback1])];
}

export function resolveCustomOgFontFile(
  rawPath?: string,
  rootDir: string = process.cwd()
): string | null {
  const clean = typeof rawPath === 'string' ? rawPath.trim() : '';
  if (!clean || /^https?:\/\//i.test(clean)) return null;

  const resolvedRoot = path.resolve(rootDir);
  const publicRoot = path.resolve(resolvedRoot, 'public');
  const trimmedRel = clean.replace(/^\/+/, '');
  if (!trimmedRel) return null;

  const candidates = [
    { base: resolvedRoot, candidate: path.resolve(resolvedRoot, trimmedRel) },
    ...(clean.startsWith('/')
      ? [{ base: publicRoot, candidate: path.resolve(publicRoot, trimmedRel) }]
      : []),
  ];

  for (const { base, candidate } of candidates) {
    if (!candidate.startsWith(base + path.sep)) continue;
    const ext = path.extname(candidate).toLowerCase();
    if (!CUSTOM_FONT_EXTS.has(ext)) continue;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }

  return null;
}

function getCustomFontStatToken(rawPath?: string): string {
  const file = resolveCustomOgFontFile(rawPath);
  if (!file) return rawPath?.trim() ? `missing:${rawPath.trim()}` : 'none';
  try {
    const st = fs.statSync(file);
    return `${file}:${st.size}:${Math.trunc(st.mtimeMs)}`;
  } catch {
    return file;
  }
}

function readSyncUncompressedFontFamilies(rawPath?: string): string[] {
  const file = resolveCustomOgFontFile(rawPath);
  if (!file) return [];
  const ext = path.extname(file).toLowerCase();
  if (ext === '.ttf' || ext === '.otf') {
    try {
      return extractFontFamilyNames(fs.readFileSync(file));
    } catch {
      return [];
    }
  }
  return [];
}

function extractPrimaryFamily(stack: string, fallback: string): string {
  const first = stack.split(',')[0]?.trim().replace(/^['"]|['"]$/g, '') ?? '';
  const normalized = first.replace(/\s+Variable$/i, '').trim();
  return normalized || fallback;
}

function formatQuotedFontList(families: string[]): string {
  return families
    .map((f) => sanitizeCssFontName(f))
    .filter(Boolean)
    .map((f) => `'${f}'`)
    .join(', ');
}

function resolveOgTypography(
  locale: Locale | string,
  options?: {
    brand?: Pick<BrandThemeInput, 'ogFontPath'>;
    typography?: Partial<LocaleTypography>;
    customFontFamilies?: string[];
  }
): OgFontResolution {
  const meta = getLocaleMeta(locale);
  const isRtl = meta.dir === 'rtl';
  const defaultFallbackTypo = resolveDefaultLocaleTypography(locale, meta.dir);
  const fallbackPresetKey =
    defaultFallbackTypo.bodyPreset === 'system' ? 'jakarta' : defaultFallbackTypo.bodyPreset;
  const mergedInput: Partial<LocaleTypography> | undefined = options?.typography
    ? {
        ...(meta.typography ?? { bodyPreset: fallbackPresetKey }),
        ...options.typography,
        ...(options.typography.bodyPreset && !options.typography.displayPreset
          ? { displayPreset: options.typography.bodyPreset }
          : {}),
      }
    : meta.typography;

  const resolvedTypo = resolveLocaleTypography(locale, {
    dir: meta.dir,
    typography: mergedInput as LocaleTypography | undefined,
  });

  const presetsMap = THEME_PRESETS.typographyPresets as Record<
    string,
    {
      script?: string;
      display?: string;
      body?: string;
      packages?: string[];
    }
  >;

  const rawBodyKey = resolvedTypo.bodyPreset;
  const rawDisplayKey = resolvedTypo.displayPreset;
  const effectiveBodyKey = rawBodyKey === 'system' ? fallbackPresetKey : rawBodyKey;
  const effectiveDisplayKey = rawDisplayKey === 'system' ? fallbackPresetKey : rawDisplayKey;

  const bodySpec = presetsMap[effectiveBodyKey] ?? presetsMap[fallbackPresetKey] ?? presetsMap.jakarta;
  const displaySpec = presetsMap[effectiveDisplayKey] ?? bodySpec;
  const displayStack = displaySpec.display || displaySpec.body || bodySpec.body || 'Plus Jakarta Sans';

  const effectiveOgFontPath =
    options?.typography?.ogFontPath ??
    resolvedTypo.ogFontPath ??
    options?.brand?.ogFontPath ??
    siteConfig.ogFontPath;

  const customNames =
    options?.customFontFamilies ?? readSyncUncompressedFontFamilies(effectiveOgFontPath);
  const defaultPrimary = isRtl
    ? (fallbackPresetKey === 'noto-arabic' ? 'Noto Sans Arabic' : 'Vazirmatn')
    : 'Plus Jakarta Sans';
  const primaryFamily = customNames[0] || extractPrimaryFamily(displayStack, defaultPrimary);
  const customPrefix = formatQuotedFontList(customNames);

  const rtlPrimaryPkg =
    fallbackPresetKey === 'noto-arabic'
      ? '@fontsource-variable/noto-sans-arabic'
      : '@fontsource-variable/vazirmatn';
  const fallbackTail = isRtl
    ? fallbackPresetKey === 'noto-arabic'
      ? "'Noto Sans Arabic', 'Vazirmatn', 'Plus Jakarta Sans', 'Tahoma', sans-serif"
      : "'Vazirmatn', 'Noto Sans Arabic', 'Plus Jakarta Sans', 'Tahoma', sans-serif"
    : "'Plus Jakarta Sans', 'Vazirmatn', 'Noto Sans', sans-serif";
  const fontCss = `${customPrefix ? `${customPrefix}, ` : ''}${displayStack}, ${fallbackTail}`;

  const packageSpecs = [
    ...(displaySpec.packages ?? []).map((pkg) => ({
      pkg,
      script: (displaySpec.script === 'arabic' || displaySpec.script === 'commercial-arabic'
        ? 'arabic'
        : 'latin') as 'arabic' | 'latin',
    })),
    ...(bodySpec.packages ?? []).map((pkg) => ({
      pkg,
      script: (bodySpec.script === 'arabic' || bodySpec.script === 'commercial-arabic'
        ? 'arabic'
        : 'latin') as 'arabic' | 'latin',
    })),
    ...(isRtl
      ? [
          { pkg: rtlPrimaryPkg, script: 'arabic' as const },
          { pkg: '@fontsource-variable/plus-jakarta-sans', script: 'latin' as const },
        ]
      : [
          { pkg: '@fontsource-variable/plus-jakarta-sans', script: 'latin' as const },
          { pkg: rtlPrimaryPkg, script: 'arabic' as const },
        ]),
  ];

  const candidates = [
    ...new Set(
      packageSpecs.flatMap(({ pkg, script }) => resolveFontsourceOgWoff2Files(pkg, script))
    ),
  ];

  return {
    primaryFamily,
    fontCss,
    candidates,
    ...(effectiveOgFontPath ? { ogFontPath: effectiveOgFontPath } : {}),
    presetKey: effectiveBodyKey,
    displayPresetKey: effectiveDisplayKey,
  };
}

function resolveBundledFontFiles(resolution: OgFontResolution): string[] {
  const roots = [process.cwd()];
  const resolved: string[] = [];
  for (const rel of resolution.candidates) {
    for (const base of roots) {
      const candidate = path.join(base, rel);
      if (fs.existsSync(candidate)) {
        resolved.push(candidate);
        break;
      }
    }
  }
  return resolved;
}

async function readFontBufferFromFile(filePath: string): Promise<Buffer> {
  const ext = path.extname(filePath).toLowerCase();
  const raw = fs.readFileSync(filePath);
  if (ext === '.woff2') {
    const decompress = require('wawoff2/decompress') as (
      input: Buffer | Uint8Array
    ) => Promise<Uint8Array>;
    return Buffer.from(await decompress(raw));
  }
  return raw;
}

async function loadOgFontBundle(
  locale: Locale | string = DEFAULT_LOCALE,
  options?: {
    brand?: Pick<BrandThemeInput, 'ogFontPath'>;
    typography?: Partial<LocaleTypography>;
  }
): Promise<OgFontBundle> {
  const resolution = resolveOgTypography(locale, options);
  const customToken = getCustomFontStatToken(resolution.ogFontPath);
  const cacheKey = `${locale}:${resolution.presetKey}:${resolution.displayPresetKey}:${customToken}`;
  const cached = cachedFontBundleMap.get(cacheKey);
  if (cached) return cached;

  const promise = (async () => {
    const buffers: Buffer[] = [];
    const customFamilies: string[] = [];

    const customFile = resolveCustomOgFontFile(resolution.ogFontPath);
    if (customFile) {
      const buf = await readFontBufferFromFile(customFile);
      buffers.push(buf);
      customFamilies.push(...extractFontFamilyNames(buf));
    }

    const fontFiles = resolveBundledFontFiles(resolution);
    for (const fontFile of fontFiles) {
      buffers.push(await readFontBufferFromFile(fontFile));
    }

    return {
      buffers,
      customFamilies: [...new Set(customFamilies)],
      fingerprint: cacheKey,
    };
  })();

  cachedFontBundleMap.set(cacheKey, promise);
  return promise;
}

export async function loadDeterministicOgFonts(options?: {
  locale?: Locale | string;
  brand?: Pick<BrandThemeInput, 'ogFontPath'>;
  typography?: Partial<LocaleTypography>;
}): Promise<Buffer[]> {
  const bundle = await loadOgFontBundle(options?.locale ?? DEFAULT_LOCALE, {
    brand: options?.brand,
    typography: options?.typography,
  });
  return bundle.buffers;
}

async function resolveBrandLogoDataUri(logoPath?: string): Promise<string | null> {
  const clean = logoPath?.trim();
  if (!clean) return null;

  if (cachedLogoDataUriMap.has(clean)) {
    return cachedLogoDataUriMap.get(clean) ?? null;
  }

  let candidate: string | null = null;
  if (/^\/?src\/assets\//i.test(clean)) {
    const assetsRoot = path.resolve(process.cwd(), 'src', 'assets');
    const relAssets = clean.replace(/^\/?src\/assets\/+/i, '');
    const resolvedAssets = path.resolve(assetsRoot, relAssets);
    if (resolvedAssets.startsWith(assetsRoot + path.sep) && fs.existsSync(resolvedAssets)) {
      candidate = resolvedAssets;
    }
  } else {
    const publicRoot = path.resolve(process.cwd(), 'public');
    const resolvedPublic = path.resolve(publicRoot, clean.replace(/^\/+/, ''));
    if (resolvedPublic.startsWith(publicRoot + path.sep) && fs.existsSync(resolvedPublic)) {
      candidate = resolvedPublic;
    }
  }

  if (!candidate) {
    cachedLogoDataUriMap.set(clean, null);
    return null;
  }

  try {
    const pngBadge = await sharp(candidate)
      .resize(72, 72, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toBuffer();
    const uri = `data:image/png;base64,${pngBadge.toString('base64')}`;
    cachedLogoDataUriMap.set(clean, uri);
    return uri;
  } catch {
    cachedLogoDataUriMap.set(clean, null);
    return null;
  }
}

/**
 * Renders a deterministic 1200x630 SVG card matching the brand theme, palette,
 * logo badge, and writing direction of the target route.
 *
 * Uses `text-anchor="end"` for RTL lines because SVG renderers (including `resvg`)
 * align RTL text's visual start edge on `x` when anchored to `end` under
 * `direction="rtl"`.
 */
export function renderBrandedOgSvg(
  context: SocialCardContext,
  options: OgCardRenderOptions = {}
): string {
  const width = options.width ?? siteConfig.ogImageWidth;
  const height = options.height ?? siteConfig.ogImageHeight;
  const siteName =
    options.siteName ?? context.siteName ?? resolveLocalizedSiteName(siteConfig, context.locale);
  const brandInput: BrandThemeInput = options.brand ?? {
    preset: siteConfig.preset,
    themeColor: siteConfig.themeColor,
    primaryColor: siteConfig.primaryColor,
    accentColor: siteConfig.accentColor,
    ogFontPath: siteConfig.ogFontPath,
  };

  const resolvedTheme = resolveBrandTheme(brandInput);
  const meta = getLocaleMeta(context.locale);
  const isRtl = meta.dir === 'rtl';

  const primaryRgb = parseHexRgb(resolvedTheme.primaryHex) ?? [67, 56, 202];
  const primaryOklch = rgbToOklch(primaryRgb);
  const deepBgHex = rgbToHex(oklchToRgb({ l: 0.16, c: Math.min(0.06, primaryOklch.c * 0.4), h: primaryOklch.h }));
  const deepBgEndHex = rgbToHex(oklchToRgb({ l: 0.21, c: Math.min(0.08, primaryOklch.c * 0.55), h: (primaryOklch.h + 24) % 360 }));
  const brightAccentHex = rgbToHex(oklchToRgb({ l: 0.74, c: 0.16, h: primaryOklch.h }));

  const marginX = 88;
  const textX = isRtl ? width - marginX : marginX;
  const textAnchor = isRtl ? 'end' : 'start';
  const accentX = isRtl ? width - marginX - 6 : marginX;
  const kickerTextX = isRtl ? textX - 20 : textX + 20;
  const glowPrimaryCx = isRtl ? Math.round(width * 0.18) : Math.round(width * 0.82);
  const glowAccentCx = isRtl ? Math.round(width * 0.76) : Math.round(width * 0.24);

  const typography = resolveOgTypography(context.locale, {
    brand: brandInput,
    typography: options.typography,
    customFontFamilies: options.customFontFamilies,
  });
  const fontFamily = typography.fontCss;

  const rtlTextAttrs = isRtl ? ` direction="rtl" unicode-bidi="embed" xml:lang="${escapeXml(meta.htmlLang)}"` : '';

  const titleMaxChars = isRtl ? 28 : 26;
  const subtitleMaxChars = isRtl ? 52 : 54;
  const titleLines = wrapTextLines(context.title || siteName, titleMaxChars, 3);
  const subtitleLines = context.subtitle
    ? wrapTextLines(context.subtitle, subtitleMaxChars, 2)
    : [];
  const rawKicker = context.kicker?.trim() || siteName;
  const kickerText = rawKicker.length > 40 ? `${rawKicker.slice(0, 39).trimEnd()}…` : rawKicker;

  const titleStartY = subtitleLines.length > 0 ? 228 : 264;
  const titleLineHeight = 68;
  const subtitleStartY = titleStartY + titleLines.length * titleLineHeight + 24;
  const subtitleLineHeight = 40;

  const dotPatternId = 'og-dot-grid';
  const bgGradId = 'og-bg-grad';
  const glowAId = 'og-glow-a';
  const glowBId = 'og-glow-b';

  const kickerTspan = `<text x="${kickerTextX}" y="124" text-anchor="${textAnchor}"${rtlTextAttrs} font-family="${fontFamily}" font-size="22" font-weight="600" letter-spacing="${isRtl ? '0' : '2'}" fill="${brightAccentHex}">${escapeXml(isRtl ? kickerText : kickerText.toUpperCase())}</text>`;

  const titleMarkup = titleLines
    .map(
      (line, index) =>
        `<tspan x="${textX}" dy="${index === 0 ? 0 : titleLineHeight}">${escapeXml(line)}</tspan>`
    )
    .join('');

  const subtitleMarkup =
    subtitleLines.length > 0
      ? `<text x="${textX}" y="${subtitleStartY}" text-anchor="${textAnchor}"${rtlTextAttrs} font-family="${fontFamily}" font-size="28" font-weight="400" fill="#cbd5e1">${subtitleLines
          .map(
            (line, index) =>
              `<tspan x="${textX}" dy="${index === 0 ? 0 : subtitleLineHeight}">${escapeXml(line)}</tspan>`
          )
          .join('')}</text>`
      : '';

  const logoDataUri = typeof options.logoDataUri === 'string' && options.logoDataUri.trim() ? options.logoDataUri.trim() : '';
  const logoBadgeBoxSize = 60;
  const logoBadgeX = isRtl ? marginX : width - marginX - logoBadgeBoxSize;
  const logoBadgeY = 86;
  const logoMarkup = logoDataUri
    ? `<rect x="${logoBadgeX}" y="${logoBadgeY}" width="${logoBadgeBoxSize}" height="${logoBadgeBoxSize}" rx="14" fill="#ffffff" fill-opacity="0.08" stroke="#ffffff" stroke-opacity="0.18" stroke-width="1" />
  <image href="${escapeXml(logoDataUri)}" x="${logoBadgeX + 10}" y="${logoBadgeY + 10}" width="${logoBadgeBoxSize - 20}" height="${logoBadgeBoxSize - 20}" preserveAspectRatio="xMidYMid meet" />`
    : '';

  const siteFooterX = textX;
  const localeBadgeText = `${meta.name} · ${context.locale.toUpperCase()}`;
  const localeX = isRtl ? marginX : width - marginX;
  const localeAnchor = isRtl ? 'start' : 'end';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="${bgGradId}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${deepBgHex}" />
      <stop offset="100%" stop-color="${deepBgEndHex}" />
    </linearGradient>
    <radialGradient id="${glowAId}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${resolvedTheme.primaryHex}" stop-opacity="0.45" />
      <stop offset="100%" stop-color="${resolvedTheme.primaryHex}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="${glowBId}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${resolvedTheme.accentHex}" stop-opacity="0.28" />
      <stop offset="100%" stop-color="${resolvedTheme.accentHex}" stop-opacity="0" />
    </radialGradient>
    <pattern id="${dotPatternId}" width="28" height="28" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.2" fill="#ffffff" fill-opacity="0.06" />
    </pattern>
  </defs>

  <rect width="${width}" height="${height}" fill="url(#${bgGradId})" />
  <rect width="${width}" height="${height}" fill="url(#${dotPatternId})" />
  <circle cx="${glowPrimaryCx}" cy="170" r="360" fill="url(#${glowAId})" />
  <circle cx="${glowAccentCx}" cy="520" r="280" fill="url(#${glowBId})" />

  ${logoMarkup}
  <rect x="${accentX}" y="96" width="6" height="40" rx="3" fill="${resolvedTheme.accentHex}" />
  ${kickerTspan}

  <text x="${textX}" y="${titleStartY}" text-anchor="${textAnchor}"${rtlTextAttrs} font-family="${fontFamily}" font-size="54" font-weight="700" fill="#f8fafc">${titleMarkup}</text>
  ${subtitleMarkup}

  <line x1="${marginX}" y1="528" x2="${width - marginX}" y2="528" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1" />
  <text x="${siteFooterX}" y="572" text-anchor="${textAnchor}"${rtlTextAttrs} font-family="${fontFamily}" font-size="24" font-weight="600" fill="#e2e8f0">${escapeXml(siteName)}</text>
  <text x="${localeX}" y="572" text-anchor="${localeAnchor}"${rtlTextAttrs} font-family="${fontFamily}" font-size="18" font-weight="500" fill="#94a3b8">${escapeXml(localeBadgeText)}</text>
</svg>`;
}

export async function renderBrandedOgPng(
  context: SocialCardContext,
  options: OgCardRenderOptions = {}
): Promise<Buffer> {
  const logoDataUri =
    options.logoDataUri === null
      ? undefined
      : (options.logoDataUri ??
          (await resolveBrandLogoDataUri(siteConfig.logo?.dark || siteConfig.logo?.light)) ??
          undefined);

  const brandFontOpts: Pick<BrandThemeInput, 'ogFontPath'> = {
    ogFontPath: options.brand?.ogFontPath ?? siteConfig.ogFontPath,
  };
  const fontBundle = await loadOgFontBundle(context.locale, {
    brand: brandFontOpts,
    typography: options.typography,
  });
  const customFontFamilies = options.customFontFamilies ?? fontBundle.customFamilies;
  const typography = resolveOgTypography(context.locale, {
    brand: brandFontOpts,
    typography: options.typography,
    customFontFamilies,
  });
  const svg = renderBrandedOgSvg(context, { ...options, logoDataUri, customFontFamilies });
  const fontBuffers = fontBundle.buffers;
  const meta = getLocaleMeta(context.locale);
  const useSystemFonts =
    fontBuffers.length === 0 ||
    needsSystemFontFallback(
      context.title,
      context.subtitle,
      context.kicker,
      options.siteName ?? context.siteName ?? resolveLocalizedSiteName(siteConfig, context.locale),
      meta.name
    );

  const useCache = options.cache !== false;
  let cacheFile: string | null = null;
  if (useCache) {
    const fingerprint = createHash('sha256')
      .update(svg)
      .update('|')
      .update(fontBundle.fingerprint)
      .update('|')
      .update(String(useSystemFonts))
      .update('|')
      .update(fontBuffers.map((buf) => buf.byteLength).join(','))
      .digest('hex');
    cacheFile = path.join(process.cwd(), '.astro', 'og-cache', `${fingerprint}.png`);
    try {
      if (fs.existsSync(cacheFile)) {
        return fs.readFileSync(cacheFile);
      }
    } catch {
      // Ignore transient filesystem read errors and re-render cleanly.
    }
  }

  const fontOptions: NonNullable<ResvgRenderOptions['font']> & { fontBuffers?: Buffer[] } = {
    fontBuffers,
    loadSystemFonts: useSystemFonts,
    defaultFontFamily: typography.primaryFamily,
    sansSerifFamily: typography.primaryFamily,
  };

  const resvg = new Resvg(svg, { font: fontOptions });

  const buffer = Buffer.from(resvg.render().asPng());
  if (cacheFile) {
    try {
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, buffer);
    } catch {
      // Ignore read-only filesystems or cache write failures cleanly.
    }
  }
  return buffer;
}

