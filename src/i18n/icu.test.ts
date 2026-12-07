import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, it, expect } from 'vitest';
import * as m from '@/paraglide/messages';
import { compileMessages } from '../../scripts/lib/compile-messages.mjs';
import { DEFAULT_LOCALE, LOCALES } from './locales';

const SCHEMA_URL = 'https://inlang.com/schema/inlang-message-format';

describe('ICU Plurals and Selectordinal', () => {
  describe('active locale bundle sanity (client/locales.json agnostic)', () => {
    it('formats singular and plural distinctly for every active locale', () => {
      for (const locale of LOCALES) {
        const one = `${m.items_count({ count: 1 }, { locale })}`;
        const five = `${m.items_count({ count: 5 }, { locale })}`;
        expect(one.trim().length).toBeGreaterThan(0);
        expect(five.trim().length).toBeGreaterThan(0);
        expect(one).not.toBe(five);
      }
    });

    it('formats ordinals for the active default locale', () => {
      const first = `${m.position_ordinal({ pos: 1 }, { locale: DEFAULT_LOCALE })}`;
      const fifth = `${m.position_ordinal({ pos: 5 }, { locale: DEFAULT_LOCALE })}`;
      expect(first).toContain('1');
      expect(fifth).toContain('5');
    });
  });

  describe('isolated synthetic Paraglide ICU fixture (EN, DE, FA, AR)', () => {
    it('compiles and formats plurals and selectordinals across EN, DE, FA, and AR independently of live client/locales.json', async () => {
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'icu-isolated-'));
      try {
        fs.mkdirSync(path.join(tmpRoot, 'client', 'messages'), { recursive: true });
        fs.mkdirSync(path.join(tmpRoot, 'messages', 'core'), { recursive: true });

        fs.writeFileSync(
          path.join(tmpRoot, 'client', 'locales.json'),
          JSON.stringify(
            {
              defaultLocale: 'en',
              locales: ['en', 'de', 'fa', 'ar'],
              metadata: {
                en: { dir: 'ltr', htmlLang: 'en', name: 'English', typography: { bodyPreset: 'system' } },
                de: { dir: 'ltr', htmlLang: 'de', name: 'Deutsch', typography: { bodyPreset: 'system' } },
                fa: { dir: 'rtl', htmlLang: 'fa', name: 'فارسی', typography: { bodyPreset: 'vazirmatn' } },
                ar: { dir: 'rtl', htmlLang: 'ar', name: 'العربية', typography: { bodyPreset: 'noto-arabic' } },
              },
            },
            null,
            2
          ),
          'utf-8'
        );

        const makeIcuDict = (
          itemsVariants: Array<{ match: Record<string, string>; pattern: string }>,
          ordinalVariants: Array<{ match: Record<string, string>; pattern: string }>
        ) => ({
          $schema: SCHEMA_URL,
          items_count: itemsVariants.map((v) => ({
            declarations: ['input count', 'local countPlural = count: plural'],
            selectors: ['countPlural'],
            match: v.match,
          })).reduce(
            (acc, entry, idx) => {
              if (idx === 0) {
                return [
                  {
                    declarations: ['input count', 'local countPlural = count: plural'],
                    selectors: ['countPlural'],
                    match: Object.fromEntries(
                      itemsVariants.map((item) => [
                        `countPlural=${item.match.key}`,
                        item.pattern,
                      ])
                    ),
                  },
                ];
              }
              void entry;
              return acc;
            },
            [] as Array<Record<string, unknown>>
          ),
          position_ordinal: [
            {
              declarations: ['input pos', 'local posOrdinal = pos: plural type=ordinal'],
              selectors: ['posOrdinal'],
              match: Object.fromEntries(
                ordinalVariants.map((ord) => [`posOrdinal=${ord.match.key}`, ord.pattern])
              ),
            },
          ],
        });

        fs.writeFileSync(
          path.join(tmpRoot, 'messages', 'core', 'en.json'),
          JSON.stringify(
            makeIcuDict(
              [
                { match: { key: 'one' }, pattern: '{count} item' },
                { match: { key: '*' }, pattern: '{count} items' },
              ],
              [
                { match: { key: 'one' }, pattern: '{pos}st' },
                { match: { key: 'two' }, pattern: '{pos}nd' },
                { match: { key: 'few' }, pattern: '{pos}rd' },
                { match: { key: '*' }, pattern: '{pos}th' },
              ]
            ),
            null,
            2
          ),
          'utf-8'
        );

        fs.writeFileSync(
          path.join(tmpRoot, 'messages', 'core', 'fa.json'),
          JSON.stringify(
            makeIcuDict(
              [
                { match: { key: 'one' }, pattern: '{count} مورد' },
                { match: { key: '*' }, pattern: '{count} مورد' },
              ],
              [{ match: { key: '*' }, pattern: '{pos}م' }]
            ),
            null,
            2
          ),
          'utf-8'
        );

        fs.writeFileSync(
          path.join(tmpRoot, 'client', 'messages', 'de.json'),
          JSON.stringify(
            makeIcuDict(
              [
                { match: { key: 'one' }, pattern: '{count} Element' },
                { match: { key: '*' }, pattern: '{count} Elemente' },
              ],
              [{ match: { key: '*' }, pattern: '{pos}.' }]
            ),
            null,
            2
          ),
          'utf-8'
        );

        fs.writeFileSync(
          path.join(tmpRoot, 'client', 'messages', 'ar.json'),
          JSON.stringify(
            makeIcuDict(
              [
                { match: { key: 'zero' }, pattern: 'لا توجد عناصر ({count})' },
                { match: { key: 'one' }, pattern: 'عنصر واحد ({count})' },
                { match: { key: 'two' }, pattern: 'عنصران ({count})' },
                { match: { key: '*' }, pattern: '{count} عناصر' },
              ],
              [{ match: { key: '*' }, pattern: 'المرتبة {pos}' }]
            ),
            null,
            2
          ),
          'utf-8'
        );

        compileMessages(tmpRoot);

        const itemsUrl = pathToFileURL(
          path.join(tmpRoot, 'src', 'paraglide', 'messages', 'items_count.js')
        ).href;
        const ordinalUrl = pathToFileURL(
          path.join(tmpRoot, 'src', 'paraglide', 'messages', 'position_ordinal.js')
        ).href;

        const { items_count } = (await import(itemsUrl)) as {
          items_count: (inputs: { count: number }, opts?: { locale?: string }) => string;
        };
        const { position_ordinal } = (await import(ordinalUrl)) as {
          position_ordinal: (inputs: { pos: number }, opts?: { locale?: string }) => string;
        };

        // Plurals across EN, DE, FA, AR
        expect(items_count({ count: 1 }, { locale: 'en' })).toBe('1 item');
        expect(items_count({ count: 2 }, { locale: 'en' })).toBe('2 items');
        expect(items_count({ count: 0 }, { locale: 'en' })).toBe('0 items');

        expect(items_count({ count: 1 }, { locale: 'de' })).toBe('1 Element');
        expect(items_count({ count: 5 }, { locale: 'de' })).toBe('5 Elemente');

        expect(items_count({ count: 1 }, { locale: 'fa' })).toBe('1 مورد');
        expect(items_count({ count: 10 }, { locale: 'fa' })).toBe('10 مورد');

        expect(items_count({ count: 1 }, { locale: 'ar' })).toBe('عنصر واحد (1)');
        expect(items_count({ count: 5 }, { locale: 'ar' })).toBe('5 عناصر');

        // Selectordinals across EN, DE, FA, AR
        expect(position_ordinal({ pos: 1 }, { locale: 'en' })).toBe('1st');
        expect(position_ordinal({ pos: 2 }, { locale: 'en' })).toBe('2nd');
        expect(position_ordinal({ pos: 3 }, { locale: 'en' })).toBe('3rd');
        expect(position_ordinal({ pos: 4 }, { locale: 'en' })).toBe('4th');
        expect(position_ordinal({ pos: 21 }, { locale: 'en' })).toBe('21st');

        expect(position_ordinal({ pos: 1 }, { locale: 'de' })).toBe('1.');
        expect(position_ordinal({ pos: 2 }, { locale: 'de' })).toBe('2.');

        expect(position_ordinal({ pos: 1 }, { locale: 'fa' })).toBe('1م');
        expect(position_ordinal({ pos: 5 }, { locale: 'fa' })).toBe('5م');

        expect(position_ordinal({ pos: 1 }, { locale: 'ar' })).toContain('1');
      } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
    }, 30_000);
  });
});
