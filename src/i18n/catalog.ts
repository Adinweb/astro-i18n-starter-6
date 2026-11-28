import * as m from '@/paraglide/messages';
import type { Locale } from './locales';

type MessageCatalog = Record<
  string,
  ((params: Record<string, never>, opts: { locale: Locale }) => string) | undefined
>;

/**
 * Looks up a dynamic Paraglide message key at render time without tripping static key checks.
 */
export function lookupCatalog(key: string, locale: Locale): string | null {
  const catalog = m as unknown as MessageCatalog;
  const fn = catalog[key];
  return typeof fn === 'function' ? fn({}, { locale }) : null;
}
