import clientLocales from '../../client/locales.json';

export type Locale = import('@/paraglide/runtime').Locale;

export const LOCALES = clientLocales.locales as readonly Locale[];

export const DEFAULT_LOCALE: Locale = clientLocales.defaultLocale as Locale;

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

type LocaleCalendar = 'persian' | 'gregorian' | 'islamic' | 'islamic-umalqura';

export interface LocaleMeta {
  dir: 'ltr' | 'rtl';
  htmlLang: string;
  name: string;
  fontFamily: string;
  calendar?: LocaleCalendar;
}

export const LOCALE_METADATA: Record<Locale, LocaleMeta> =
  clientLocales.metadata as Record<Locale, LocaleMeta>;

const FALLBACK_LOCALE_META: Record<string, LocaleMeta> = {
  en: {
    dir: 'ltr',
    htmlLang: 'en',
    name: 'English',
    fontFamily: "'Plus Jakarta Sans Variable', system-ui, sans-serif",
    calendar: 'gregorian',
  },
  fa: {
    dir: 'rtl',
    htmlLang: 'fa',
    name: 'فارسی',
    fontFamily: "'Vazirmatn Variable', system-ui, sans-serif",
    calendar: 'persian',
  },
  ar: {
    dir: 'rtl',
    htmlLang: 'ar',
    name: 'العربية',
    fontFamily: "'Noto Sans Arabic Variable', system-ui, sans-serif",
    calendar: 'islamic-umalqura',
  },
  de: {
    dir: 'ltr',
    htmlLang: 'de',
    name: 'Deutsch',
    fontFamily: "'Plus Jakarta Sans Variable', system-ui, sans-serif",
    calendar: 'gregorian',
  },
};

const RTL_LANG_PREFIXES = new Set(['ar', 'dv', 'fa', 'he', 'iw', 'ku', 'ps', 'sd', 'ug', 'ur', 'yi']);

export function getLocaleMeta(locale: Locale | string): LocaleMeta {
  const configured = (LOCALE_METADATA as Record<string, LocaleMeta | undefined>)[locale];
  if (configured) return configured;

  const base = String(locale).split(/[-_]/)[0].toLowerCase();
  if (FALLBACK_LOCALE_META[locale]) return FALLBACK_LOCALE_META[locale];
  if (FALLBACK_LOCALE_META[base]) return FALLBACK_LOCALE_META[base];

  const isRtl = RTL_LANG_PREFIXES.has(base);
  return {
    dir: isRtl ? 'rtl' : 'ltr',
    htmlLang: locale,
    name: locale,
    fontFamily: isRtl
      ? "'Noto Sans Arabic Variable', system-ui, sans-serif"
      : "'Plus Jakarta Sans Variable', system-ui, sans-serif",
    calendar: 'gregorian',
  };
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
