import { describe, it, expect } from 'vitest';
import { getCategoryLabel, getCollectionCategoryLabel, getTagLabel } from './taxonomy';
import { DEFAULT_LOCALE, LOCALES, isLocale, type Locale } from '@/i18n/locales';
import * as m from '@/paraglide/messages';

const altLocale: Locale = LOCALES.find((locale) => locale !== DEFAULT_LOCALE) ?? DEFAULT_LOCALE;
const messagesRecord = m as unknown as Record<string, ((params: Record<string, never>, options: { locale: Locale }) => string) | undefined>;

function expectCategoryIfActive(key: string, code: string, fallback: string) {
  if (!isLocale(code)) return;
  const fn = messagesRecord[`blog_category_${key}`];
  const expected = typeof fn === 'function' ? fn({}, { locale: code }) : fallback;
  expect(getCategoryLabel(key, code)).toBe(expected);
  expect(getCategoryLabel(key, code).trim().length).toBeGreaterThan(0);
}

function expectTagIfActive(key: string, code: string, fallback: string) {
  if (!isLocale(code)) return;
  const fn = messagesRecord[`blog_tag_${key}`];
  const expected = typeof fn === 'function' ? fn({}, { locale: code }) : fallback;
  expect(getTagLabel(key, code)).toBe(expected);
  expect(getTagLabel(key, code).trim().length).toBeGreaterThan(0);
}

describe('src/libs/content/taxonomy.ts', () => {
  it('resolves localized category labels when present in dictionaries, or falls back cleanly', () => {
    expectCategoryIfActive('engineering', DEFAULT_LOCALE, 'Engineering');
    expectCategoryIfActive('engineering', altLocale, 'Engineering');
    expectCategoryIfActive('guides', DEFAULT_LOCALE, 'Guides');
  });

  it('resolves collection category labels via shared taxonomy dictionaries or humanized fallback', () => {
    expect(getCollectionCategoryLabel('projects', 'engineering', DEFAULT_LOCALE)).toBe(
      getCategoryLabel('engineering', DEFAULT_LOCALE)
    );
    expect(getCollectionCategoryLabel('projects', 'industrial-audit', DEFAULT_LOCALE)).toBe(
      'Industrial Audit'
    );
  });

  it('resolves localized tag labels when present in dictionaries, or falls back cleanly', () => {
    expectTagIfActive('i18n', DEFAULT_LOCALE, 'I18n');
    expectTagIfActive('rtl', altLocale, 'Rtl');
  });

  it('falls back to a humanized key when no message exists', () => {
    expect(getCategoryLabel('design-systems', DEFAULT_LOCALE)).toBe('Design Systems');
    expect(getTagLabel('zero-config', altLocale)).toBe('Zero Config');
  });

  it('returns a non-empty label for every locale', () => {
    for (const locale of LOCALES) {
      expect(getCategoryLabel('engineering', locale).trim().length).toBeGreaterThan(0);
      expect(getTagLabel('astro', locale).trim().length).toBeGreaterThan(0);
    }
  });
});
