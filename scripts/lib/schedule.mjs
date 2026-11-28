// @ts-check
/**
 * Pure ISO date (`YYYY-MM-DD`) and ISO datetime schedule helpers shared by
 * config validation (`src/libs/config/schedule.ts`), build-time top banner
 * filtering, browser runtime evaluation, and Studio validation (`studio-api.mjs`).
 */

export const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const ISO_DATETIME_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/i;

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidScheduleString(value) {
  const trimmed = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
  const dateOnlyMatch = DATE_ONLY_RE.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    return (
      dt.getUTCFullYear() === year &&
      dt.getUTCMonth() === month - 1 &&
      dt.getUTCDate() === day
    );
  }
  if (!ISO_DATETIME_RE.test(trimmed)) return false;
  return Number.isFinite(Date.parse(trimmed));
}

/**
 * @param {unknown} value
 * @param {'start' | 'end'} bound
 * @returns {number | null}
 */
export function parseScheduleBound(value, bound) {
  const trimmed = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
  if (!trimmed) return null;
  const target = DATE_ONLY_RE.test(trimmed)
    ? bound === 'start'
      ? `${trimmed}T00:00:00.000Z`
      : `${trimmed}T23:59:59.999Z`
    : trimmed;
  const ms = Date.parse(target);
  return Number.isFinite(ms) ? ms : null;
}
