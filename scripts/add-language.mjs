#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { contentStub, stripLeadingHeading } from './lib/content-stub.mjs';
import { compileMessages } from './lib/compile-messages.mjs';
import { coreConfigPathFor, readMergedConfig } from './lib/config.mjs';
import {
  BASE_FRONTMATTER_KEYS,
  PROJECT_ONLY_FRONTMATTER_KEYS,
  defaultFrontmatterValue,
} from './lib/content-constants.mjs';
import { readContentTypes } from './lib/content-types.mjs';
import { syncCollections } from './content-sync.mjs';
import { syncDictionaryKeys } from './lib/i18n-sync.mjs';
import { localeCodeError } from './lib/validate.mjs';
import { parseFrontmatter, stringifyFrontmatter } from './lib/frontmatter.mjs';
import { resolveDefaultLocaleTypography } from './lib/brand-fonts.mjs';
import { readLocaleConfig, writeLocaleConfig } from './lib/locales.mjs';
import {
  LOCALE_CALENDARS,
  TYPOGRAPHY_LETTER_SPACING_MODES,
  TYPOGRAPHY_PRESET_KEYS,
  VALID_LOCALE_CALENDARS,
} from './lib/schema-rules.mjs';
import { resolveSeedPack, SEED_PACK_LOCALES } from './lib/locale-seed-translations.mjs';
import {
  readClientMessages,
  readCoreMessages,
  readMergedMessages,
  stripSchema,
  writeClientMessages,
} from './lib/merge-messages.mjs';

const args = process.argv.slice(2);
const langCode = args.find((a) => !a.startsWith('--'));
let langName = '';
let dir = 'ltr';
let dirExplicit = false;
let customHtmlLang = '';
let customBodyFont = '';
let customDisplayFont = '';
let customLineHeight = null;
let customLetterSpacing = '';
let customOgFont = '';
let customCalendar = '';
let contentOption = null;
let fromLocale = '';
let isDraft = true;

for (const arg of args) {
  if (arg.startsWith('--name=')) langName = arg.slice(7);
  else if (arg.startsWith('--dir=')) {
    const rawDir = arg.slice(6).trim().toLowerCase();
    if (rawDir !== 'ltr' && rawDir !== 'rtl') {
      console.error(`Invalid --dir="${rawDir}". Expected "ltr" or "rtl".`);
      process.exit(1);
    }
    dir = rawDir;
    dirExplicit = true;
  } else if (arg.startsWith('--html-lang=')) {
    customHtmlLang = arg.slice(12).trim();
  } else if (arg.startsWith('--body-font=')) {
    customBodyFont = arg.slice(12).trim();
  } else if (arg.startsWith('--font=')) {
    customBodyFont = arg.slice(7).trim();
  } else if (arg.startsWith('--display-font=')) {
    customDisplayFont = arg.slice(15).trim();
  } else if (arg.startsWith('--line-height=')) {
    const parsed = Number.parseFloat(arg.slice(14).trim());
    if (!Number.isFinite(parsed) || parsed <= 0.8 || parsed > 3) {
      console.error(`Invalid --line-height="${arg.slice(14)}". Expected a number between 0.9 and 3.`);
      process.exit(1);
    }
    customLineHeight = Math.round(parsed * 100) / 100;
  } else if (arg.startsWith('--letter-spacing=')) {
    customLetterSpacing = arg.slice(17).trim();
  } else if (arg.startsWith('--og-font=')) {
    customOgFont = arg.slice(10).trim();
  } else if (arg.startsWith('--calendar=')) {
    customCalendar = arg.slice(11).trim().toLowerCase();
    if (!VALID_LOCALE_CALENDARS.has(customCalendar)) {
      console.error(
        `Invalid --calendar="${customCalendar}". Expected one of: ${LOCALE_CALENDARS.join(', ')}.`
      );
      process.exit(1);
    }
  } else if (arg.startsWith('--from=')) fromLocale = arg.slice(7);
  else if (arg.startsWith('--source=')) fromLocale = arg.slice(9);
  else if (arg.startsWith('--source-lang=')) fromLocale = arg.slice(14);
  else if (arg === '--draft=true' || arg === '--draft') isDraft = true;
  else if (arg === '--draft=false' || arg === '--publish' || arg === '--no-draft') isDraft = false;
  else if (
    arg === '--with-content' ||
    arg === '--create-content' ||
    arg === '--content=yes' ||
    arg === '--content=true'
  ) {
    contentOption = true;
  } else if (
    arg === '--no-content' ||
    arg === '--without-content' ||
    arg === '--content=no' ||
    arg === '--content=false'
  ) {
    contentOption = false;
  }
}

if (!langCode || args.includes('--help') || args.includes('-h')) {
  console.log(
    `Usage: npm run i18n:add-lang -- <locale-code> [--name="<Display Name>"] [--dir="ltr|rtl"] [--html-lang=<bcp47>] [--body-font=<preset>] [--display-font=<preset>] [--line-height=<num>] [--letter-spacing=zero|natural] [--og-font=<path>] [--calendar="gregorian|persian|islamic|islamic-umalqura"] [--from=<source-locale>] [--with-content|--no-content] [--draft=true|false]\n\nTypography presets: ${TYPOGRAPHY_PRESET_KEYS.join(', ')}\nCurated UI seed translation packs built-in for: ${SEED_PACK_LOCALES.join(', ')}.`
  );
  process.exit(langCode ? 0 : 1);
}

if (customHtmlLang) {
  const htmlLangErr = localeCodeError(customHtmlLang);
  if (htmlLangErr) {
    console.error(`Invalid --html-lang="${customHtmlLang}": ${htmlLangErr}`);
    process.exit(1);
  }
}

if (customBodyFont && !TYPOGRAPHY_PRESET_KEYS.includes(customBodyFont)) {
  console.error(
    `Invalid --body-font="${customBodyFont}". Valid presets: ${TYPOGRAPHY_PRESET_KEYS.join(', ')}.`
  );
  process.exit(1);
}
if (customDisplayFont && !TYPOGRAPHY_PRESET_KEYS.includes(customDisplayFont)) {
  console.error(
    `Invalid --display-font="${customDisplayFont}". Valid presets: ${TYPOGRAPHY_PRESET_KEYS.join(', ')}.`
  );
  process.exit(1);
}
if (customLetterSpacing && !TYPOGRAPHY_LETTER_SPACING_MODES.includes(customLetterSpacing)) {
  console.error(
    `Invalid --letter-spacing="${customLetterSpacing}". Valid modes: ${TYPOGRAPHY_LETTER_SPACING_MODES.join(', ')}.`
  );
  process.exit(1);
}

const localeError = localeCodeError(langCode);
if (localeError) {
  console.error(localeError);
  process.exit(1);
}

const defaultNames = {
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
  nl: 'Nederlands',
  pt: 'Português',
  tr: 'Türkçe',
  ar: 'العربية',
  fa: 'فارسی',
  prs: 'دری',
  ur: 'اردو',
  ps: 'پښتو',
  ckb: 'کوردی',
  he: 'עברית',
  ru: 'Русский',
  uk: 'Українська',
  pl: 'Polski',
  hi: 'हिन्दी',
  ja: '日本語',
  ko: '한국어',
  zh: '中文',
};

const baseLang = langCode.split('-')[0].toLowerCase();
const RTL_BASE_LANGS = new Set(['ar', 'fa', 'prs', 'he', 'iw', 'ur', 'ps', 'ckb', 'sd', 'ug', 'yi', 'dv']);

langName = langName || defaultNames[langCode] || defaultNames[baseLang] || langCode.toUpperCase();
if (!dirExplicit && RTL_BASE_LANGS.has(baseLang)) {
  dir = 'rtl';
}

const rootDir = process.cwd();
console.log(`🌍 Adding new language: "${langCode}" (${langName}, dir=${dir})...\n`);

const localeConfig = readLocaleConfig(rootDir);
const existingLocales = [...localeConfig.locales];
const defaultBaseLocale = localeConfig.defaultLocale || 'en';

async function resolveContentOptions() {
  let shouldCreate = contentOption;
  let source = fromLocale;

  if (source && !existingLocales.includes(source)) {
    console.warn(
      `⚠️ Warning: Specified source locale "${source}" not found in [${existingLocales.join(', ')}]. Falling back to "${defaultBaseLocale}".`
    );
    source = defaultBaseLocale;
  }

  if (!process.stdin.isTTY) {
    if (shouldCreate === null) {
      console.log('ℹ️ Non-interactive mode: defaulting to creating content files for existing content.');
      shouldCreate = true;
    }
    return { shouldCreate, source: source || defaultBaseLocale };
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (q) => new Promise((resolve) => rl.question(q, resolve));

  try {
    if (shouldCreate === null) {
      const answer = await question(
        `❓ Do you want to create content files for already existing content (pages and blog posts) in "${langCode}"? (y/n) [default: y]: `
      );
      const trimmed = answer.trim().toLowerCase();
      shouldCreate = !(trimmed === 'n' || trimmed === 'no');
    }

    if (shouldCreate && !source) {
      const answer = await question(
        `❓ Which existing language should be used as template source to auto-generate content? (available: ${existingLocales.join(', ')}) [default: ${defaultBaseLocale}]: `
      );
      const chosen = answer.trim();
      source = chosen && existingLocales.includes(chosen) ? chosen : defaultBaseLocale;
    }
  } finally {
    rl.close();
  }

  return { shouldCreate, source: source || defaultBaseLocale };
}

const { shouldCreate: shouldPopulateContent, source: sourceLocale } = await resolveContentOptions();

// 1. Update client/locales.json
const PERSIAN_CALENDAR_LANGS = new Set(['fa', 'prs']);
const ISLAMIC_CALENDAR_LANGS = new Set(['ar']);
const resolvedHtmlLang = customHtmlLang || langCode;
const resolvedCalendar =
  customCalendar ||
  (PERSIAN_CALENDAR_LANGS.has(baseLang)
    ? 'persian'
    : ISLAMIC_CALENDAR_LANGS.has(baseLang)
      ? 'islamic-umalqura'
      : 'gregorian');

const baseTypography = resolveDefaultLocaleTypography(langCode, dir);
const typography = {
  ...baseTypography,
  ...(customBodyFont ? { bodyPreset: customBodyFont } : {}),
  ...(customDisplayFont && customDisplayFont !== (customBodyFont || baseTypography.bodyPreset)
    ? { displayPreset: customDisplayFont }
    : {}),
  ...(customLineHeight !== null ? { lineHeight: customLineHeight } : {}),
  ...(customLetterSpacing ? { letterSpacing: customLetterSpacing } : {}),
  ...(customOgFont ? { ogFontPath: customOgFont } : {}),
};

let localesChanged = false;
if (!localeConfig.locales.includes(langCode)) {
  localeConfig.locales.push(langCode);
  localesChanged = true;
}
if (!localeConfig.metadata[langCode]) {
  localeConfig.metadata[langCode] = {
    dir,
    htmlLang: resolvedHtmlLang,
    name: langName,
    calendar: resolvedCalendar,
    typography,
  };
  localesChanged = true;
}
if (localesChanged) {
  writeLocaleConfig(localeConfig, rootDir);
  if (fs.existsSync(coreConfigPathFor(rootDir)) && fs.existsSync(path.join(rootDir, '.pages.yml'))) {
    syncCollections(rootDir, { check: false });
  }
  console.log(
    `✅ Updated client/locales.json with "${langCode}" (${langName}, dir=${dir}, bodyPreset=${typography.bodyPreset})`
  );
}

// 2. Create or restore client/messages/<locale>.json
const coreDictForTarget = stripSchema(readCoreMessages(langCode, rootDir));
const hasCoreLocale = Object.keys(coreDictForTarget).length > 0;
const sourceMergedDict = hasCoreLocale
  ? stripSchema(readClientMessages(sourceLocale, rootDir))
  : stripSchema(readMergedMessages(sourceLocale, rootDir));

const targetDictPath = path.join(rootDir, 'client', 'messages', `${langCode}.json`);
const seedPack = resolveSeedPack(langCode);
const seedTranslations = seedPack?.messages ?? {};
let seededCount = 0;

const newClientEntries = {};
for (const [key, val] of Object.entries(sourceMergedDict)) {
  if (key.startsWith('$')) continue;
  if (hasCoreLocale && key in coreDictForTarget) continue;
  if (key === 'items_count') {
    if (seedPack?.itemsCount) {
      seededCount += 1;
    }
    newClientEntries[key] = [
      {
        declarations: ['input count', 'local countPlural = count: plural'],
        selectors: ['countPlural'],
        match: seedPack?.itemsCount ?? {
          'countPlural=one': `[TODO: ${langCode}] {count} item`,
          'countPlural=*': `[TODO: ${langCode}] {count} items`,
        },
      },
    ];
  } else if (key === 'position_ordinal') {
    if (seedPack?.positionOrdinal) {
      seededCount += 1;
    }
    newClientEntries[key] = [
      {
        declarations: ['input pos', 'local posOrdinal = pos: plural type=ordinal'],
        selectors: ['posOrdinal'],
        match: seedPack?.positionOrdinal ?? {
          'posOrdinal=*': `[TODO: ${langCode}] #{pos}`,
        },
      },
    ];
  } else if (seedTranslations[key]) {
    newClientEntries[key] = seedTranslations[key];
    seededCount += 1;
  } else if (typeof val === 'string') {
    newClientEntries[key] = `[TODO: ${langCode}] ${val}`;
  } else if (Array.isArray(val)) {
    newClientEntries[key] = val.map((variant) => ({
      ...variant,
      match: Object.fromEntries(
        Object.entries(variant?.match ?? {}).map(([k, text]) => [
          k,
          typeof text === 'string' && !text.startsWith('[TODO:')
            ? `[TODO: ${langCode}] ${text}`
            : text,
        ])
      ),
    }));
  } else {
    newClientEntries[key] = val;
  }
}

const archivedDictPath = path.join(rootDir, '.locale-archive', langCode, 'messages.json');
let restoredArchivedDict = false;
if (fs.existsSync(targetDictPath)) {
  console.log(
    `⏭️  client/messages/${langCode}.json already exists — keeping its existing translations.`
  );
  console.log('   Delete the file first if you want a freshly derived dictionary.');
} else if (fs.existsSync(archivedDictPath)) {
  fs.mkdirSync(path.dirname(targetDictPath), { recursive: true });
  fs.renameSync(archivedDictPath, targetDictPath);
  restoredArchivedDict = true;
  console.log(
    `✅ Restored client/messages/${langCode}.json from .locale-archive/${langCode}/messages.json`
  );
} else {
  writeClientMessages(langCode, newClientEntries, rootDir);
  const packNote = seededCount > 0 ? `, pre-filled ${seededCount} curated UI keys` : '';
  console.log(
    `✅ Created client/messages/${langCode}.json` +
      (hasCoreLocale
        ? ` (core keys served from messages/core/${langCode}.json${packNote})`
        : ` (derived from "${sourceLocale}"${packNote})`)
  );
}

if (restoredArchivedDict) {
  const syncRes = syncDictionaryKeys(rootDir, { compile: false });
  const addedCount = syncRes.addedByLocale[langCode]?.length ?? 0;
  if (addedCount > 0) {
    console.log(`  ↺ Backfilled ${addedCount} missing key(s) into restored client/messages/${langCode}.json.`);
  }
}

// 3. Populate missing content collection files
if (shouldPopulateContent) {
  const appConfigForContent = fs.existsSync(coreConfigPathFor(rootDir))
    ? readMergedConfig(rootDir)
    : {};
  const contentTypeMap = new Map(
    readContentTypes(appConfigForContent, rootDir).map((ct) => [ct.key, ct])
  );
  const baseReservedKeys = new Set(BASE_FRONTMATTER_KEYS);
  const projectOnlySet = new Set(PROJECT_ONLY_FRONTMATTER_KEYS);

  console.log(
    `\n📄 Creating content files for existing pages and posts using source language "${sourceLocale}"...`
  );
  const contentDir = path.join(rootDir, 'src', 'content');
  if (fs.existsSync(contentDir)) {
    const collections = fs
      .readdirSync(contentDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);

    for (const collection of collections) {
      const colDir = path.join(contentDir, collection);
      const groups = fs
        .readdirSync(colDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name);

      for (const group of groups) {
        const groupDir = path.join(colDir, group);
        const targetFile = path.join(groupDir, `${langCode}.mdx`);
        const existingTarget = ['mdx', 'md'].find((ext) =>
          fs.existsSync(path.join(groupDir, `${langCode}.${ext}`))
        );
        if (!existingTarget) {
          const archivedCandidate = ['mdx', 'md']
            .map((ext) => ({
              ext,
              file: path.join(
                rootDir,
                '.locale-archive',
                langCode,
                'content',
                collection,
                group,
                `${langCode}.${ext}`
              ),
            }))
            .find((entry) => fs.existsSync(entry.file));
          if (archivedCandidate) {
            fs.renameSync(
              archivedCandidate.file,
              path.join(groupDir, `${langCode}.${archivedCandidate.ext}`)
            );
            console.log(
              `  ↩ Restored archived content: src/content/${collection}/${group}/${langCode}.${archivedCandidate.ext}`
            );
            continue;
          }

          const preferredSourceFile = path.join(groupDir, `${sourceLocale}.mdx`);
          const fallbackSourceFile = path.join(groupDir, `${defaultBaseLocale}.mdx`);
          const anyMdx = fs.readdirSync(groupDir).find((f) => f.endsWith('.mdx') || f.endsWith('.md'));
          const sourceCandidate = fs.existsSync(preferredSourceFile)
            ? preferredSourceFile
            : fs.existsSync(fallbackSourceFile)
              ? fallbackSourceFile
              : anyMdx
                ? path.join(groupDir, anyMdx)
                : null;

          let title = group;
          const slug = group === 'home' ? '' : `${group}-${langCode}`;
          let description = '';
          let body = contentStub(langCode);
          let bodyCopiedFromSource = false;
          let sourceFm = {};

          if (sourceCandidate && fs.existsSync(sourceCandidate)) {
            const rawContent = fs.readFileSync(sourceCandidate, 'utf-8');
            const parsed = parseFrontmatter(rawContent);
            sourceFm = parsed.data;
            if (typeof sourceFm.title === 'string' && sourceFm.title) title = sourceFm.title;
            if (typeof sourceFm.description === 'string' && sourceFm.description) {
              description = sourceFm.description;
            }

            const bodyStripped = parsed.body.trim();
            if (bodyStripped) {
              const copied = stripLeadingHeading(bodyStripped).trim();
              if (copied) {
                body = copied;
                bodyCopiedFromSource = true;
              }
            }
          }

          const seededPageTitle = seedPack?.pageTitles?.[group];
          const pageTitle =
            collection === 'pages' && seededPageTitle
              ? seededPageTitle
              : `[TODO: ${langCode}] ${title}`;
          const pageDescription = !description
            ? ''
            : description.startsWith('[TODO:')
              ? description
              : `[TODO: ${langCode}] ${description}`;
          const entryIsDraft =
            isDraft || pageTitle.includes('[TODO') || pageDescription.includes('[TODO');

          const colConfig = contentTypeMap.get(collection);
          const colFields = Array.isArray(colConfig?.fields) ? colConfig.fields : [];
          const projectExtras = {};
          if (collection === 'projects') {
            for (const key of PROJECT_ONLY_FRONTMATTER_KEYS) {
              const rawVal = sourceFm[key];
              if (rawVal !== undefined && rawVal !== '') {
                projectExtras[key] = rawVal;
              }
            }
          }
          const customExtras = {};
          for (const field of colFields) {
            if (!field?.name || baseReservedKeys.has(field.name)) continue;
            if (collection === 'projects' && projectOnlySet.has(field.name)) continue;
            if (sourceFm[field.name] !== undefined && sourceFm[field.name] !== '') {
              customExtras[field.name] = sourceFm[field.name];
            } else {
              const fallbackVal = defaultFrontmatterValue(field);
              if (fallbackVal !== undefined) customExtras[field.name] = fallbackVal;
            }
          }

          const fmRecord = {
            title: pageTitle,
            slug,
            ...(pageDescription ? { description: pageDescription } : {}),
            ...(sourceFm.image ? { image: sourceFm.image } : {}),
            ...(sourceFm.template !== undefined && sourceFm.template !== ''
              ? { template: sourceFm.template }
              : {}),
            ...(collection === 'pages'
              ? {
                  ...(sourceFm.hero !== undefined ? { hero: sourceFm.hero } : {}),
                  ...(sourceFm.container !== undefined ? { container: sourceFm.container } : {}),
                  ...(sourceFm.flushTop !== undefined ? { flushTop: sourceFm.flushTop } : {}),
                  ...(Array.isArray(sourceFm.sections) && sourceFm.sections.length > 0
                    ? { sections: sourceFm.sections }
                    : {}),
                }
              : {}),
            ...projectExtras,
            ...customExtras,
            ...(sourceFm.author ? { author: sourceFm.author } : {}),
            ...(Array.isArray(sourceFm.categories) && sourceFm.categories.length > 0
              ? { categories: sourceFm.categories }
              : {}),
            ...(Array.isArray(sourceFm.tags) && sourceFm.tags.length > 0
              ? { tags: sourceFm.tags }
              : {}),
            ...(collection === 'blog'
              ? {
                  publishedAt:
                    sourceFm.publishedAt || new Date().toISOString().split('T')[0],
                }
              : sourceFm.publishedAt
                ? { publishedAt: sourceFm.publishedAt }
                : {}),
            ...(sourceFm.updatedAt ? { updatedAt: sourceFm.updatedAt } : {}),
            ...(sourceFm.noindex !== undefined ? { noindex: Boolean(sourceFm.noindex) } : {}),
            draft: entryIsDraft,
          };

          const cleanBody = (body.startsWith('#') ? stripLeadingHeading(body) : body).trim();
          const untranslatedNote = bodyCopiedFromSource
            ? `{/* TODO(${langCode}): translate this body — it is still ${path.basename(sourceCandidate ?? sourceLocale, '.mdx')} copy. */}\n\n`
            : '';
          const mdxContent = stringifyFrontmatter(fmRecord, `\n${untranslatedNote}${cleanBody}\n`);
          fs.writeFileSync(targetFile, mdxContent, 'utf-8');
          if (!isDraft && entryIsDraft) {
            console.warn(
              `  ⚠️ src/content/${collection}/${group}/${langCode}.mdx stays a draft: its title or description still contains a placeholder.`
            );
          }
          console.log(
            `  + Created content: src/content/${collection}/${group}/${langCode}.mdx (from "${sourceCandidate ? path.basename(sourceCandidate, '.mdx') : 'default'}")`
          );
        }
      }
    }
  }
} else {
  console.log('\n⏭️ Skipped creating content files for existing content as requested.');
  console.log(`💡 You can create "${langCode}.mdx" files under src/content/ whenever you are ready.`);
}

// Clean up processed archive folder if present
const langArchiveDir = path.join(rootDir, '.locale-archive', langCode);
if (fs.existsSync(langArchiveDir)) {
  fs.rmSync(langArchiveDir, { recursive: true, force: true });
}
const archiveRoot = path.join(rootDir, '.locale-archive');
if (fs.existsSync(archiveRoot) && fs.readdirSync(archiveRoot).length === 0) {
  fs.rmSync(archiveRoot, { recursive: true, force: true });
}

// 4. Compile Paraglide
console.log('\n🔄 Compiling Paraglide messages...');
try {
  compileMessages(rootDir);
  console.log(`🎉 Language "${langCode}" added successfully!`);
} catch (e) {
  console.error('❌ Failed to compile messages:', e.message);
  process.exit(1);
}
