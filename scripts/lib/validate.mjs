import fs from 'node:fs';
import path from 'node:path';
import {
  COLLECTION_KEY_RE,
  CUSTOM_OG_FONT_EXTS,
  PLACEHOLDER_SITE_URL_PATTERN,
  PLACEHOLDER_SOCIAL_URL_PATTERN,
  SAFE_GROUP_RE,
  SAFE_LOCALE_RE,
} from './schema-rules.mjs';

export {
  ALLOWED_ASSET_EXTS,
  ALLOWED_LOGO_MIMES,
  ALLOWED_UPLOAD_ASSET_MIMES,
  API_PROVIDERS,
  ASPECT_RATIOS,
  BACKDROP_VARIANTS,
  BRAND_PRESET_KEYS,
  BUSINESS_TYPES,
  CARD_LAYOUTS,
  CLARITY_ID_RE,
  COLLECTION_BASE_RE,
  COLLECTION_HERO_MODES,
  COLLECTION_KEY_RE,
  COOKIE_KEY_RE,
  CUSTOM_OG_FONT_EXTS,
  EMAIL_RE,
  FIELD_TYPES,
  FILTER_MODES,
  FILTER_PARAM_RE,
  FILTER_SORTS,
  FOOTER_SLOT_MODES,
  GA4_ID_RE,
  GTM_ID_RE,
  HERO_BACKGROUNDS,
  HERO_LAYOUTS,
  HERO_OVERLAYS,
  HERO_SURFACES,
  HEX_COLOR_RE,
  ITEM_CHILDREN_DISPLAY_MODES,
  MENU_DISPLAY_MODES,
  MOTION_MOBILE_BEHAVIORS,
  PLACEHOLDER_SITE_URL_PATTERN,
  PLACEHOLDER_SOCIAL_URL_PATTERN,
  QUICK_CONTACT_CHANNELS,
  SAFE_FIELD_NAME_RE,
  SAFE_GROUP_RE,
  SAFE_I18N_KEY_RE,
  SAFE_KEY_RE,
  SAFE_LOCALE_RE,
  SAFE_MENU_ID_RE,
  SAFE_PKG_NAME_RE,
  SLUG_PART_RE,
  SOCIAL_CARD_MODES,
  TAXONOMY_KEY_RE,
  THEME_MODES,
  TOP_BANNER_DISMISS_MODES,
  TOP_BANNER_VARIANTS,
  TYPOGRAPHY_LETTER_SPACING_MODES,
  TYPOGRAPHY_PRESET_KEYS,
  UUID_RE,
  VALID_API_PROVIDERS,
  VALID_ASPECT_RATIOS,
  VALID_BACKDROP_VARIANTS,
  VALID_BANNER_DISMISS_MODES,
  VALID_BANNER_VARIANTS,
  VALID_BUSINESS_TYPES,
  VALID_CARD_LAYOUTS,
  VALID_COLLECTION_HERO_MODES,
  VALID_CONTAINER_VALUES,
  VALID_FIELD_TYPES,
  VALID_FILTER_MODES,
  VALID_FILTER_SORTS,
  VALID_FOOTER_SLOT_MODES,
  VALID_HERO_BACKGROUNDS,
  VALID_HERO_LAYOUTS,
  VALID_HERO_OVERLAYS,
  VALID_HERO_SURFACES,
  VALID_HERO_VALUES,
  VALID_ITEM_CHILDREN_DISPLAY,
  VALID_LOGO_EXTS,
  VALID_MENU_DISPLAY_MODES,
  VALID_MOBILE_BEHAVIORS,
  VALID_QUICK_CONTACT_CHANNELS,
  VALID_ROBOTS_POLICIES,
  VALID_SOCIAL_CARD_MODES,
  VALID_THEME_MODES,
  assertSafeGroupKey,
  assertSafeKey,
  assertSafeLocale,
  assertValidHttpUrl,
  collectHttpUrlError,
  isPlainObject,
  isUnsafeProtocolHref,
  isValidPageSlug,
  isValidSlug,
} from './schema-rules.mjs';

/**
 * @param {string} value
 * @param {string} [label]
 * @returns {string | null} An error message, or `null` when the key is safe.
 */
export function entryKeyError(value, label = 'entry key') {
  if (!value) return `❌ Missing ${label}.`;
  if (!SAFE_GROUP_RE.test(value)) {
    return (
      `❌ Invalid ${label} "${value}". Use letters, digits, hyphens, or underscores — ` +
      'no slashes, dots, or ".." segments.'
    );
  }
  return null;
}

/**
 * @param {string} value
 * @returns {string | null}
 */
export function collectionError(value) {
  if (!value) return '❌ Missing collection name.';
  if (!COLLECTION_KEY_RE.test(value)) {
    return `❌ Invalid collection "${value}". Use lowercase letters, digits, and hyphens.`;
  }
  return null;
}

/**
 * @param {string} value
 * @param {string} [label]
 * @returns {string | null}
 */
export function localeCodeError(value, label = 'locale') {
  if (!value) return `❌ Missing ${label}.`;
  if (!SAFE_LOCALE_RE.test(value)) {
    return `❌ Invalid ${label} "${value}". Use a locale code such as "en", "fa", or "pt-BR".`;
  }
  return null;
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isPlaceholderSocialUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return Boolean(trimmed) && PLACEHOLDER_SOCIAL_URL_PATTERN.test(trimmed);
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isPlaceholderSiteUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return Boolean(trimmed) && PLACEHOLDER_SITE_URL_PATTERN.test(trimmed);
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isTruthyEnvFlag(value) {
  return ['1', 'true', 'yes'].includes(String(value ?? '').trim().toLowerCase());
}

/**
 * @param {unknown} name
 * @returns {boolean}
 */
export function isStarterBrandName(name) {
  const clean = typeof name === 'string' ? name : '';
  return /starter|template/i.test(clean) || clean === 'Astro i18n Starter';
}

/**
 * @param {unknown} author
 * @returns {boolean}
 */
export function isDefaultSiteAuthor(author) {
  const clean = String(author ?? '').trim();
  return !clean || clean === 'Astro Starter Team';
}

/**
 * Reads a single variable from a `.env`-style file without mutating `process.env`.
 *
 * @param {string} filePath
 * @param {string} key
 * @returns {string | undefined}
 */
function readEnvFileValue(filePath, key) {
  if (!fs.existsSync(filePath)) return undefined;
  let result;
  for (const rawLine of fs.readFileSync(filePath, 'utf-8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match || match[1] !== key) continue;
    const value = match[2].trim();
    const quote = value[0];
    if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) {
      result = value.slice(1, -1);
      continue;
    }
    const comment = value.indexOf(' #');
    result = comment === -1 ? value : value.slice(0, comment).trim();
  }
  return result;
}

/**
 * Reads a key across Vite/Astro `.env*` precedence files in `rootDir`.
 *
 * @param {string} rootDir
 * @param {string} key
 * @param {string} [mode='production']
 * @returns {string | undefined}
 */
export function readDotEnvValue(rootDir, key, mode = 'production') {
  let value;
  for (const file of ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`]) {
    const found = readEnvFileValue(path.join(rootDir, file), key);
    if (found !== undefined) value = found;
  }
  return value;
}

/**
 * Resolves an effective env value preferring non-empty `env[key]` over `.env*` files.
 *
 * @param {string} rootDir
 * @param {string} key
 * @param {Record<string, string | undefined>} [env=process.env]
 * @param {string} [mode='production']
 * @returns {string}
 */
export function readEffectiveEnvValue(rootDir, key, env = process.env, mode = 'production') {
  if (env?.[key] !== undefined && String(env[key]).trim() !== '') {
    return String(env[key]).trim();
  }
  const fromFile = readDotEnvValue(rootDir, key, mode);
  return fromFile !== undefined ? String(fromFile).trim() : '';
}

/**
 * Validates and confines a custom OG font file (`brand.ogFontPath` / `typography.ogFontPath`)
 * to the workspace root (or `public/` when leading-slash relative) and `.ttf`/`.otf`/`.woff2`.
 *
 * @param {unknown} rawFont
 * @param {string} rootDir
 */
export function validateCustomOgFontPath(rawFont, rootDir) {
  const cleanFont = typeof rawFont === 'string' ? rawFont.trim() : String(rawFont ?? '').trim();
  if (!cleanFont) return { empty: true, ok: true, cleanFont: '' };

  const trimmedRel = cleanFont.replace(/^\/+/, '');
  const resolvedRoot = path.resolve(rootDir);
  const publicRoot = path.resolve(resolvedRoot, 'public');
  const candidates = [
    { base: resolvedRoot, file: path.resolve(resolvedRoot, trimmedRel) },
    ...(cleanFont.startsWith('/') ? [{ base: publicRoot, file: path.resolve(publicRoot, trimmedRel) }] : []),
  ].filter((c) => c.file.startsWith(c.base + path.sep));

  const match = candidates.find((c) => fs.existsSync(c.file) && fs.statSync(c.file).isFile());
  if (!match) {
    return { empty: false, ok: false, cleanFont, reason: 'missing' };
  }

  const ext = path.extname(match.file).toLowerCase();
  if (!CUSTOM_OG_FONT_EXTS.has(ext)) {
    return { empty: false, ok: false, cleanFont, file: match.file, ext, reason: 'format' };
  }

  return { empty: false, ok: true, cleanFont, file: match.file, ext };
}
