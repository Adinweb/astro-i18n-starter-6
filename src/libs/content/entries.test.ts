import { describe, it, expect } from 'vitest';
import {
  getPublishedLocaleEntries,
  getSortedLocaleEntries,
  groupPublishedEntries,
  isPublished,
  parseContentEntryId,
  sortByPublishedAtDesc,
  type DatedContentEntry,
} from './entries';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/locales';

const secondaryLocale: Locale | undefined = LOCALES.find((locale) => locale !== DEFAULT_LOCALE);
const unknownLocale = ['xx', 'yy', 'zz'].find((code) => !(LOCALES as readonly string[]).includes(code)) ?? 'xx';

function post(
  id: string,
  publishedAt = '2026-01-01T00:00:00Z',
  draft = false
): DatedContentEntry {
  return { id, data: { publishedAt: new Date(publishedAt), draft } };
}

describe('src/libs/content/entries.ts', () => {
  describe('parseContentEntryId', () => {
    it('splits a group path and its locale', () => {
      expect(parseContentEntryId(`first-post/${DEFAULT_LOCALE}`)).toEqual({
        group: 'first-post',
        locale: DEFAULT_LOCALE,
      });
      expect(parseContentEntryId(`release/2026/${DEFAULT_LOCALE}`)).toEqual({
        group: 'release/2026',
        locale: DEFAULT_LOCALE,
      });
      if (secondaryLocale) {
        expect(parseContentEntryId(`first-post/${secondaryLocale}`)).toEqual({
          group: 'first-post',
          locale: secondaryLocale,
        });
      }
    });

    it('rejects an entry without a locale folder', () => {
      expect(() => parseContentEntryId('first-post')).toThrow(/Invalid content entry ID/);
    });

    it('rejects a locale that is not registered', () => {
      expect(() => parseContentEntryId(`first-post/${unknownLocale}`)).toThrow(
        new RegExp(`Unknown locale "${unknownLocale}"`)
      );
    });
  });

  describe('isPublished', () => {
    it('treats a missing draft flag as published', () => {
      expect(isPublished({ id: `about/${DEFAULT_LOCALE}`, data: {} })).toBe(true);
      expect(isPublished({ id: `about/${DEFAULT_LOCALE}`, data: { draft: false } })).toBe(true);
      expect(isPublished({ id: `about/${DEFAULT_LOCALE}`, data: { draft: true } })).toBe(false);
    });
  });

  describe('sortByPublishedAtDesc', () => {
    it('orders newest first without mutating the input', () => {
      const entries = [
        post(`a/${DEFAULT_LOCALE}`, '2026-01-01T00:00:00Z'),
        post(`b/${DEFAULT_LOCALE}`, '2026-03-01T00:00:00Z'),
        post(`c/${DEFAULT_LOCALE}`, '2026-02-01T00:00:00Z'),
      ];

      expect(sortByPublishedAtDesc(entries).map((entry) => entry.id)).toEqual([
        `b/${DEFAULT_LOCALE}`,
        `c/${DEFAULT_LOCALE}`,
        `a/${DEFAULT_LOCALE}`,
      ]);
      expect(entries.map((entry) => entry.id)).toEqual([
        `a/${DEFAULT_LOCALE}`,
        `b/${DEFAULT_LOCALE}`,
        `c/${DEFAULT_LOCALE}`,
      ]);
    });

    it('breaks ties deterministically by lexical entry ID when timestamps match', () => {
      const forward = [
        post(`zeta/${DEFAULT_LOCALE}`, '2026-05-01T00:00:00Z'),
        post(`alpha/${DEFAULT_LOCALE}`, '2026-05-01T00:00:00Z'),
        post(`middle/${DEFAULT_LOCALE}`, '2026-05-01T00:00:00Z'),
      ];
      const reversed = [...forward].reverse();

      const expected = [
        `alpha/${DEFAULT_LOCALE}`,
        `middle/${DEFAULT_LOCALE}`,
        `zeta/${DEFAULT_LOCALE}`,
      ];
      expect(sortByPublishedAtDesc(forward).map((entry) => entry.id)).toEqual(expected);
      expect(sortByPublishedAtDesc(reversed).map((entry) => entry.id)).toEqual(expected);
    });
  });

  describe('groupPublishedEntries', () => {
    it('skips drafts and groups by group then locale', () => {
      if (secondaryLocale) {
        const grouped = groupPublishedEntries(
          [
            post(`first/${DEFAULT_LOCALE}`),
            post(`first/${secondaryLocale}`),
            post(`second/${secondaryLocale}`),
            post(`draft/${DEFAULT_LOCALE}`, undefined, true),
          ],
          'blog'
        );

        expect([...grouped.keys()]).toEqual(['first', 'second']);
        expect([...grouped.get('first')!.keys()]).toEqual([DEFAULT_LOCALE, secondaryLocale]);
        expect(grouped.get('second')!.has(DEFAULT_LOCALE)).toBe(false);
      } else {
        const grouped = groupPublishedEntries(
          [
            post(`first/${DEFAULT_LOCALE}`),
            post(`second/${DEFAULT_LOCALE}`),
            post(`draft/${DEFAULT_LOCALE}`, undefined, true),
          ],
          'blog'
        );
        expect([...grouped.keys()]).toEqual(['first', 'second']);
        expect([...grouped.get('first')!.keys()]).toEqual([DEFAULT_LOCALE]);
        expect(grouped.has('draft')).toBe(false);
      }
    });

    it('fails on a duplicate group/locale entry', () => {
      expect(() =>
        groupPublishedEntries([post(`first/${DEFAULT_LOCALE}`), post(`first/${DEFAULT_LOCALE}`)], 'blog')
      ).toThrow(new RegExp(`Duplicate blog entry for "first/${DEFAULT_LOCALE}"`));
    });
  });

  describe('locale selection', () => {
    const entries = [
      post(`first/${DEFAULT_LOCALE}`, '2026-01-01T00:00:00Z'),
      post(`second/${DEFAULT_LOCALE}`, '2026-03-01T00:00:00Z'),
      ...(secondaryLocale ? [post(`first/${secondaryLocale}`, '2026-02-01T00:00:00Z')] : []),
      post(`hidden/${DEFAULT_LOCALE}`, '2026-04-01T00:00:00Z', true),
    ];

    it('returns only published entries of the requested locale', () => {
      expect(getPublishedLocaleEntries(entries, DEFAULT_LOCALE).map((entry) => entry.id)).toEqual([
        `first/${DEFAULT_LOCALE}`,
        `second/${DEFAULT_LOCALE}`,
      ]);
      if (secondaryLocale) {
        expect(getPublishedLocaleEntries(entries, secondaryLocale).map((entry) => entry.id)).toEqual([
          `first/${secondaryLocale}`,
        ]);
      }
    });

    it('sorts the locale selection newest first', () => {
      expect(getSortedLocaleEntries(entries, DEFAULT_LOCALE).map((entry) => entry.id)).toEqual([
        `second/${DEFAULT_LOCALE}`,
        `first/${DEFAULT_LOCALE}`,
      ]);
    });
  });
});
