// @ts-check
/**
 * Pure zero-dependency three-tier configuration merge & sanitization helpers.
 *
 * Shared between browser-safe TS defaults (`src/libs/config/defaults.ts`) and
 * Node CLI tools (`scripts/lib/config.mjs`) so sanitization rules and precedence
 * remain a Single Source of Truth without pulling Node APIs or Zod into client JS.
 */

export const CMS_STRIP_EMPTY_STRING_KEYS = new Set([
  'id',
  'variant',
  'icon',
  'startsAt',
  'endsAt',
  'dismissMode',
  'dismissTtlDays',
  'dismissVersion',
  'heightPx',
  'type',
  'status',
  'contactEmail',
]);

export const CMS_LOCALE_MAP_KEYS = new Set([
  'badgeByLocale',
  'messageByLocale',
  'ctaLabelByLocale',
  'ctaHrefByLocale',
  'labels',
  'titles',
  'descriptions',
  'placeholder',
  'allLabel',
]);

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
export function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {number | undefined}
 */
export function coerceFiniteNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

/**
 * Cleans CMS-authored JSON overrides (e.g. `client/cms.json` written by Pages CMS)
 * so omitted/null optional fields or incomplete coordinate/redirect objects never
 * clobber valid defaults or break strict schema validation.
 *
 * @param {unknown} raw
 * @returns {Record<string, unknown>}
 */
export function sanitizeCmsConfig(raw) {
  if (!isPlainObject(raw)) return {};

  /**
   * @param {unknown} node
   * @param {string | undefined} [keyName]
   * @param {string | undefined} [parentKeyName]
   * @returns {unknown}
   */
  const walk = (node, keyName, parentKeyName) => {
    if (node === null || node === undefined) return undefined;

    if (typeof node === 'string') {
      const trimmed = node.trim();
      if (
        trimmed === '' &&
        ((keyName && CMS_STRIP_EMPTY_STRING_KEYS.has(keyName)) ||
          (parentKeyName && CMS_LOCALE_MAP_KEYS.has(parentKeyName)))
      ) {
        return undefined;
      }
      return node;
    }

    if (Array.isArray(node)) {
      const cleaned = node
        .map((item) => walk(item, undefined, keyName))
        .filter((item) => item !== undefined);

      if (keyName === 'redirects') {
        return cleaned.filter((item) => {
          if (!isPlainObject(item)) return false;
          return (
            typeof item.from === 'string' &&
            item.from.trim() !== '' &&
            typeof item.to === 'string' &&
            item.to.trim() !== ''
          );
        });
      }

      if (keyName === 'items') {
        return cleaned.filter((item) => isPlainObject(item));
      }

      return cleaned;
    }

    if (isPlainObject(node)) {
      if (keyName === 'geo') {
        const lat = coerceFiniteNumber(node.lat);
        const lng = coerceFiniteNumber(node.lng);
        if (lat === undefined || lng === undefined) return undefined;
        return { lat, lng };
      }

      /** @type {Record<string, unknown>} */
      const out = {};
      for (const [k, v] of Object.entries(node)) {
        const cleaned = walk(v, k, keyName);
        if (cleaned !== undefined) {
          out[k] = cleaned;
        }
      }
      if (keyName && CMS_LOCALE_MAP_KEYS.has(keyName) && Object.keys(out).length === 0) {
        return undefined;
      }
      return out;
    }

    return node;
  };

  const sanitized = walk(raw, undefined, undefined);
  return isPlainObject(sanitized) ? sanitized : {};
}

/**
 * Recursively deep-merges `override` onto `base`. Arrays and primitives replace wholesale.
 *
 * @template {Record<string, unknown>} T
 * @param {T} base
 * @param {Record<string, unknown>} override
 * @returns {T}
 */
export function deepMergeConfig(base, override) {
  if (!isPlainObject(base)) return /** @type {T} */ (/** @type {unknown} */ (override));
  if (!isPlainObject(override)) return base;

  /** @type {Record<string, unknown>} */
  const result = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (value === undefined) continue;
    const current = result[key];
    if (isPlainObject(value) && isPlainObject(current)) {
      result[key] = deepMergeConfig(current, value);
    } else {
      result[key] = value;
    }
  }
  return /** @type {T} */ (result);
}

/**
 * Produces a sparse diff object containing only values in `next` that differ from `core`.
 *
 * @param {unknown} core
 * @param {unknown} next
 * @returns {Record<string, unknown> | unknown}
 */
export function diffSparseConfig(core, next) {
  if (!isPlainObject(core) || !isPlainObject(next)) {
    return JSON.stringify(core) === JSON.stringify(next) ? undefined : next;
  }

  /** @type {Record<string, unknown>} */
  const diff = {};
  for (const [key, nextVal] of Object.entries(next)) {
    if (nextVal === undefined) continue;
    const coreVal = core[key];
    if (isPlainObject(nextVal) && isPlainObject(coreVal)) {
      const nested = diffSparseConfig(coreVal, nextVal);
      if (isPlainObject(nested) && Object.keys(nested).length > 0) {
        diff[key] = nested;
      }
    } else if (JSON.stringify(coreVal) !== JSON.stringify(nextVal)) {
      diff[key] = nextVal;
    }
  }
  return diff;
}

/**
 * Merges the three configuration layers in strict precedence order:
 * `app.config.json` (core) -> `client/config.json` (developer) -> sanitized `client/cms.json` (client CMS).
 *
 * @template {Record<string, unknown>} T
 * @param {T} core
 * @param {Record<string, unknown>} [client={}]
 * @param {Record<string, unknown>} [cms={}]
 * @returns {T}
 */
export function mergeLayeredConfig(core, client = {}, cms = {}) {
  const withClient = deepMergeConfig(core, client);
  const cleanCms = sanitizeCmsConfig(cms);
  return deepMergeConfig(withClient, cleanCms);
}
