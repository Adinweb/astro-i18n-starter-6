#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localeConfigPathFor, readLocaleConfig } from './lib/locales.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import {
  collectConfigImageRefs,
  collectSectionAssetRefs,
  findDisallowedClientImageRefs,
  findDisallowedPublicImages,
  isDisallowedPublicImageRef,
  isExistingAssetRef,
  suggestSrcAssetsPath,
} from './lib/image-reference.mjs';
import { collectMdxAssetRefs } from './lib/mdx-sections.mjs';
import { readContentTypes } from './lib/content-types.mjs';
import { readMergedConfig } from './lib/config.mjs';
import {
  TYPOGRAPHY_LETTER_SPACING_MODES,
  TYPOGRAPHY_PRESET_KEYS,
  VALID_HERO_VALUES,
} from './lib/schema-rules.mjs';
import {
  extractMessagePlaceholders,
  readClientMessages,
  readCoreMessages,
  readMergedMessages,
  stripSchema,
} from './lib/merge-messages.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const localeConfig = readLocaleConfig(rootDir);
const LOCALES = localeConfig.locales;
const BASE_LOCALE = localeConfig.defaultLocale || 'en';

const appConfig = readMergedConfig(rootDir);
const CONTENT_TYPES = readContentTypes(appConfig, rootDir);
const CONTENT_TYPE_MAP = new Map(CONTENT_TYPES.map((type) => [type.key, type]));
const ENABLED_CONTENT_BASES = CONTENT_TYPES.filter(
  (type) => type.key !== 'pages' && type.enabled && type.base
).map((type) => type.base);

const args = process.argv.slice(2);
const isQuiet = args.includes('--quiet');
const wantsJson = args.includes('--json');

if (!LOCALES.includes(BASE_LOCALE)) {
  const errMsg = `defaultLocale "${BASE_LOCALE}" is not listed in client/locales.json locales.`;
  if (wantsJson) {
    console.log(JSON.stringify({ ok: false, errors: [errMsg], warnings: [] }, null, 2));
  } else {
    console.error(`❌ FATAL: ${errMsg}`);
  }
  process.exit(1);
}

let hasFatal = false;
let warningCount = 0;
const fatals = [];
const warnings = [];

const logInfo = (...msg) => {
  if (!isQuiet && !wantsJson) console.log(...msg);
};
const logWarn = (msg) => {
  warnings.push(msg);
  warningCount += 1;
  if (!isQuiet && !wantsJson) console.warn(msg);
};

function fatal(message) {
  fatals.push(message);
  if (!wantsJson) console.error(`❌ FATAL: ${message}`);
  hasFatal = true;
}

logInfo('🔍 Running i18n Audit Suite...\n');

// ---------------------------------------------------------------------------
// 1. Locale configuration validation (`client/locales.json`)
// ---------------------------------------------------------------------------
logInfo('--- 1. Locale Configuration (`client/locales.json`) ---');

let localeConfigOk = true;
const recordLocaleFatal = (message) => {
  localeConfigOk = false;
  fatal(message);
};

const localesJsonPath = localeConfigPathFor(rootDir);
if (!fs.existsSync(localesJsonPath)) {
  recordLocaleFatal('Missing client/locales.json');
} else {
  const { locales, defaultLocale, metadata } = localeConfig;

  if (locales.length === 0) {
    recordLocaleFatal('client/locales.json "locales" array is empty');
  }
  if (!defaultLocale || !locales.includes(defaultLocale)) {
    recordLocaleFatal(`defaultLocale (${defaultLocale ?? 'missing'}) must be in locales`);
  }

  for (const locale of locales) {
    const meta = metadata[locale];
    if (!meta) {
      recordLocaleFatal(`client/locales.json metadata is missing "${locale}"`);
      continue;
    }
    if (!meta.dir || !['ltr', 'rtl'].includes(meta.dir)) {
      recordLocaleFatal(`client/locales.json metadata["${locale}"].dir must be "ltr" or "rtl"`);
    }
    if (!meta.htmlLang?.trim()) {
      recordLocaleFatal(`client/locales.json metadata["${locale}"].htmlLang is empty`);
    }
    if (!meta.name?.trim()) {
      recordLocaleFatal(`client/locales.json metadata["${locale}"].name is empty`);
    }
    const typo = meta.typography;
    if (!typo || typeof typo !== 'object') {
      recordLocaleFatal(`client/locales.json metadata["${locale}"].typography is missing`);
    } else {
      if (!typo.bodyPreset || !TYPOGRAPHY_PRESET_KEYS.includes(typo.bodyPreset)) {
        recordLocaleFatal(
          `client/locales.json metadata["${locale}"].typography.bodyPreset "${typo.bodyPreset ?? ''}" is invalid (valid: ${TYPOGRAPHY_PRESET_KEYS.join(', ')})`
        );
      }
      if (typo.displayPreset !== undefined && !TYPOGRAPHY_PRESET_KEYS.includes(typo.displayPreset)) {
        recordLocaleFatal(
          `client/locales.json metadata["${locale}"].typography.displayPreset "${typo.displayPreset}" is invalid (valid: ${TYPOGRAPHY_PRESET_KEYS.join(', ')})`
        );
      }
      if (
        typo.letterSpacing !== undefined &&
        !TYPOGRAPHY_LETTER_SPACING_MODES.includes(typo.letterSpacing)
      ) {
        recordLocaleFatal(
          `client/locales.json metadata["${locale}"].typography.letterSpacing "${typo.letterSpacing}" must be "zero" or "natural"`
        );
      }
      if (
        typo.lineHeight !== undefined &&
        (typeof typo.lineHeight !== 'number' || !Number.isFinite(typo.lineHeight) || typo.lineHeight <= 0.8)
      ) {
        recordLocaleFatal(
          `client/locales.json metadata["${locale}"].typography.lineHeight must be a number greater than 0.8`
        );
      }
    }
  }

  const extraMetadata = Object.keys(metadata).filter((locale) => !locales.includes(locale));
  if (extraMetadata.length) {
    recordLocaleFatal(
      `client/locales.json metadata defines unregistered locales: ${extraMetadata.join(', ')}`
    );
  }

  if (localeConfigOk) {
    logInfo(`✅ client/locales.json defines ${LOCALES.length} valid locale(s) (default: ${BASE_LOCALE}).`);
  }
}

// ---------------------------------------------------------------------------
// 2. Two-tier dictionary parity: `messages/core/` + `client/messages/`
// ---------------------------------------------------------------------------
logInfo('\n--- 2. Dictionary Parity ---');

function messageKeys(dictionary) {
  return Object.keys(dictionary).filter((key) => !key.startsWith('$'));
}

function placeholderSignature(value) {
  return extractMessagePlaceholders(value).join(',');
}

// Check upstream core dictionary parity across its own files (`messages/core/*.json`)
const coreMessagesDir = path.join(rootDir, 'messages', 'core');
if (fs.existsSync(coreMessagesDir)) {
  const coreFiles = fs
    .readdirSync(coreMessagesDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, ''))
    .sort();
  const coreDicts = {};
  for (const loc of coreFiles) {
    try {
      coreDicts[loc] = readCoreMessages(loc, rootDir);
    } catch (error) {
      fatal(`Failed to parse messages/core/${loc}.json: ${error.message}`);
    }
  }
  const coreRefLocale = coreDicts.en ? 'en' : coreFiles[0];
  const coreRef = coreRefLocale ? coreDicts[coreRefLocale] : null;
  if (coreRef) {
    const coreRefKeys = messageKeys(coreRef);
    for (const loc of coreFiles) {
      const dict = coreDicts[loc];
      if (!dict) continue;
      const keys = messageKeys(dict);
      const keySet = new Set(keys);
      const missing = coreRefKeys.filter((k) => !keySet.has(k));
      if (missing.length) fatal(`messages/core/${loc}.json is missing keys: ${missing.join(', ')}`);
      const extra = keys.filter((k) => !coreRefKeys.includes(k));
      if (extra.length) fatal(`messages/core/${loc}.json has extra keys: ${extra.join(', ')}`);
    }
  }
}

// Build merged dictionaries for all active client locales
const dictionaries = {};
for (const locale of LOCALES) {
  const hasCore = Object.keys(stripSchema(readCoreMessages(locale, rootDir))).length > 0;
  const clientFilePath = path.join(rootDir, 'client', 'messages', `${locale}.json`);
  if (!hasCore && !fs.existsSync(clientFilePath)) {
    fatal(`Missing dictionary file: client/messages/${locale}.json`);
    continue;
  }
  try {
    dictionaries[locale] = readMergedMessages(locale, rootDir);
  } catch (error) {
    fatal(`Failed to load merged dictionary for "${locale}": ${error.message}`);
  }
}

const baseDictionary = dictionaries[BASE_LOCALE];
if (baseDictionary) {
  const baseKeys = messageKeys(baseDictionary);

  for (const locale of LOCALES) {
    const dictionary = dictionaries[locale];
    if (!dictionary) continue;

    const keys = messageKeys(dictionary);
    const keySet = new Set(keys);

    const missing = baseKeys.filter((key) => !keySet.has(key));
    if (missing.length) fatal(`Merged ${locale} dictionary is missing keys: ${missing.join(', ')}`);

    const extra = keys.filter((key) => !baseKeys.includes(key));
    if (extra.length) fatal(`Merged ${locale} dictionary has extra keys: ${extra.join(', ')}`);

    for (const key of baseKeys) {
      if (!(key in dictionary)) continue;
      const value = dictionary[key];
      if (typeof value === 'string' && value.trim() === '') {
        fatal(`Merged ${locale} dictionary has an empty value for "${key}"`);
      }

      const expected = placeholderSignature(baseDictionary[key]);
      const actual = placeholderSignature(value);
      if (expected !== actual) {
        fatal(
          `Merged ${locale} dictionary placeholders for "${key}" differ from ${BASE_LOCALE} ` +
            `(expected {${expected}}, got {${actual}})`
        );
      }
    }
  }

  if (!hasFatal) {
    logInfo(
      `✅ Merged core + client dictionaries in parity across ${LOCALES.length} locales (${baseKeys.length} keys).`
    );
  }

  // Every Paraglide message call (`m.key(...)` or named/aliased import) across `src/` and `client/`
  // must come from a file that imports `paraglide/messages` and resolve to a compiled dictionary entry.
  const usedKeys = new Map();
  const nsImportRe =
    /import\s+\*\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)\s+from\s+['"][^'"]*paraglide\/messages(?:\/[^'"]*)?['"]/g;
  const namedImportRe =
    /import\s+\{([^}]+)\}\s+from\s+['"][^'"]*paraglide\/messages(?:\/[^'"]*)?['"]/g;

  const collectMessageUsage = (content, relFile) => {
    if (!content.includes('paraglide/messages')) return;

    const namespaces = new Set();
    for (const nsMatch of content.matchAll(nsImportRe)) {
      namespaces.add(nsMatch[1]);
    }
    for (const ns of namespaces) {
      const escapedNs = ns.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const callRe = new RegExp(`\\b${escapedNs}\\.([A-Za-z_][A-Za-z0-9_]*)\\s*\\(`, 'g');
      for (const callMatch of content.matchAll(callRe)) {
        usedKeys.set(callMatch[1], relFile);
      }
    }

    for (const namedMatch of content.matchAll(namedImportRe)) {
      for (const part of namedMatch[1].split(',')) {
        const cleaned = part.trim().replace(/^type\s+/, '');
        if (!cleaned) continue;
        const [origName] = cleaned.split(/\s+as\s+/);
        if (origName && /^[A-Za-z_][A-Za-z0-9_]*$/.test(origName.trim())) {
          usedKeys.set(origName.trim(), relFile);
        }
      }
    }
  };

  const walkUsage = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'paraglide') continue;
        walkUsage(fullPath);
      } else if (/\.(astro|ts|tsx|js)$/.test(entry.name)) {
        const content = fs.readFileSync(fullPath, 'utf-8');
        collectMessageUsage(content, path.relative(rootDir, fullPath));
      }
    }
  };
  walkUsage(path.join(rootDir, 'src'));
  walkUsage(path.join(rootDir, 'client'));

  const missingUsage = [...usedKeys].filter(([key]) => !(key in baseDictionary));
  if (missingUsage.length) {
    for (const [key, file] of missingUsage) {
      fatal(`Message "${key}" used in ${file} is not defined in merged ${BASE_LOCALE} dictionary`);
    }
  } else {
    logInfo(`✅ All ${usedKeys.size} statically referenced message keys exist.`);
  }

  // Flag orphaned client-owned keys (skip dynamic prefix families & overrides of core keys).
  const customTypePrefixes = CONTENT_TYPES.filter(
    (t) => t.key !== 'pages' && t.key !== 'blog' && t.key !== 'projects'
  ).map((t) => `${t.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_`);
  const dynamicPrefixPattern = new RegExp(
    `^(?:nav_|(?:blog|projects)_(?:category|tag|field)_|(?:blog|projects)_index_description$${
      customTypePrefixes.length ? `|${customTypePrefixes.join('|')}` : ''
    })`
  );
  const coreDir = path.join(rootDir, 'messages', 'core');
  const allCoreKeys = new Set();
  if (fs.existsSync(coreDir)) {
    for (const file of fs.readdirSync(coreDir)) {
      if (!file.endsWith('.json')) continue;
      const coreLocale = file.replace(/\.json$/, '');
      for (const key of messageKeys(readCoreMessages(coreLocale, rootDir))) {
        allCoreKeys.add(key);
      }
    }
  }
  const baseClientKeys = messageKeys(readClientMessages(BASE_LOCALE, rootDir));
  const unusedClientKeys = baseClientKeys.filter(
    (key) => !usedKeys.has(key) && !dynamicPrefixPattern.test(key) && !allCoreKeys.has(key)
  );
  if (unusedClientKeys.length > 0) {
    for (const key of unusedClientKeys) {
      logWarn(
        `⚠️ [WARN] Unused client dictionary key "${key}" in client/messages/${BASE_LOCALE}.json`
      );
    }
  } else {
    logInfo('✅ No orphaned client dictionary keys detected.');
  }
}

// ---------------------------------------------------------------------------
// 3. Content parity and frontmatter validity
// ---------------------------------------------------------------------------
logInfo('\n--- 3. Content Collection Parity ---');
const contentDir = path.join(rootDir, 'src', 'content');

function readFrontmatter(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  if (!/^---\r?\n[\s\S]*?\r?\n---/.test(content)) return null;
  return parseFrontmatter(content).data;
}

function localeFile(groupDir, locale) {
  for (const extension of ['mdx', 'md']) {
    const candidate = path.join(groupDir, `${locale}.${extension}`);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

const groups = [];
let missingLocales = 0;
if (!fs.existsSync(contentDir)) {
  logInfo('⚠️ No content directory found.');
} else {
  const collections = fs
    .readdirSync(contentDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  for (const collection of collections) {
    const collectionDir = path.join(contentDir, collection);
    for (const group of fs.readdirSync(collectionDir, { withFileTypes: true })) {
      if (!group.isDirectory()) continue;
      const groupDir = path.join(collectionDir, group.name);
      groups.push({ collection, group: group.name, groupDir });

      for (const locale of LOCALES) {
        if (!localeFile(groupDir, locale)) {
          const message = `Missing ${locale}.mdx for src/content/${collection}/${group.name}`;
          logWarn(`⚠️ [WARN] ${message}`);
          missingLocales += 1;
        }
      }

      const files = fs.readdirSync(groupDir);
      for (const file of files) {
        const locale = file.replace(/\.(mdx|md)$/, '');
        if (!file.match(/\.(mdx|md)$/)) continue;
        if (!LOCALES.includes(locale)) {
          fatal(`Unknown locale file: src/content/${collection}/${group.name}/${file}`);
        }
      }
    }
  }

  if (missingLocales === 0) {
    logInfo(`✅ All ${groups.length} content groups have a file for every locale.`);
  } else {
    logInfo(
      `ℹ️ ${missingLocales} of ${groups.length * LOCALES.length} group/locale combinations have no entry (see the warnings above).`
    );
  }
}

// ---------------------------------------------------------------------------
// 4. Slugs, required frontmatter, and route collisions
// ---------------------------------------------------------------------------
logInfo('\n--- 4. Slug & Route Guard ---');

function deriveReservedRouteBases() {
  const pagesDir = path.join(rootDir, 'src', 'pages');
  const reserved = new Set([
    'page',
    'pagefind',
    '_astro',
    ...ENABLED_CONTENT_BASES,
    ...LOCALES.filter((locale) => locale !== BASE_LOCALE),
  ]);
  if (!fs.existsSync(pagesDir)) return reserved;

  for (const entry of fs.readdirSync(pagesDir, { withFileTypes: true })) {
    if (entry.name.startsWith('[')) continue;
    if (entry.isDirectory()) {
      reserved.add(entry.name);
      continue;
    }
    reserved.add(entry.name.replace(/\.(astro|ts|tsx|js)$/, ''));
  }

  return reserved;
}

const RESERVED_ROUTE_BASES = deriveReservedRouteBases();
const SLUG_PATTERN = /^[\p{L}\p{N}\p{M}]+(?:[\u200C\u200D-][\p{L}\p{N}\p{M}]+)*$/u;
const TAXONOMY_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const IMAGE_EXTENSIONS = new Set([
  'jpeg',
  'jpg',
  'png',
  'apng',
  'tiff',
  'webp',
  'gif',
  'svg',
  'avif',
]);
let slugFatal = false;

for (const { collection, group, groupDir } of groups) {
  for (const locale of LOCALES) {
    const file = localeFile(groupDir, locale);
    if (!file) continue;

    const rawContent = fs.readFileSync(file, 'utf-8');
    const parsedFile = /^---\r?\n[\s\S]*?\r?\n---/.test(rawContent)
      ? parseFrontmatter(rawContent)
      : null;
    const frontmatter = parsedFile ? parsedFile.data : null;
    const body = parsedFile ? parsedFile.body : '';
    const relative = path.relative(rootDir, file);

    if (!frontmatter) {
      fatal(`${relative} has no frontmatter block`);
      slugFatal = true;
      continue;
    }

    if (!String(frontmatter.title ?? '').trim()) {
      fatal(`${relative} is missing a non-empty "title"`);
      slugFatal = true;
    }

    if (collection === 'blog') {
      if (!frontmatter.publishedAt) {
        fatal(`${relative} is missing "publishedAt"`);
        slugFatal = true;
      } else if (Number.isNaN(Date.parse(String(frontmatter.publishedAt)))) {
        fatal(`${relative} has an invalid "publishedAt" date: "${frontmatter.publishedAt}"`);
        slugFatal = true;
      }
    }

    if (frontmatter.updatedAt && Number.isNaN(Date.parse(String(frontmatter.updatedAt)))) {
      fatal(`${relative} has an invalid "updatedAt" date: "${frontmatter.updatedAt}"`);
      slugFatal = true;
    }

    if (collection === 'pages') {
      if (
        frontmatter.hero !== undefined &&
        !VALID_HERO_VALUES.has(frontmatter.hero)
      ) {
        fatal(
          `Invalid hero "${frontmatter.hero}" in ${relative} (expected "none", "minimal", "default", "split", or boolean)`
        );
        slugFatal = true;
      }
      const reservedLayoutKey = Object.keys(frontmatter).find((k) => /layout$/i.test(k));
      if (reservedLayoutKey) {
        fatal(
          `Reserved MDX frontmatter key "${reservedLayoutKey}" in ${relative} — use "container" ("canvas", "contained", or "prose") instead`
        );
        slugFatal = true;
      }
      if (
        frontmatter.container !== undefined &&
        !['canvas', 'contained', 'prose'].includes(String(frontmatter.container))
      ) {
        fatal(
          `Invalid container "${frontmatter.container}" in ${relative} (expected "canvas", "contained", or "prose")`
        );
        slugFatal = true;
      }
      if (frontmatter.flushTop !== undefined && typeof frontmatter.flushTop !== 'boolean') {
        fatal(`Invalid flushTop "${frontmatter.flushTop}" in ${relative} (expected boolean)`);
        slugFatal = true;
      }
    }

    for (const taxonomyField of ['categories', 'tags']) {
      const items = frontmatter[taxonomyField];
      if (Array.isArray(items)) {
        for (const item of items) {
          if (!TAXONOMY_KEY_PATTERN.test(String(item))) {
            fatal(
              `Invalid ${taxonomyField} key "${item}" in ${relative} (use lowercase ASCII letters, digits, and single hyphens)`
            );
            slugFatal = true;
          }
        }
      }
    }

    if (frontmatter.draft !== true && frontmatter.draft !== 'true') {
      const source = fs.readFileSync(file, 'utf-8');
      if (source.includes('[TODO')) {
        logWarn(`⚠️ [WARN] ${relative} is published but still contains "[TODO" placeholders`);
      }
    }

    const slug = frontmatter.slug;
    if (slug === undefined || slug === '') {
      if (collection === 'pages' && group === 'home') continue;
      fatal(`${relative} is missing a non-empty "slug"`);
      slugFatal = true;
      continue;
    }

    const rawSlug = String(slug);
    const slugSegments = collection === 'pages' ? rawSlug.split('/') : [rawSlug];
    if (slugSegments.some((segment) => !segment || !SLUG_PATTERN.test(segment))) {
      fatal(`Invalid slug "${slug}" in ${relative} (use letters, digits, and single hyphens per segment)`);
      slugFatal = true;
    }

    if (collection === 'pages' && RESERVED_ROUTE_BASES.has(slugSegments[0])) {
      fatal(`Slug "${slug}" in ${relative} collides with a reserved route`);
      slugFatal = true;
    }

    const collectionType = CONTENT_TYPE_MAP.get(collection);
    if (collectionType?.paginated && String(slug) === 'page') {
      fatal(
        `Slug "page" in ${relative} collides with reserved ${collectionType.key} pagination route (/${collectionType.base}/page/<n>/)`
      );
      slugFatal = true;
    }

    const image = frontmatter.image;
    if (image) {
      if (/^https?:\/\//i.test(image)) {
        // Remote social/external URLs do not require a local file check.
      } else if (/^\/?src\/assets\//i.test(image)) {
        const assetsRoot = path.resolve(rootDir, 'src', 'assets');
        const asset = path.resolve(rootDir, image.replace(/^\/+/, ''));
        if (!asset.startsWith(assetsRoot + path.sep) || !fs.existsSync(asset)) {
          fatal(`Image "${image}" in ${relative} has no file at ${path.relative(rootDir, asset)}`);
          slugFatal = true;
        } else if (!IMAGE_EXTENSIONS.has(path.extname(asset).slice(1).toLowerCase())) {
          fatal(
            `Image "${image}" in ${relative} is not a format Astro can optimize (${[...IMAGE_EXTENSIONS].join(', ')})`
          );
          slugFatal = true;
        }
      } else if (image.startsWith('./') || image.startsWith('../')) {
        const asset = path.resolve(path.dirname(file), image);
        const assetsRoot = path.resolve(rootDir, 'src', 'assets');
        if (!fs.existsSync(asset)) {
          fatal(`Image "${image}" in ${relative} has no file at ${path.relative(rootDir, asset)}`);
          slugFatal = true;
        } else if (!asset.startsWith(assetsRoot + path.sep)) {
          fatal(
            `Image "${image}" in ${relative} resolves outside src/assets/. Move the image to src/assets/content/... and reference "src/assets/..." so Astro optimizes it during build.`
          );
          slugFatal = true;
        } else if (!IMAGE_EXTENSIONS.has(path.extname(asset).slice(1).toLowerCase())) {
          fatal(
            `Image "${image}" in ${relative} is not a format Astro can optimize (${[...IMAGE_EXTENSIONS].join(', ')})`
          );
          slugFatal = true;
        }
      } else if (image.startsWith('/') && !image.startsWith('//')) {
        const suggested = suggestSrcAssetsPath(image, { collection, group });
        fatal(
          `Image "${image}" in ${relative} uses a disallowed root-relative/public path. Move it to "${suggested}" so Astro optimizes it during build.`
        );
        slugFatal = true;
      } else {
        fatal(
          `Image "${image}" in ${relative} must point inside src/assets/ (for example "${suggestSrcAssetsPath(image, { collection, group })}")`
        );
        slugFatal = true;
      }
    }

    const nestedAssetRefs = [
      ...(Array.isArray(frontmatter.sections) ? collectSectionAssetRefs(frontmatter.sections) : []),
      ...collectMdxAssetRefs(body),
    ];
    for (const ref of nestedAssetRefs) {
      if (typeof ref !== 'string') continue;
      const trimmedRef = ref.trim();
      if (!trimmedRef || /^https?:\/\//i.test(trimmedRef) || /^data:image\//i.test(trimmedRef)) continue;
      if (isDisallowedPublicImageRef(trimmedRef)) {
        const suggested = suggestSrcAssetsPath(trimmedRef, { collection, group });
        fatal(
          `Image reference "${trimmedRef}" in ${relative} uses a disallowed public/root-relative path. Move it to "${suggested}" and reference "src/assets/..." instead.`
        );
        slugFatal = true;
      } else if (/^\/?src\/assets\/|^\.\.?\//.test(trimmedRef) && !isExistingAssetRef(trimmedRef, rootDir, groupDir)) {
        logWarn(`⚠️ [WARN] Image "${trimmedRef}" in ${relative} points at a missing file`);
      }
    }
  }
}

const seen = new Map();

for (const locale of LOCALES) {
  const addRoute = (routePath, source) => {
    const key = `/${locale === BASE_LOCALE ? '' : `${locale}/`}${routePath}`;
    if (seen.has(key)) {
      fatal(`Route collision for "${key}":\n  - ${seen.get(key)}\n  - ${source}`);
      slugFatal = true;
    } else {
      seen.set(key, source);
    }
  };

  for (const { collection, groupDir } of groups) {
    const file = localeFile(groupDir, locale);
    if (!file) continue;
    const frontmatter = readFrontmatter(file);
    if (!frontmatter) continue;
    const slug = frontmatter.slug ?? '';

    if (collection === 'pages') {
      addRoute(slug, file);
    } else {
      const type = CONTENT_TYPE_MAP.get(collection);
      if (!type || !type.enabled) continue;
      addRoute(`${type.base}/${slug}`, file);
    }
  }

  for (const type of CONTENT_TYPES) {
    if (type.key !== 'pages' && type.enabled && type.index && type.base) {
      addRoute(type.base, `generated ${type.key} index`);
    }
  }
}

if (!slugFatal) {
  logInfo('✅ Frontmatter valid and no route collisions detected.');
}

// ---------------------------------------------------------------------------
// 4b. Strict `src/assets/*` vs `public/*` Image Guard
// ---------------------------------------------------------------------------
logInfo('\n--- 4b. Asset Optimization & Public Whitelist Guard ---');
let mediaGuardFatal = false;

for (const item of findDisallowedPublicImages(rootDir)) {
  const hint = item.relPath.startsWith('public/uploads/')
    ? ` Move it to "${item.suggestion}" (or run "npm run media:optimize").`
    : ` Move it to "${item.suggestion}" so Astro optimizes it to WebP/srcset during build.`;
  fatal(`Disallowed image file in ${item.relPath} outside root favicon/PWA whitelist.${hint}`);
  mediaGuardFatal = true;
}

for (const cfgImg of collectConfigImageRefs(appConfig)) {
  if (isDisallowedPublicImageRef(cfgImg.ref)) {
    const suggested = suggestSrcAssetsPath(cfgImg.ref);
    fatal(
      `Disallowed root-relative/public image reference "${cfgImg.ref}" in ${cfgImg.field}. Move it to "${suggested}" instead.`
    );
    mediaGuardFatal = true;
  }
}

for (const clientRef of findDisallowedClientImageRefs(rootDir)) {
  fatal(
    `Disallowed root-relative/public image reference "${clientRef.ref}" in ${clientRef.file}. Move artwork to "${clientRef.suggestion}" and resolve via src/assets/ or <ResponsiveImage>.`
  );
  mediaGuardFatal = true;
}

if (!mediaGuardFatal) {
  logInfo('✅ All public/ images conform to the favicon/PWA whitelist and config/client refs target src/assets/*.');
}

// ---------------------------------------------------------------------------
// 5. Unextracted text scanner (warnings only, scans `src/` and `client/`)
// ---------------------------------------------------------------------------
logInfo('\n--- 5. Unextracted Text Scanner (Warnings) ---');
const skippedTemplatePatterns = [/©/, /^[0-9]+$/, /^[\s|·/–—↑←→]+$/];

function scanAstro(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'paraglide') continue;
      files.push(...scanAstro(fullPath));
    } else if (entry.name.endsWith('.astro')) {
      files.push(fullPath);
    }
  }
  return files;
}

for (const file of [
  ...scanAstro(path.join(rootDir, 'src')),
  ...scanAstro(path.join(rootDir, 'client')),
]) {
  const content = fs.readFileSync(file, 'utf-8');
  const template = content.replace(/^---[\s\S]*?---/, '');

  template.split(/\r?\n/).forEach((line, lineIndex) => {
    if (/\{m\.[A-Za-z0-9_]+\s*\(/.test(line) || /\{[^}]*\}/.test(line)) return;
    const match = line.match(/>([^<>{}\n]+)</);
    if (!match) return;

    const text = match[1].trim();
    if (text.length <= 8 || skippedTemplatePatterns.some((pattern) => pattern.test(text))) {
      return;
    }

    logWarn(
      `⚠️ [WARN] Potential unextracted text in ${path.relative(rootDir, file)}:${lineIndex + 1}: "${text}"`
    );
  });
}

// 5b. Scan translatable site config strings (`client/config.json` / `client/cms.json` merged)
if (LOCALES.length > 1) {
  const nonBaseLocales = LOCALES.filter((loc) => loc !== BASE_LOCALE);

  const checkConfigTranslation = (configPath, baseText, localizedMap) => {
    const map =
      localizedMap && typeof localizedMap === 'object' && !Array.isArray(localizedMap)
        ? localizedMap
        : null;
    const hasBaseText = typeof baseText === 'string' && baseText.trim().length > 0;
    const mapKeys = map ? LOCALES.filter((loc) => typeof map[loc] === 'string' && map[loc].trim().length > 0) : [];

    if (hasBaseText) {
      const missing = nonBaseLocales.filter((loc) => !map || !String(map[loc] ?? '').trim());
      if (missing.length > 0) {
        logWarn(
          `⚠️ [WARN] Untranslated config string at "${configPath}" (missing locale(s): ${missing.join(', ')})`
        );
      }
    } else if (mapKeys.length > 0 && mapKeys.length < LOCALES.length) {
      const missing = LOCALES.filter((loc) => !mapKeys.includes(loc));
      logWarn(
        `⚠️ [WARN] Partial config translations at "${configPath}" (missing locale(s): ${missing.join(', ')})`
      );
    }
  };

  // Site localized strings (`site.localizedNames` / `site.localizedDescriptions`)
  checkConfigTranslation('site.localizedNames', undefined, appConfig?.site?.localizedNames);
  checkConfigTranslation(
    'site.localizedDescriptions',
    undefined,
    appConfig?.site?.localizedDescriptions
  );

  // Navigation overrides (`ui.navigation`)
  const nav = appConfig?.ui?.navigation;
  if (nav && typeof nav === 'object') {
    if (Array.isArray(nav.pages)) {
      nav.pages.forEach((p, idx) => {
        checkConfigTranslation(`ui.navigation.pages[${idx}].labels`, p?.label, p?.labels);
      });
    }
    if (Array.isArray(nav.footerColumns)) {
      nav.footerColumns.forEach((col, colIdx) => {
        checkConfigTranslation(`ui.navigation.footerColumns[${colIdx}].titles`, col?.title, col?.titles);
        if (Array.isArray(col?.items)) {
          col.items.forEach((item, itemIdx) => {
            checkConfigTranslation(
              `ui.navigation.footerColumns[${colIdx}].items[${itemIdx}].labels`,
              item?.label,
              item?.labels
            );
          });
        }
      });
    }
    const scanMenuItems = (items, prefix) => {
      if (!Array.isArray(items)) return;
      items.forEach((item, idx) => {
        checkConfigTranslation(`${prefix}[${idx}].labels`, item?.label, item?.labels);
        if (Array.isArray(item?.children)) {
          scanMenuItems(item.children, `${prefix}[${idx}].children`);
        }
      });
    };
    if (Array.isArray(nav.menus)) {
      nav.menus.forEach((menu, menuIdx) => {
        checkConfigTranslation(`ui.navigation.menus[${menuIdx}].titles`, menu?.title, menu?.titles);
        scanMenuItems(menu?.items, `ui.navigation.menus[${menuIdx}].items`);
      });
    }
  }

  // Top banner strings (`ui.topBanner` & `ui.topBanner.items[]`)
  const banner = appConfig?.ui?.topBanner;
  if (banner && banner.enabled) {
    for (const field of ['badge', 'message', 'ctaLabel']) {
      checkConfigTranslation(`ui.topBanner.${field}ByLocale`, banner[field], banner[`${field}ByLocale`]);
    }
    if (Array.isArray(banner.items)) {
      banner.items.forEach((item, idx) => {
        if (!item || item.enabled === false) return;
        for (const field of ['badge', 'message', 'ctaLabel']) {
          checkConfigTranslation(
            `ui.topBanner.items[${idx}].${field}ByLocale`,
            item[field],
            item[`${field}ByLocale`]
          );
        }
      });
    }
  }

  // Contact form topics (`api.topics[]`)
  if (Array.isArray(appConfig?.api?.topics)) {
    appConfig.api.topics.forEach((tp, idx) => {
      checkConfigTranslation(`api.topics[${idx}].labels`, tp?.label, tp?.labels);
    });
  }

  // Content types (`content.types.*`: labels, descriptions, search placeholder, fields, options, filters)
  const typesObj = appConfig?.content?.types;
  if (typesObj && typeof typesObj === 'object') {
    for (const [typeKey, typeCfg] of Object.entries(typesObj)) {
      if (!typeCfg || typeCfg.enabled === false) continue;
      checkConfigTranslation(`content.types.${typeKey}.labels`, undefined, typeCfg.labels);
      checkConfigTranslation(`content.types.${typeKey}.descriptions`, undefined, typeCfg.descriptions);
      if (typeCfg.search?.placeholder) {
        checkConfigTranslation(
          `content.types.${typeKey}.search.placeholder`,
          undefined,
          typeCfg.search.placeholder
        );
      }
      if (Array.isArray(typeCfg.fields)) {
        typeCfg.fields.forEach((field, fIdx) => {
          const basePath = `content.types.${typeKey}.fields[${fIdx}]`;
          checkConfigTranslation(`${basePath}.labels`, field?.label, field?.labels);
          checkConfigTranslation(`${basePath}.groupLabels`, field?.group, field?.groupLabels);
          if (field?.optionLabels && typeof field.optionLabels === 'object') {
            const optionKeys = new Set([
              ...(Array.isArray(field.options) ? field.options.map((v) => String(v)) : []),
              ...Object.keys(field.optionLabels),
            ]);
            for (const optKey of optionKeys) {
              checkConfigTranslation(
                `${basePath}.optionLabels.${optKey}`,
                optKey,
                field.optionLabels[optKey]
              );
            }
          }
          if (field?.filter && field.filter.enabled !== false) {
            checkConfigTranslation(`${basePath}.filter.labels`, field.filter.label, field.filter.labels);
            checkConfigTranslation(`${basePath}.filter.allLabel`, undefined, field.filter.allLabel);
          }
        });
      }
    }
  }
}

if (warningCount === 0) {
  logInfo('✅ Unextracted text scanner clean (0 warnings).');
} else {
  logInfo(`ℹ️ Emitted ${warningCount} warning(s).`);
}

// ---------------------------------------------------------------------------
// 6. RTL Logical Property & Reveal Vector Guard (`src/` and `client/`)
// ---------------------------------------------------------------------------
logInfo('\n--- 6. RTL Logical Property Guard ---');
const FORBIDDEN_PHYSICAL_CLASS =
  /^(?:-?m[lr]-|p[lr]-|-?(?:left|right)-|text-(?:left|right)$|border-[lr](?:$|-)|rounded-(?:[tb])?[lr](?:$|-))/;
const FORBIDDEN_REVEAL_VECTOR =
  /\b(?:data-reveal|data-trig-direction|direction)\s*=\s*["'](?:left|right)["']/;

function scanRtlSources(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'paraglide' || entry.name === 'test') continue;
      files.push(...scanRtlSources(fullPath));
    } else if (
      /\.(astro|mdx|ts|tsx)$/.test(entry.name) &&
      !/\.(?:test|spec)\.[jt]sx?$/.test(entry.name)
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

let rtlViolations = 0;
for (const file of [
  ...scanRtlSources(path.join(rootDir, 'src')),
  ...scanRtlSources(path.join(rootDir, 'client')),
]) {
  const raw = fs.readFileSync(file, 'utf-8');
  const source = file.endsWith('.mdx') ? raw.replace(/```[\s\S]*?```/g, '') : raw;
  const relative = path.relative(rootDir, file);

  const revealMatch = source.match(FORBIDDEN_REVEAL_VECTOR);
  if (revealMatch) {
    fatal(
      `Forbidden physical reveal vector (${revealMatch[0]}) in ${relative}; use logical "start" or "end"`
    );
    rtlViolations += 1;
  }

  const classAttrPatterns = [
    /\bclass(?:Name)?\s*=\s*"([^"]*)"/g,
    /\bclass(?:Name)?\s*=\s*'([^']*)'/g,
    /\.className\s*=\s*['"`]([^'"`]*)['"`]/g,
  ];

  for (const pattern of classAttrPatterns) {
    for (const match of source.matchAll(pattern)) {
      const tokens = match[1].split(/\s+/).filter(Boolean);
      for (const token of tokens) {
        const utility = token.replace(/^(?:[a-z0-9-[\]=]+:)+/, '');
        if (FORBIDDEN_PHYSICAL_CLASS.test(utility)) {
          fatal(
            `Forbidden physical directional class "${token}" in ${relative}; use CSS logical properties`
          );
          rtlViolations += 1;
        }
      }
    }
  }
}

if (rtlViolations === 0) {
  logInfo('✅ Zero physical directional CSS classes or reveal vectors detected.');
}

if (wantsJson) {
  console.log(
    JSON.stringify(
      {
        ok: !hasFatal,
        locales: LOCALES.length,
        groups: groups.length,
        missingLocales,
        warningCount,
        warnings,
        errors: fatals,
      },
      null,
      2
    )
  );
  process.exit(hasFatal ? 1 : 0);
}

if (!isQuiet) console.log('\n----------------------------------------');
if (hasFatal) {
  console.error('❌ Audit Failed: resolve the fatal errors above.');
  process.exit(1);
}
if (isQuiet) {
  console.log(`✅ i18n audit passed (${LOCALES.length} locales, ${groups.length} groups, ${warningCount} warning(s)).`);
} else {
  console.log('🎉 Audit Passed: 0 fatal errors.');
}
