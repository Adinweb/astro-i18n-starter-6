/**
 * Pure ISO date (`YYYY-MM-DD`) and ISO datetime schedule helpers shared by
 * config validation (`app.ts`), build-time top banner filtering
 * (`SiteTopBanner.astro`), browser runtime evaluation, and Studio validation.
 */
import {
  isValidScheduleString as rawIsValidScheduleString,
  parseScheduleBound as rawParseScheduleBound,
} from '../../../scripts/lib/schedule.mjs';

export function isValidScheduleString(value: string): boolean {
  return rawIsValidScheduleString(value);
}

export function parseScheduleBound(
  value: string | undefined,
  bound: 'start' | 'end'
): number | null {
  return rawParseScheduleBound(value, bound);
}
