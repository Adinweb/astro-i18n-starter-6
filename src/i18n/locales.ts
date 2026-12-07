import clientLocales from '../../client/locales.json';
import themePresets from '../libs/config/theme-presets.json';
import {
  normalizeLocaleTypography as normalizeLocaleTypographyRaw,
  resolveDefaultLocaleTypography as resolveDefaultLocaleTypographyRaw,
} from '../../scripts/lib/brand-fonts.mjs';

export type Locale = import('@/paraglide/runtime').Locale;

export const LOCALES = clientLocales.locales as readonly Locale[];

export const DEFAULT_LOCALE: Locale = clientLocales.defaultLocale as Locale;

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/**
 * Resolves the display order of active locales given an optional preferred
 * sequence (e.g. `siteConfig.ui.languageSwitcherOrder`). Any configured
 * unknown or duplicate codes are ignored, and any remaining active locales not
 * explicitly listed are appended in their `LOCALES` order.
 */
export function resolveLocaleOrder(
  locales: readonly Locale[] = LOCALES,
  preferredOrder?: readonly string[]
): Locale[] {
  if (!preferredOrder || preferredOrder.length === 0) return [...locales];
  const availableSet = new Set<string>(locales);
  const seen = new Set<string>();
  const ordered: Locale[] = [];

  for (const raw of preferredOrder) {
    const code = typeof raw === 'string' ? raw.trim() : '';
    if (code && availableSet.has(code) && !seen.has(code)) {
      seen.add(code);
      ordered.push(code as Locale);
    }
  }

  for (const loc of locales) {
    if (!seen.has(loc)) {
      seen.add(loc);
      ordered.push(loc);
    }
  }

  return ordered;
}

type LocaleCalendar = 'persian' | 'gregorian' | 'islamic' | 'islamic-umalqura';
export type TypographyPresetKey = keyof typeof themePresets.typographyPresets;
export type LetterSpacingMode = 'zero' | 'natural';

export interface LocaleTypography {
  bodyPreset: TypographyPresetKey;
  displayPreset?: TypographyPresetKey;
  weights?: number[];
  italic?: boolean;
  opsz?: boolean;
  lineHeight?: number;
  letterSpacing?: LetterSpacingMode;
  ogFontPath?: string;
}

export interface ResolvedLocaleTypography {
  bodyPreset: TypographyPresetKey;
  displayPreset: TypographyPresetKey;
  bodyStack: string;
  displayStack: string;
  weights: number[];
  italic: boolean;
  opsz: boolean;
  lineHeight: number;
  letterSpacing: LetterSpacingMode;
  ogFontPath?: string;
}

export interface LocaleMeta {
  dir: 'ltr' | 'rtl';
  htmlLang: string;
  name: string;
  calendar?: LocaleCalendar;
  typography?: LocaleTypography;
  fontFamily: string;
}

export function resolveDefaultLocaleTypography(
  locale: string,
  dir: 'ltr' | 'rtl' = 'ltr'
): LocaleTypography {
  return resolveDefaultLocaleTypographyRaw(locale, dir) as LocaleTypography;
}

export function resolveLocaleTypography(
  locale: string,
  meta?: Partial<LocaleMeta>
): ResolvedLocaleTypography {
  const n = normalizeLocaleTypographyRaw(locale, meta, themePresets);
  return {
    bodyPreset: n.bodyPreset as TypographyPresetKey,
    displayPreset: n.displayPreset as TypographyPresetKey,
    bodyStack: (n.bodySpec as { body?: string })?.body ?? "system-ui, sans-serif",
    displayStack:
      (n.displaySpec as { display?: string; body?: string })?.display ??
      (n.bodySpec as { body?: string })?.body ??
      "system-ui, sans-serif",
    weights: n.weights,
    italic: n.italic,
    opsz: n.opsz,
    lineHeight: n.lineHeight,
    letterSpacing: n.letterSpacing,
    ...(n.ogFontPath ? { ogFontPath: n.ogFontPath } : {}),
  };
}

function hydrateLocaleMeta(
  locale: string,
  rawMeta: Record<string, unknown>
): LocaleMeta {
  const dir: 'ltr' | 'rtl' = rawMeta.dir === 'rtl' ? 'rtl' : 'ltr';
  const resolvedTypo = resolveLocaleTypography(locale, {
    dir,
    typography: rawMeta.typography as LocaleTypography | undefined,
  });
  const typography: LocaleTypography = {
    bodyPreset: resolvedTypo.bodyPreset,
    ...(resolvedTypo.displayPreset !== resolvedTypo.bodyPreset
      ? { displayPreset: resolvedTypo.displayPreset }
      : {}),
    weights: resolvedTypo.weights,
    italic: resolvedTypo.italic,
    opsz: resolvedTypo.opsz,
    lineHeight: resolvedTypo.lineHeight,
    letterSpacing: resolvedTypo.letterSpacing,
    ...(resolvedTypo.ogFontPath ? { ogFontPath: resolvedTypo.ogFontPath } : {}),
  };
  return {
    dir,
    htmlLang: typeof rawMeta.htmlLang === 'string' && rawMeta.htmlLang ? rawMeta.htmlLang : locale,
    name: typeof rawMeta.name === 'string' && rawMeta.name ? rawMeta.name : locale,
    ...(rawMeta.calendar ? { calendar: rawMeta.calendar as LocaleCalendar } : {}),
    typography,
    fontFamily: resolvedTypo.bodyStack,
  };
}

const rawMetadataMap = (clientLocales.metadata ?? {}) as Record<string, Record<string, unknown>>;
const hydratedMetadata: Record<string, LocaleMeta> = {};
for (const [loc, rawMeta] of Object.entries(rawMetadataMap)) {
  if (rawMeta && typeof rawMeta === 'object') {
    hydratedMetadata[loc] = hydrateLocaleMeta(loc, rawMeta);
  }
}

export const LOCALE_METADATA: Record<Locale, LocaleMeta> =
  hydratedMetadata as Record<Locale, LocaleMeta>;

const FALLBACK_LOCALE_META: Record<string, LocaleMeta> = {
  en: hydrateLocaleMeta('en', {
    dir: 'ltr',
    htmlLang: 'en',
    name: 'English',
    calendar: 'gregorian',
  }),
  fa: hydrateLocaleMeta('fa', {
    dir: 'rtl',
    htmlLang: 'fa',
    name: 'فارسی',
    calendar: 'persian',
  }),
  ar: hydrateLocaleMeta('ar', {
    dir: 'rtl',
    htmlLang: 'ar',
    name: 'العربية',
    calendar: 'islamic-umalqura',
  }),
  de: hydrateLocaleMeta('de', {
    dir: 'ltr',
    htmlLang: 'de',
    name: 'Deutsch',
    calendar: 'gregorian',
  }),
};

const RTL_LANG_PREFIXES = new Set(['ar', 'dv', 'fa', 'he', 'iw', 'ku', 'ps', 'sd', 'ug', 'ur', 'yi']);

export function getLocaleMeta(locale: Locale | string): LocaleMeta {
  const configured = (LOCALE_METADATA as Record<string, LocaleMeta | undefined>)[locale];
  if (configured) return configured;

  const base = String(locale).split(/[-_]/)[0].toLowerCase();
  if (FALLBACK_LOCALE_META[locale]) return FALLBACK_LOCALE_META[locale];
  if (FALLBACK_LOCALE_META[base]) return FALLBACK_LOCALE_META[base];

  const isRtl = RTL_LANG_PREFIXES.has(base);
  const dir: 'ltr' | 'rtl' = isRtl ? 'rtl' : 'ltr';
  return hydrateLocaleMeta(String(locale), {
    dir,
    htmlLang: String(locale),
    name: String(locale),
    calendar: 'gregorian',
  });
}

/**
 * Produces the language_TERRITORY form required by og:locale.
 * Uses Intl's likely-subtags data so new locales work without a manual map.
 */
export function getOgLocale(locale: Locale | string): string {
  const { htmlLang } = getLocaleMeta(locale);
  try {
    const maximized = new Intl.Locale(htmlLang).maximize();
    const region = maximized.region;
    return region
      ? `${maximized.language}_${region.toUpperCase()}`
      : htmlLang.replace(/-/g, '_');
  } catch {
    return htmlLang.replace(/-/g, '_');
  }
}
