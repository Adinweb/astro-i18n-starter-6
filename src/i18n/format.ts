/**
 * Pure locale-aware number and date formatters shared by server templates and
 * browser scripts. Uses native `Intl` APIs with Persian Solar Hijri (`persian`)
 * calendar and native digits (`fa-IR` / `ar-u-nu-arab`) out of the box.
 */

import clientLocales from '../../client/locales.json';

export type LocaleCalendar = 'persian' | 'gregorian' | 'islamic' | 'islamic-umalqura';

const numberFormatters = new Map<string, Intl.NumberFormat>();
const yearFormatters = new Map<string, Intl.NumberFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();
const dateTimeFormatters = new Map<string, Intl.DateTimeFormat>();

const metadataByLocale = (clientLocales.metadata ?? {}) as Record<
  string,
  { calendar?: string } | undefined
>;

function resolveNumberLocale(locale: string): string {
  const primary = locale.split(/[-_]/)[0]?.toLowerCase() ?? 'en';
  if (primary === 'fa') return 'fa-IR';
  if (primary === 'ar') return 'ar-u-nu-arab';
  return locale || 'en';
}

export type LocaleCalendarMetadataMap = Record<string, { calendar?: string } | undefined>;

export function resolveLocaleCalendar(
  locale: string,
  calendarOverride?: LocaleCalendar,
  metadataOverride?: LocaleCalendarMetadataMap
): LocaleCalendar {
  if (calendarOverride) return calendarOverride;
  const sourceMetadata = metadataOverride ?? metadataByLocale;
  const configured = sourceMetadata[locale]?.calendar;
  if (
    configured === 'persian' ||
    configured === 'gregorian' ||
    configured === 'islamic' ||
    configured === 'islamic-umalqura'
  ) {
    return configured;
  }
  const primary = locale.split(/[-_]/)[0]?.toLowerCase() ?? 'en';
  if (primary === 'fa' || primary === 'prs') return 'persian';
  return 'gregorian';
}

function resolveDateLocale(
  locale: string,
  calendarOverride?: LocaleCalendar,
  metadataOverride?: LocaleCalendarMetadataMap
): string {
  const primary = locale.split(/[-_]/)[0]?.toLowerCase() ?? 'en';
  const calendar = resolveLocaleCalendar(locale, calendarOverride, metadataOverride);
  const intlCal = calendar === 'gregorian' ? 'gregory' : calendar;
  if (primary === 'fa') return `fa-IR-u-ca-${intlCal}`;
  if (primary === 'ar') return `ar-u-ca-${intlCal}-nu-arab`;
  return intlCal === 'gregory' ? locale || 'en' : `${locale || 'en'}-u-ca-${intlCal}`;
}

/**
 * Formats an integer or decimal in the numeral system of `locale`
 * (e.g. `۳` in Persian, `٣` in Arabic, `3` in English/German/French).
 */
export function formatNumber(value: number, locale: string): string {
  const resolved = resolveNumberLocale(locale);
  let formatter = numberFormatters.get(resolved);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat(resolved);
    } catch {
      formatter = new Intl.NumberFormat('en');
    }
    numberFormatters.set(resolved, formatter);
  }
  return formatter.format(value);
}

/**
 * Formats a calendar year without a thousands separator, in the numeral system
 * of `locale`: `2026` in English, `۲۰۲۶` in Persian. `formatNumber` groups
 * digits and would render a year as `2,026`.
 */
export function formatYear(year: number, locale: string): string {
  const resolved = resolveNumberLocale(locale);
  let formatter = yearFormatters.get(resolved);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat(resolved, { useGrouping: false });
    } catch {
      formatter = new Intl.NumberFormat('en', { useGrouping: false });
    }
    yearFormatters.set(resolved, formatter);
  }
  return formatter.format(year);
}

/**
 * Formats a UTC publication date in the calendar and script of `locale`.
 * Persian (`fa`) renders in the Solar Hijri (Jalali) calendar with Persian
 * digits; Arabic (`ar`) renders Gregorian month names with Eastern Arabic
 * digits; other locales use their native `Intl` calendar and numerals.
 */
export function formatDate(
  date: Date,
  locale: string,
  monthStyle: 'short' | 'long' = 'short',
  calendarOverride?: LocaleCalendar,
  metadataOverride?: LocaleCalendarMetadataMap
): string {
  const resolved = resolveDateLocale(locale, calendarOverride, metadataOverride);
  const cacheKey = `${resolved}:${monthStyle}`;
  let formatter = dateFormatters.get(cacheKey);
  if (!formatter) {
    const options: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: monthStyle,
      day: 'numeric',
      timeZone: 'UTC',
    };
    try {
      formatter = new Intl.DateTimeFormat(resolved, options);
    } catch {
      formatter = new Intl.DateTimeFormat('en', options);
    }
    dateFormatters.set(cacheKey, formatter);
  }
  return formatter.format(date);
}

/**
 * Formats a local date-time (e.g. an appointment slot) in the calendar and
 * numeral system of `locale` (Solar Hijri for `fa`, Eastern Arabic numerals
 * for `ar`, or per-locale `calendar` setting in `client/locales.json`).
 */
export function formatDateTime(
  date: Date,
  locale: string,
  calendarOverride?: LocaleCalendar,
  metadataOverride?: LocaleCalendarMetadataMap
): string {
  const resolved = resolveDateLocale(locale, calendarOverride, metadataOverride);
  let formatter = dateTimeFormatters.get(resolved);
  if (!formatter) {
    const options: Intl.DateTimeFormatOptions = {
      dateStyle: 'medium',
      timeStyle: 'short',
    };
    try {
      formatter = new Intl.DateTimeFormat(resolved, options);
    } catch {
      formatter = new Intl.DateTimeFormat('en', options);
    }
    dateTimeFormatters.set(resolved, formatter);
  }
  return formatter.format(date);
}
