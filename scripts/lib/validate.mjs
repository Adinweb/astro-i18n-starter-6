import fs from 'node:fs';
import path from 'node:path';

/**
 * Argument validation shared by the content and language CLIs.
 *
 * Several commands turn a positional argument into a path (`src/content/<collection>/<key>`,
 * `messages/<locale>.json`) and then delete it. Without validation, a key such as
 * `../blog` escapes the collection and `remove:post ../pages` deletes the whole
 * pages collection. These guards keep every derived path inside the directory it
 * is supposed to describe.
 */

/**
 * Entry keys are folder names of a content group. They allow Unicode letters and
 * digits so localized group keys keep working, but never a path separator, dot,
 * or `..` segment.
 */
const ENTRY_KEY_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u;

/** Collection arguments name a directory directly under `src/content`. */
const COLLECTION_PATTERN = /^[a-z][a-z0-9-]*$/;

/** BCP-47-ish locale codes: `en`, `fa`, `pt-BR`, `zh-Hant-TW`. */
const LOCALE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

/**
 * @param {string} value
 * @param {string} [label]
 * @returns {string | null} An error message, or `null` when the key is safe.
 */
export function entryKeyError(value, label = 'entry key') {
  if (!value) return `❌ Missing ${label}.`;
  if (!ENTRY_KEY_PATTERN.test(value)) {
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
  if (!COLLECTION_PATTERN.test(value)) {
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
  if (!LOCALE_PATTERN.test(value)) {
    return `❌ Invalid ${label} "${value}". Use a locale code such as "en", "fa", or "pt-BR".`;
  }
  return null;
}

export const PLACEHOLDER_SOCIAL_URL_PATTERN =
  /(?:example\.com|(?:github|twitter|x|instagram|linkedin|youtube|facebook)\.com(?:\/in)?\/?$|t\.me\/?$|your[-_]?handle|username)/i;

export const PLACEHOLDER_SITE_URL_PATTERN =
  /(?:^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)|(?:^|[./])example\.(?:com|org|net)(?:[:/?#]|$)|\.example(?:[:/?#]|$))/i;

export const VALID_ROBOTS_POLICIES = ['index', 'staging-noindex'];
const CUSTOM_OG_FONT_EXTS = new Set(['.ttf', '.otf', '.woff2']);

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
 * Validates and confines a custom OG font file (`brand.ogFontPath` / `brand.ogRtlFontPath`)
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
