import { describe, it, expect } from 'vitest';
import * as m from '@/paraglide/messages';
import { DEFAULT_LOCALE, LOCALES, type Locale } from './locales';

const hasEn = (LOCALES as readonly string[]).includes('en');
const hasDe = (LOCALES as readonly string[]).includes('de');
const hasFa = (LOCALES as readonly string[]).includes('fa');
const hasAr = (LOCALES as readonly string[]).includes('ar');

describe('ICU Plurals and Selectordinal', () => {
  describe('items_count (Plurals)', () => {
    it('formats singular and plural distinctly for every active locale', () => {
      for (const locale of LOCALES) {
        const one = `${m.items_count({ count: 1 }, { locale })}`;
        const five = `${m.items_count({ count: 5 }, { locale })}`;
        expect(one.trim().length).toBeGreaterThan(0);
        expect(five.trim().length).toBeGreaterThan(0);
        expect(one).not.toBe(five);
      }
    });

    if (hasEn) {
      it('formats singular and plural in English', () => {
        expect(m.items_count({ count: 1 }, { locale: 'en' as Locale })).toBe('1 item');
        expect(m.items_count({ count: 2 }, { locale: 'en' as Locale })).toBe('2 items');
        expect(m.items_count({ count: 0 }, { locale: 'en' as Locale })).toBe('0 items');
      });
    }

    if (hasDe) {
      it('formats singular and plural in German', () => {
        const one = `${m.items_count({ count: 1 }, { locale: 'de' as Locale })}`;
        const five = `${m.items_count({ count: 5 }, { locale: 'de' as Locale })}`;
        expect(one).toContain('1');
        expect(five).toContain('5');
        expect(one).not.toBe(five);
      });
    }

    if (hasFa) {
      it('formats singular and plural in Persian', () => {
        expect(m.items_count({ count: 1 }, { locale: 'fa' as Locale })).toBe('1 مورد');
        expect(m.items_count({ count: 10 }, { locale: 'fa' as Locale })).toBe('10 مورد');
      });
    }

    if (hasAr) {
      it('formats plurals in Arabic', () => {
        const one = `${m.items_count({ count: 1 }, { locale: 'ar' as Locale })}`;
        const five = `${m.items_count({ count: 5 }, { locale: 'ar' as Locale })}`;
        expect(one).toContain('1');
        expect(five).toContain('5');
        expect(one).not.toBe(five);
      });
    }
  });

  describe('position_ordinal (Selectordinal)', () => {
    it('formats ordinals for the default locale', () => {
      const first = `${m.position_ordinal({ pos: 1 }, { locale: DEFAULT_LOCALE })}`;
      const fifth = `${m.position_ordinal({ pos: 5 }, { locale: DEFAULT_LOCALE })}`;
      expect(first).toContain('1');
      expect(fifth).toContain('5');
    });

    if (hasEn) {
      it('formats ordinals in English', () => {
        expect(m.position_ordinal({ pos: 1 }, { locale: 'en' as Locale })).toBe('1st');
        expect(m.position_ordinal({ pos: 2 }, { locale: 'en' as Locale })).toBe('2nd');
        expect(m.position_ordinal({ pos: 3 }, { locale: 'en' as Locale })).toBe('3rd');
        expect(m.position_ordinal({ pos: 4 }, { locale: 'en' as Locale })).toBe('4th');
        expect(m.position_ordinal({ pos: 21 }, { locale: 'en' as Locale })).toBe('21st');
      });
    }

    if (hasDe) {
      it('formats ordinals in German', () => {
        expect(`${m.position_ordinal({ pos: 1 }, { locale: 'de' as Locale })}`).toContain('1');
        expect(`${m.position_ordinal({ pos: 2 }, { locale: 'de' as Locale })}`).toContain('2');
      });
    }

    if (hasFa) {
      it('formats ordinals in Persian', () => {
        expect(m.position_ordinal({ pos: 1 }, { locale: 'fa' as Locale })).toBe('1م');
        expect(m.position_ordinal({ pos: 5 }, { locale: 'fa' as Locale })).toBe('5م');
      });
    }

    if (hasAr) {
      it('formats ordinals in Arabic', () => {
        expect(`${m.position_ordinal({ pos: 1 }, { locale: 'ar' as Locale })}`).toContain('1');
      });
    }
  });
});

