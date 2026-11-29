/**
 * Studio workspace state, health diagnostics, and allow-listed CLI execution handlers.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { syncCollections } from '../../content-sync.mjs';
import { BLUEPRINTS } from '../blueprints.mjs';
import { inspectCommercialRtlFontSetup } from '../brand-fonts.mjs';
import {
  readClientConfig,
  readCmsConfig,
  readCoreAndClientConfig,
  readCoreConfig,
  readMergedConfig,
} from '../config.mjs';
import { getKnownTypes, readContentTypes } from '../content-types.mjs';
import { getModeStatus } from '../docs-mode.mjs';
import { parseFrontmatter } from '../frontmatter.mjs';
import { syncDictionaryKeys } from '../i18n-sync.mjs';
import {
  collectSectionAssetRefs,
  findUnoptimizedPublicUploads,
  isExistingAssetRef,
} from '../image-reference.mjs';
import { readLocaleConfig } from '../locales.mjs';
import {
  readClientMessages,
  readCoreMessages,
  readMergedMessages,
  stripSchema,
} from '../merge-messages.mjs';
import {
  SAFE_I18N_KEY_RE,
  assertSafeGroupKey,
  assertSafeKey,
  assertSafeLocale,
} from '../schema-rules.mjs';
import { findPlaceholderSlugs } from '../slug.mjs';
import { listSpecExamples } from '../spec-examples.mjs';
import {
  isPlaceholderSiteUrl,
  isPlaceholderSocialUrl,
  isTruthyEnvFlag,
} from '../validate.mjs';
import { parseAllowListedEnv, readProjectMeta } from './handlers-config.mjs';
import {
  buildSectionSchemaCatalog,
  enrichContentTypes,
  listContentGroups,
  readClientTemplateKeys,
} from './handlers-content.mjs';
import { listArchivedLocales } from './handlers-i18n.mjs';
import { loadThemePresets, validateConfigObject } from './validators.mjs';

const execFileAsync = promisify(execFile);
const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export function readAvailableIcons(rootDir = defaultRootDir) {
  const icons = new Set();
  const coreIconsPath = fs.existsSync(path.join(rootDir, 'src/libs/ui/icons.ts'))
    ? path.join(rootDir, 'src/libs/ui/icons.ts')
    : path.join(defaultRootDir, 'src/libs/ui/icons.ts');
  for (const absPath of [coreIconsPath, path.join(rootDir, 'client/icons.ts')]) {
    if (!fs.existsSync(absPath)) continue;
    const raw = fs.readFileSync(absPath, 'utf-8');
    const arrMatch = raw.match(/\[([\s\S]*?)\]\s*as\s*const/);
    if (!arrMatch) continue;
    for (const m of arrMatch[1].matchAll(/['"]([a-z0-9-]+)['"]/g)) {
      icons.add(m[1]);
    }
  }
  return [...icons];
}

export function getStudioState(rootDir = defaultRootDir) {
  const coreConfig = readCoreConfig(rootDir);
  const clientConfig = readClientConfig(rootDir);
  const cmsConfig = readCmsConfig(rootDir);
  const coreAndClientConfig = readCoreAndClientConfig(rootDir);
  const mergedConfig = readMergedConfig(rootDir);
  const localeConfig = readLocaleConfig(rootDir);
  const contentTypes = enrichContentTypes(mergedConfig, rootDir);
  const themePresets = loadThemePresets(rootDir);

  const pages = listContentGroups(rootDir, 'pages', localeConfig.locales);
  const collections = {};
  for (const type of contentTypes) {
    if (type.key === 'pages') continue;
    collections[type.key] = listContentGroups(rootDir, type.key, localeConfig.locales);
  }

  const syncPreview = syncDictionaryKeys(rootDir, { dryRun: true, compile: false });
  const coreMessages = {};
  const clientMessages = {};
  const mergedMessages = {};
  const todoByLocale = {};

  for (const loc of localeConfig.locales) {
    coreMessages[loc] = stripSchema(readCoreMessages(loc, rootDir));
    clientMessages[loc] = stripSchema(readClientMessages(loc, rootDir));
    mergedMessages[loc] = stripSchema(readMergedMessages(loc, rootDir));
    todoByLocale[loc] = Object.entries(mergedMessages[loc])
      .filter(([, val]) => typeof val === 'string' && val.includes('[TODO:'))
      .map(([k]) => k);
  }

  const pagesYmlPath = path.join(rootDir, '.pages.yml');
  let pagesYmlStatus = {
    exists: fs.existsSync(pagesYmlPath),
    ymlChanged: false,
    missingDirs: [],
    raw: fs.existsSync(pagesYmlPath) ? fs.readFileSync(pagesYmlPath, 'utf-8') : '',
  };
  if (pagesYmlStatus.exists) {
    try {
      const check = syncCollections(rootDir, { check: true, dryRun: true });
      pagesYmlStatus.ymlChanged = check.ymlChanged;
      pagesYmlStatus.missingDirs = check.missingDirs;
    } catch {
      // Keep status readable even if custom .pages.yml anchors were altered manually
    }
  }

  const projectMeta = readProjectMeta(rootDir);
  const starterSeeded = fs.existsSync(path.join(rootDir, 'starter-kit'));

  return {
    rootDir,
    hasEnv: projectMeta.env.exists,
    starterAvailable: starterSeeded,
    docsMode: getModeStatus(rootDir),
    projectMeta,
    coreConfig,
    coreAndClientConfig,
    config: mergedConfig,
    clientOverrides: clientConfig,
    cmsOverrides: cmsConfig,
    pagesYml: pagesYmlStatus,
    locales: {
      ...localeConfig,
      archived: listArchivedLocales(rootDir),
    },
    themePresets,
    blueprints: BLUEPRINTS,
    specExamples: listSpecExamples(rootDir),
    contentTypes,
    pages,
    collections,
    sectionBlocks: buildSectionSchemaCatalog(rootDir),
    registeredTemplates: readClientTemplateKeys(rootDir, 'CLIENT_PAGE_TEMPLATES'),
    registeredCollectionTemplates: readClientTemplateKeys(rootDir, 'CLIENT_COLLECTION_TEMPLATES'),
    availableIcons: readAvailableIcons(rootDir),
    messages: {
      coreByLocale: coreMessages,
      clientByLocale: clientMessages,
      mergedByLocale: mergedMessages,
      todoByLocale,
      missingTotal: syncPreview.totalAdded,
      missingByLocale: syncPreview.addedByLocale,
    },
  };
}

export function getStudioHealth(rootDir = defaultRootDir) {
  const mergedConfig = readMergedConfig(rootDir);
  const localeConfig = readLocaleConfig(rootDir);
  const envInfo = parseAllowListedEnv(rootDir);
  const syncPreview = syncDictionaryKeys(rootDir, { dryRun: true, compile: false });
  const checks = [];

  const pushCheck = (level, message, hint, tab = 'config', subTab = '') => {
    checks.push({ level, message, hint, tab, subTab });
  };

  const configErrors = validateConfigObject(mergedConfig, rootDir);
  for (const err of configErrors) {
    pushCheck('error', err, 'Fix this configuration field in Config & Branding.', 'config', 'site');
  }

  const siteUrl = String(envInfo.vars?.SITE_URL || process.env.SITE_URL || '').trim();
  if (!siteUrl) {
    pushCheck(
      'warn',
      'SITE_URL is not configured in .env.',
      'Set SITE_URL to your production domain in Project & Wizard -> .env before deployment.',
      'wizard'
    );
  } else if (isPlaceholderSiteUrl(siteUrl)) {
    pushCheck(
      'warn',
      `SITE_URL ("${siteUrl}") still points to localhost or a placeholder domain.`,
      'Update SITE_URL to the client production URL before handoff.',
      'wizard'
    );
  } else {
    pushCheck('ok', `Production SITE_URL is set (${siteUrl}).`, '', 'wizard');
  }

  if (mergedConfig.site?.name === 'Astro i18n Starter') {
    pushCheck(
      'warn',
      'Site name is still set to the default "Astro i18n Starter".',
      'Customize site.name for your client brand.',
      'config',
      'site'
    );
  }

  if (
    isTruthyEnvFlag(envInfo.vars?.STAGING_NOINDEX || process.env.STAGING_NOINDEX) ||
    mergedConfig.site?.robotsPolicy === 'staging-noindex'
  ) {
    pushCheck(
      'warn',
      'Staging noindex mode is active (search engines are blocked across all routes).',
      'Disable STAGING_NOINDEX and set site.robotsPolicy to "index" before production launch.',
      'config',
      'site'
    );
  }

  const publicRoot = path.resolve(rootDir, 'public');
  const logoObj = mergedConfig.brand?.logo;
  for (const variant of ['light', 'dark']) {
    const rawLogo = typeof logoObj?.[variant] === 'string' ? logoObj[variant].trim() : '';
    if (!rawLogo || /^https?:\/\//i.test(rawLogo)) continue;
    const logoFile = path.resolve(publicRoot, rawLogo.replace(/^\/+/, ''));
    if (!logoFile.startsWith(publicRoot + path.sep) || !fs.existsSync(logoFile)) {
      pushCheck(
        'warn',
        `brand.logo.${variant} ("${rawLogo}") does not exist in public/.`,
        'Upload a brand logo or update Brand Logos in Config & Branding.',
        'config',
        'brand'
      );
    }
  }

  const commercialRtlCheck = inspectCommercialRtlFontSetup(rootDir, mergedConfig.brand?.rtlFontPreset);
  if (commercialRtlCheck.isCommercial) {
    if (!commercialRtlCheck.hasFontFace) {
      pushCheck(
        'warn',
        `brand.rtlFontPreset "${commercialRtlCheck.preset}" has no active @font-face in client/styles.css (falling back to Vazirmatn).`,
        'Place licensed .woff2 files in public/fonts/ and uncomment the matching @font-face rule in client/styles.css.',
        'config',
        'brand'
      );
    } else if (commercialRtlCheck.missingFiles.length > 0) {
      pushCheck(
        'error',
        `@font-face for "${commercialRtlCheck.preset}" references missing file(s): ${commercialRtlCheck.missingFiles.join(', ')}.`,
        'Upload the missing font file(s) under public/ or fix the url(...) paths in client/styles.css.',
        'config',
        'brand'
      );
    }
  }

  const web3formsKey = String(
    mergedConfig.api?.accessKey ||
      envInfo.vars?.PUBLIC_WEB3FORMS_KEY ||
      process.env.PUBLIC_WEB3FORMS_KEY ||
      ''
  ).trim();
  const contactEndpoint = String(mergedConfig.api?.endpoints?.contact || '').trim();
  if (mergedConfig.api?.provider === 'web3forms' && !web3formsKey) {
    pushCheck(
      'warn',
      'api.provider is "web3forms" but neither api.accessKey nor PUBLIC_WEB3FORMS_KEY is set.',
      'Set api.accessKey in Config & Branding or PUBLIC_WEB3FORMS_KEY in Project & Wizard -> .env.',
      'config',
      'analytics'
    );
  }

  const hasEndpoint = Boolean(
    String(mergedConfig.api?.baseUrl || '').trim() ||
      /^https?:\/\//i.test(contactEndpoint) ||
      String(envInfo.vars?.PUBLIC_API_BASE_URL || process.env.PUBLIC_API_BASE_URL || '').trim() ||
      String(envInfo.vars?.PUBLIC_CONTACT_API_URL || process.env.PUBLIC_CONTACT_API_URL || '').trim() ||
      (mergedConfig.api?.provider === 'web3forms' && Boolean(web3formsKey))
  );
  const contactEmail = String(mergedConfig.site?.contactEmail || '').trim();
  if (!hasEndpoint && !contactEmail) {
    pushCheck(
      'warn',
      'Both api.baseUrl and site.contactEmail are empty.',
      'Set site.contactEmail (mailto fallback) or configure a form API provider.',
      'config',
      'analytics'
    );
  } else {
    pushCheck('ok', 'Contact form destination is configured.', '', 'config', 'analytics');
  }

  for (const [socKey, rawVal] of Object.entries(mergedConfig.social || {})) {
    const val = String(rawVal || '').trim().replace(/\/+$/, '');
    if (isPlaceholderSocialUrl(val)) {
      pushCheck(
        'warn',
        `social.${socKey} still points to placeholder "${val}".`,
        'Set the client profile URL or clear the field.',
        'config',
        'business'
      );
    }
  }

  const analytics = mergedConfig.analytics || {};
  const cookiesEnabled = mergedConfig.cookies?.enabled !== false;
  const requireConsent = analytics.requireConsent !== false;
  const hasCookieDependentAnalytics = Boolean(analytics.ga4Id || analytics.gtmId || analytics.clarityId);
  const hasCookielessAnalytics = Boolean(
    analytics.plausibleDomain || (analytics.umamiWebsiteId && analytics.umamiSrc)
  );
  if (!cookiesEnabled) {
    if (hasCookieDependentAnalytics && requireConsent) {
      pushCheck(
        'warn',
        'GA4/GTM/Clarity are configured with cookies.enabled = false while analytics.requireConsent = true.',
        'Enable cookies.enabled or turn off analytics.requireConsent if no GDPR banner is used.',
        'config',
        'analytics'
      );
    }
    if (hasCookielessAnalytics && requireConsent && analytics.allowCookielessWithoutBanner !== true) {
      pushCheck(
        'warn',
        'Plausible/Umami are blocked because cookies.enabled is false without allowCookielessWithoutBanner.',
        'Enable allowCookielessWithoutBanner or turn off analytics.requireConsent.',
        'config',
        'analytics'
      );
    }
  }

  if (syncPreview.totalAdded > 0) {
    pushCheck(
      'warn',
      `${syncPreview.totalAdded} missing i18n dictionary key(s) detected across locales.`,
      'Run Sync Missing Keys in Locales & Dictionary.',
      'i18n'
    );
  } else {
    pushCheck('ok', 'All active locales have complete dictionary keys.', '', 'i18n');
  }

  let todoCount = 0;
  for (const loc of localeConfig.locales) {
    const mergedDict = stripSchema(readMergedMessages(loc, rootDir));
    for (const val of Object.values(mergedDict)) {
      if (typeof val === 'string' && val.includes('[TODO:')) {
        todoCount += 1;
      }
    }
  }
  if (todoCount > 0) {
    pushCheck(
      'warn',
      `${todoCount} dictionary message(s) still contain "[TODO:" placeholders.`,
      'Translate pending strings in Locales & Dictionary.',
      'i18n'
    );
  }

  const pagesYmlPath = path.join(rootDir, '.pages.yml');
  if (fs.existsSync(pagesYmlPath)) {
    try {
      const check = syncCollections(rootDir, { check: true, dryRun: true });
      if (check.ymlChanged || (check.missingDirs?.length || 0) > 0) {
        pushCheck(
          'warn',
          '.pages.yml or content directories are out of sync with configured content types.',
          'Click Sync Collections in CMS & Schemas.',
          'cms'
        );
      } else {
        pushCheck('ok', 'CMS schema (.pages.yml) and content directories are in sync.', '', 'cms');
      }
    } catch {
      pushCheck('warn', 'Could not verify .pages.yml sync status.', '', 'cms');
    }
  }

  const unoptimizedRasters = findUnoptimizedPublicUploads(rootDir);
  if (unoptimizedRasters.length > 0) {
    pushCheck(
      'warn',
      `${unoptimizedRasters.length} raster image(s) in public/uploads/ bypass build-time WebP optimization (${unoptimizedRasters.slice(0, 3).join(', ')}${unoptimizedRasters.length > 3 ? ', …' : ''}).`,
      'Store uploads in src/assets/uploads/ (automatic WebP optimization on build) or pre-compress to .webp.',
      'tools',
      'assets'
    );
  }

  const brokenHomeSectionRefs = Array.isArray(mergedConfig.ui?.homeSections)
    ? collectSectionAssetRefs(mergedConfig.ui.homeSections).filter(
        (ref) => !isExistingAssetRef(ref, rootDir, rootDir)
      )
    : [];
  if (brokenHomeSectionRefs.length > 0) {
    pushCheck(
      'error',
      `${brokenHomeSectionRefs.length} ui.homeSections image reference(s) point to missing files (${brokenHomeSectionRefs.slice(0, 3).join(', ')}${brokenHomeSectionRefs.length > 3 ? ', …' : ''}).`,
      'Fix or re-select broken image paths in Home Sections.',
      'config',
      'sections'
    );
  }

  const knownTypeSet = new Set(getKnownTypes(rootDir));
  const activeContentTypes = readContentTypes(mergedConfig, rootDir).filter(
    (type) => knownTypeSet.has(type.key) && (type.key === 'pages' || type.enabled !== false)
  );
  const brokenContentRefs = [];
  let contentTodoCount = 0;
  const placeholderContentSlugs = [];

  for (const type of activeContentTypes) {
    const colDir = path.join(rootDir, 'src', 'content', type.key);
    if (!fs.existsSync(colDir)) continue;
    for (const entry of fs.readdirSync(colDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const group = entry.name;
      const groupDir = path.join(colDir, group);
      for (const item of findPlaceholderSlugs(groupDir, group, localeConfig.locales)) {
        placeholderContentSlugs.push(`${type.key}/${group}/${item.locale}`);
      }
      for (const loc of localeConfig.locales) {
        const file = ['mdx', 'md']
          .map((ext) => path.join(groupDir, `${loc}.${ext}`))
          .find((candidate) => fs.existsSync(candidate));
        if (!file) continue;
        const source = fs.readFileSync(file, 'utf-8');
        if (source.includes('[TODO:')) contentTodoCount += 1;
        const { data } = parseFrontmatter(source);
        if (typeof data.image === 'string' && !isExistingAssetRef(data.image, rootDir, groupDir)) {
          brokenContentRefs.push(data.image);
        }
        if (Array.isArray(data.sections)) {
          for (const ref of collectSectionAssetRefs(data.sections)) {
            if (!isExistingAssetRef(ref, rootDir, groupDir)) brokenContentRefs.push(ref);
          }
        }
      }
    }
  }

  const brokenContentImages = brokenContentRefs.length;
  if (brokenContentImages > 0) {
    pushCheck(
      'error',
      `${brokenContentImages} frontmatter/section image reference(s) point to missing files (${brokenContentRefs.slice(0, 3).join(', ')}${brokenContentRefs.length > 3 ? ', …' : ''}).`,
      'Fix or re-select broken image paths in Content & Pages.',
      'content'
    );
  }
  if (placeholderContentSlugs.length > 0) {
    pushCheck(
      'warn',
      `${placeholderContentSlugs.length} content entry slug(s) still use placeholder patterns (${placeholderContentSlugs.slice(0, 3).join(', ')}${placeholderContentSlugs.length > 3 ? ', …' : ''}).`,
      'Set localized native slugs in Content & Pages before publishing.',
      'content'
    );
  }
  if (contentTodoCount > 0) {
    pushCheck(
      'warn',
      `${contentTodoCount} content entry file(s) still contain "[TODO:" translation placeholders.`,
      'Translate remaining [TODO: …] content in Content & Pages.',
      'content'
    );
  }
  if (brokenContentImages === 0 && placeholderContentSlugs.length === 0 && contentTodoCount === 0) {
    pushCheck('ok', 'Content collections have valid image paths, native slugs, and no [TODO:] markers.', '', 'content');
  }

  const errors = checks.filter((c) => c.level === 'error').length;
  const warnings = checks.filter((c) => c.level === 'warn').length;
  const passed = checks.filter((c) => c.level === 'ok').length;
  const status = errors > 0 ? 'error' : warnings > 0 ? 'warn' : 'ok';

  return {
    ok: true,
    status,
    summary: { errors, warnings, passed },
    checks,
  };
}

export function buildAllowListedCommand(action, payload, rootDir) {
  const node = process.execPath;
  const binScript = (rel) => path.join(rootDir, 'scripts', rel);
  const localNodeStep = (pkgName, binName, extraArgs = []) => {
    const pkgDir = path.join(rootDir, 'node_modules', ...pkgName.split('/'));
    const manifestPath = path.join(pkgDir, 'package.json');
    if (fs.existsSync(manifestPath)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        const binField = manifest.bin;
        const relBin =
          typeof binField === 'string'
            ? binField
            : binField && typeof binField === 'object'
              ? binField[binName]
              : null;
        if (typeof relBin === 'string' && relBin.trim()) {
          return { cmd: node, args: [path.resolve(pkgDir, relBin), ...extraArgs] };
        }
      } catch {
        // Fall through to .bin lookup if package manifest cannot be read
      }
    }
    const ext = process.platform === 'win32' ? '.cmd' : '';
    return { cmd: path.join(rootDir, 'node_modules', '.bin', `${binName}${ext}`), args: extraArgs };
  };

  switch (action) {
    case 'new:page': {
      const group = assertSafeKey(payload.group, 'page group');
      const targetLocale = payload.locale
        ? assertSafeLocale(payload.locale)
        : readLocaleConfig(rootDir).defaultLocale || 'en';
      const args = [binScript('new-page.mjs'), group];
      if (payload.title) args.push(`--title=${String(payload.title)}`);
      if (payload.slug) args.push(`--slug:${targetLocale}=${String(payload.slug)}`);
      if (payload.locale) args.push(`--from=${targetLocale}`);
      if (payload.preset === 'landing') args.push('--preset=landing');
      if (payload.publish) args.push('--publish');
      return { cmd: node, args };
    }
    case 'remove:page': {
      const group = assertSafeGroupKey(payload.group, 'page group');
      const args = [binScript('remove-page.mjs'), group, '--yes'];
      if (payload.locale) args.push(`--locale=${assertSafeLocale(payload.locale)}`);
      if (payload.noCleanNav) args.push('--no-clean-nav');
      return { cmd: node, args };
    }
    case 'new:post': {
      const group = assertSafeKey(payload.group, 'post group');
      const targetLocale = payload.locale
        ? assertSafeLocale(payload.locale)
        : readLocaleConfig(rootDir).defaultLocale || 'en';
      const args = [binScript('new-post.mjs'), group];
      if (payload.collection) args.push(`--collection=${assertSafeKey(payload.collection, 'collection')}`);
      if (payload.title) args.push(`--title=${String(payload.title)}`);
      if (payload.slug) args.push(`--slug:${targetLocale}=${String(payload.slug)}`);
      if (payload.locale) args.push(`--from=${targetLocale}`);
      if (payload.categories) args.push(`--categories=${String(payload.categories)}`);
      if (payload.tags) args.push(`--tags=${String(payload.tags)}`);
      if (payload.publish) args.push('--publish');
      return { cmd: node, args };
    }
    case 'remove:post': {
      const group = assertSafeGroupKey(payload.group, 'entry group');
      const args = [binScript('remove-post.mjs'), group, '--yes'];
      if (payload.collection) args.push(`--collection=${assertSafeKey(payload.collection, 'collection')}`);
      if (payload.locale) args.push(`--locale=${assertSafeLocale(payload.locale)}`);
      return { cmd: node, args };
    }
    case 'content:new': {
      const type = assertSafeKey(payload.type, 'collection type');
      const group = assertSafeKey(payload.group, 'entry group');
      const targetLocale = payload.locale
        ? assertSafeLocale(payload.locale)
        : readLocaleConfig(rootDir).defaultLocale || 'en';
      const args = [binScript('content-new.mjs'), type, group];
      if (payload.title) args.push(`--title=${String(payload.title)}`);
      if (payload.description || payload.desc) {
        args.push(`--desc=${String(payload.description ?? payload.desc)}`);
      }
      if (payload.slug) args.push(`--slug:${targetLocale}=${String(payload.slug)}`);
      if (payload.locale) args.push(`--from=${targetLocale}`);
      if (payload.publish) args.push('--publish');
      return { cmd: node, args };
    }
    case 'content:enable': {
      const type = assertSafeKey(payload.type, 'content type');
      return { cmd: node, args: [binScript('content-toggle.mjs'), 'enable', type] };
    }
    case 'content:disable': {
      const type = assertSafeKey(payload.type, 'content type');
      return { cmd: node, args: [binScript('content-toggle.mjs'), 'disable', type] };
    }
    case 'content:sync': {
      const args = [binScript('content-sync.mjs')];
      if (payload.check) args.push('--check');
      return { cmd: node, args };
    }
    case 'content:status': {
      const args = [binScript('content-status.mjs')];
      if (payload.type) args.push(`--type=${assertSafeKey(payload.type, 'content type')}`);
      return { cmd: node, args };
    }
    case 'i18n:add-lang': {
      const code = assertSafeLocale(payload.code);
      const args = [binScript('add-language.mjs'), code];
      if (payload.dir && ['ltr', 'rtl'].includes(payload.dir)) args.push(`--dir=${payload.dir}`);
      if (payload.name) args.push(`--name=${String(payload.name)}`);
      if (payload.from) args.push(`--from=${assertSafeLocale(payload.from)}`);
      const htmlLang = payload.htmlLang ? String(payload.htmlLang).trim() : '';
      if (htmlLang) args.push(`--html-lang=${assertSafeLocale(htmlLang)}`);
      const fontFamily = payload.fontFamily ? String(payload.fontFamily).trim() : '';
      if (fontFamily) {
        if (/[;{}]/.test(fontFamily)) {
          throw new Error('Invalid fontFamily: CSS delimiters ";", "{", "}" are not allowed.');
        }
        args.push(`--font=${fontFamily}`);
      }
      args.push(payload.withContent === false ? '--no-content' : '--with-content');
      args.push(payload.publish ? '--publish' : '--draft');
      return { cmd: node, args };
    }
    case 'i18n:remove-lang': {
      const code = assertSafeLocale(payload.code);
      const args = [binScript('remove-language.mjs'), code, '--yes'];
      args.push(payload.deleteContent ? '--delete-content' : '--keep-content');
      return { cmd: node, args };
    }
    case 'i18n:set-default': {
      const code = assertSafeLocale(payload.code);
      const args = [binScript('set-default-language.mjs'), code];
      if (payload.allowDraft) args.push('--allow-draft');
      return { cmd: node, args };
    }
    case 'i18n:solo': {
      const code = assertSafeLocale(payload.code);
      const args = [binScript('set-language-mode.mjs'), code, '--yes'];
      args.push(payload.deleteContent ? '--delete-content' : '--keep-content');
      if (payload.allowDraft) args.push('--allow-draft');
      return { cmd: node, args };
    }
    case 'i18n:add': {
      let category = String(payload.category ?? '').trim();
      let bareKey = String(payload.key ?? '').trim();
      if (!category && bareKey.includes('_')) {
        const idx = bareKey.indexOf('_');
        category = bareKey.slice(0, idx);
        bareKey = bareKey.slice(idx + 1);
      } else if (!category) {
        category = 'custom';
      }
      const fullKey = `${category}_${bareKey}`;
      if (!category || !bareKey || !SAFE_I18N_KEY_RE.test(fullKey)) {
        throw new Error(
          'Invalid message key (use alphanumeric + underscore, e.g. category "hero" and key "cta_note").'
        );
      }
      const args = [binScript('i18n-add.mjs'), `--category=${category}`, `--key=${bareKey}`];
      if (payload.translations && typeof payload.translations === 'object') {
        for (const [loc, val] of Object.entries(payload.translations)) {
          const safeLoc = assertSafeLocale(loc);
          if (typeof val === 'string' && val.trim() !== '') {
            args.push(`--${safeLoc}=${val}`);
          }
        }
      }
      return { cmd: node, args };
    }
    case 'i18n:sync-keys': {
      const args = [binScript('i18n-sync-keys.mjs')];
      if (payload.dryRun) args.push('--dry-run');
      return { cmd: node, args };
    }
    case 'messages:compile':
      return { cmd: node, args: [binScript('messages-compile.mjs')] };
    case 'blocks:catalog': {
      const args = [binScript('blocks-catalog.mjs')];
      if (payload.check) args.push('--check');
      return { cmd: node, args };
    }
    case 'assets:generate': {
      const args = [binScript('generate-assets.mjs')];
      if (payload.brandOnly) args.push('--brand-only');
      if (payload.force) args.push('--force');
      return { cmd: node, args };
    }
    case 'starter:seed': {
      const args = [binScript('seed-starter.mjs'), '--yes'];
      if (payload.clean) args.push('--clean');
      return { cmd: node, args };
    }
    case 'site:reset': {
      const args = [binScript('site-reset.mjs'), '--yes'];
      if (payload.cleanStarter) args.push('--clean-starter');
      if (payload.keepClientCode) args.push('--keep-client-code');
      return { cmd: node, args };
    }
    case 'mode:status':
      return { cmd: node, args: [binScript('mode-switch.mjs'), 'status'] };
    case 'mode:client': {
      const args = [binScript('mode-switch.mjs'), 'client', '--yes'];
      if (payload.dryRun) args.push('--dry-run');
      return { cmd: node, args };
    }
    case 'mode:template': {
      const args = [binScript('mode-switch.mjs'), 'template', '--yes'];
      if (payload.dryRun) args.push('--dry-run');
      return { cmd: node, args };
    }
    case 'audit:i18n':
      return { cmd: node, args: [binScript('audit-i18n.mjs')] };
    case 'upstream:check':
      return { cmd: node, args: [binScript('upstream-check.mjs')] };
    case 'doctor': {
      const args = [binScript('doctor.mjs')];
      if (payload.handoff) args.push('--handoff');
      return { cmd: node, args };
    }
    case 'handoff:report': {
      const args = [binScript('handoff-report.mjs')];
      if (payload.stdout) args.push('--stdout');
      return { cmd: node, args };
    }
    case 'smoke':
      return { cmd: node, args: [binScript('smoke.mjs'), '--quiet'] };
    case 'link:check':
      return { cmd: node, args: [binScript('link-check.mjs'), '--quiet'] };
    case 'check:quick':
      return {
        chain: [
          { cmd: node, args: [binScript('messages-compile.mjs')] },
          localNodeStep('typescript', 'tsc', ['--noEmit']),
          localNodeStep('vitest', 'vitest', ['run', '--no-isolate']),
        ],
      };
    case 'lint':
      return {
        chain: [
          { cmd: node, args: [binScript('messages-compile.mjs')] },
          localNodeStep('astro', 'astro', ['check']),
          localNodeStep('typescript', 'tsc', ['--noEmit']),
        ],
      };
    case 'knip':
      return localNodeStep('knip', 'knip', []);
    case 'build':
      return {
        chain: [
          { cmd: node, args: [binScript('messages-compile.mjs')] },
          { cmd: node, args: [binScript('audit-i18n.mjs'), '--quiet'] },
          localNodeStep('astro', 'astro', ['build']),
          { cmd: node, args: [binScript('index-pagefind.mjs')] },
        ],
      };
    case 'preflight':
      return {
        chain: [
          { cmd: node, args: [binScript('messages-compile.mjs')] },
          { cmd: node, args: [binScript('blocks-catalog.mjs'), '--check', '--quiet'] },
          { cmd: node, args: [binScript('content-sync.mjs'), '--check'] },
          { cmd: node, args: [binScript('upstream-check.mjs')] },
          { cmd: node, args: [binScript('audit-i18n.mjs'), '--quiet'] },
          { cmd: node, args: [binScript('doctor.mjs')] },
          localNodeStep('vitest', 'vitest', ['run', '--no-isolate']),
          localNodeStep('astro', 'astro', ['build']),
          { cmd: node, args: [binScript('index-pagefind.mjs')] },
          { cmd: node, args: [binScript('smoke.mjs'), '--quiet'] },
          { cmd: node, args: [binScript('link-check.mjs'), '--quiet'] },
        ],
      };
    default:
      throw new Error(`Unsupported or disallowed Studio CLI action "${String(action)}".`);
  }
}

export async function runCommandSteps(spec, rootDir) {
  const steps = spec.chain ?? [spec];
  const outputs = [];
  const start = Date.now();

  for (const step of steps) {
    const { stdout, stderr } = await execFileAsync(step.cmd, step.args, {
      cwd: rootDir,
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
    });
    if (stdout) outputs.push(stdout.trimEnd());
    if (stderr) outputs.push(stderr.trimEnd());
  }

  return {
    ok: true,
    durationMs: Date.now() - start,
    output: outputs.filter(Boolean).join('\n'),
  };
}
