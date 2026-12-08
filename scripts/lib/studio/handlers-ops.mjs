/**
 * Studio workspace state, health diagnostics, and allow-listed CLI execution handlers.
 */
import { execFile } from 'node:child_process';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { syncCollections } from '../../content-sync.mjs';
import { BLUEPRINTS } from '../blueprints.mjs';
import { inspectCommercialFontSetup, normalizeLocaleTypography } from '../brand-fonts.mjs';
import {
  inspectApiConfigReadiness,
  inspectDemoForms,
  inspectStarterDefaultAssets,
  inspectStarterTopBanner,
  isPlaceholderContactEmail,
} from '../client-readiness.mjs';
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
  collectConfigImageRefs,
  collectSectionAssetRefs,
  findDisallowedClientImageRefs,
  findDisallowedPublicImages,
  isDisallowedPublicImageRef,
  isExistingAssetRef,
  suggestSrcAssetsPath,
} from '../image-reference.mjs';
import { collectMdxAssetRefs } from '../mdx-sections.mjs';
import { readLocaleConfig } from '../locales.mjs';
import {
  readClientMessages,
  readCoreMessages,
  readMergedMessages,
  stripSchema,
} from '../merge-messages.mjs';
import {
  SAFE_I18N_KEY_RE,
  STUDIO_ENUMS,
  TYPOGRAPHY_LETTER_SPACING_MODES,
  TYPOGRAPHY_PRESET_KEYS,
  VALID_LOCALE_CALENDARS,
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
  readEffectiveEnvValue,
} from '../validate.mjs';
import { parseAllowListedEnv, readProjectMeta } from './handlers-config.mjs';
import {
  buildSectionSchemaCatalog,
  enrichContentTypes,
  listContentGroups,
  readClientTemplateKeys,
} from './handlers-content.mjs';
import { listArchivedLocales } from './handlers-i18n.mjs';
import { assertConfinedPath } from './http.mjs';
import { loadThemePresets, validateConfigObject } from './validators.mjs';

const execFileAsync = promisify(execFile);
const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export function listBackupSnapshots(rootDir = defaultRootDir) {
  const backupRoot = path.join(rootDir, '.backup');
  if (!fs.existsSync(backupRoot)) return [];
  return fs
    .readdirSync(backupRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const fullPath = assertConfinedPath(backupRoot, path.join(backupRoot, entry.name));
      const manifestPath = path.join(fullPath, 'backup-manifest.json');
      let manifest = null;
      if (fs.existsSync(manifestPath)) {
        try {
          manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        } catch {
          manifest = null;
        }
      }
      const stat = fs.statSync(fullPath);
      return {
        name: entry.name,
        relPath: `.backup/${entry.name}`,
        createdAt: manifest?.createdAt ?? stat.mtime.toISOString(),
        backedUp: Array.isArray(manifest?.backedUp) ? manifest.backedUp : [],
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.name.localeCompare(a.name));
}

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
    backupSnapshots: listBackupSnapshots(rootDir),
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
    enums: STUDIO_ENUMS,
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

  const siteUrl =
    readEffectiveEnvValue(rootDir, 'SITE_URL', process.env) ||
    String(process.env.APP_URL || '').trim();
  const stagingEnv = readEffectiveEnvValue(rootDir, 'STAGING_NOINDEX', process.env);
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
    isTruthyEnvFlag(stagingEnv) ||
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

  const assetsRoot = path.resolve(rootDir, 'src', 'assets');
  const assetExists = (rawRef) => {
    if (!/^\/?src\/assets\//i.test(rawRef)) return false;
    const rel = rawRef.replace(/^\/?src\/assets\/+/i, '');
    const candidate = path.resolve(assetsRoot, rel);
    return candidate.startsWith(assetsRoot + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile();
  };
  const logoObj = mergedConfig.brand?.logo;
  for (const variant of ['light', 'dark']) {
    const rawLogo = typeof logoObj?.[variant] === 'string' ? logoObj[variant].trim() : '';
    if (!rawLogo || /^https?:\/\//i.test(rawLogo)) continue;
    if (isDisallowedPublicImageRef(rawLogo)) {
      pushCheck(
        'error',
        `brand.logo.${variant} ("${rawLogo}") points outside src/assets/.`,
        `Move to "${suggestSrcAssetsPath(rawLogo)}" and update Brand Logos in Config & Branding.`,
        'config',
        'brand'
      );
    } else if (!assetExists(rawLogo)) {
      pushCheck(
        'warn',
        `brand.logo.${variant} ("${rawLogo}") does not exist in src/assets/.`,
        'Upload a brand logo or update Brand Logos in Config & Branding.',
        'config',
        'brand'
      );
    }
  }
  if (logoObj?.byLocale && typeof logoObj.byLocale === 'object') {
    for (const [loc, locLogo] of Object.entries(logoObj.byLocale)) {
      if (!locLogo || typeof locLogo !== 'object') continue;
      for (const variant of ['light', 'dark']) {
        const rawLogo = typeof locLogo[variant] === 'string' ? locLogo[variant].trim() : '';
        if (!rawLogo || /^https?:\/\//i.test(rawLogo)) continue;
        if (isDisallowedPublicImageRef(rawLogo)) {
          pushCheck(
            'error',
            `brand.logo.byLocale.${loc}.${variant} ("${rawLogo}") points outside src/assets/.`,
            `Move to "${suggestSrcAssetsPath(rawLogo)}" and update per-locale logo overrides.`,
            'config',
            'brand'
          );
        } else if (!assetExists(rawLogo)) {
          pushCheck(
            'warn',
            `brand.logo.byLocale.${loc}.${variant} ("${rawLogo}") does not exist in src/assets/.`,
            'Upload a brand logo or update per-locale logo overrides in Config & Branding.',
            'config',
            'brand'
          );
        }
      }
    }
  }
  const rawOgPath = typeof mergedConfig.site?.socialImage?.path === 'string' ? mergedConfig.site.socialImage.path.trim() : '';
  if (rawOgPath && isDisallowedPublicImageRef(rawOgPath)) {
    pushCheck(
      'error',
      `site.socialImage.path ("${rawOgPath}") points outside src/assets/.`,
      `Move to "${suggestSrcAssetsPath(rawOgPath)}" and update site.socialImage.path.`,
      'config',
      'site'
    );
  } else if (rawOgPath && /^\/?src\/assets\//i.test(rawOgPath) && !assetExists(rawOgPath)) {
    pushCheck(
      'error',
      `site.socialImage.path ("${rawOgPath}") does not exist in src/assets/.`,
      'Pick a valid image in Media Manager or reset site.socialImage.path to src/assets/og-default.png.',
      'config',
      'site'
    );
  }

  const presets = loadThemePresets(rootDir);
  const checkedCommercial = new Set();
  for (const loc of localeConfig.locales) {
    const resolved = normalizeLocaleTypography(loc, localeConfig.metadata?.[loc], presets);
    for (const presetKey of new Set([resolved.bodyPreset, resolved.displayPreset])) {
      if (!presetKey || checkedCommercial.has(`${loc}:${presetKey}`)) continue;
      checkedCommercial.add(`${loc}:${presetKey}`);
      const commercialCheck = inspectCommercialFontSetup(rootDir, presetKey);
      if (!commercialCheck.isCommercial) continue;
      if (!commercialCheck.hasFontFace) {
        pushCheck(
          'warn',
          `Locale "${loc}" uses commercial font preset "${commercialCheck.preset}" without an active @font-face in client/styles.css.`,
          'Place licensed .woff2 files in public/fonts/ and uncomment the matching @font-face rule in client/styles.css.',
          'i18n'
        );
      } else if (commercialCheck.missingFiles.length > 0) {
        pushCheck(
          'error',
          `@font-face for "${commercialCheck.preset}" references missing file(s): ${commercialCheck.missingFiles.join(', ')}.`,
          'Upload the missing font file(s) under public/ or fix the url(...) paths in client/styles.css.',
          'i18n'
        );
      }
    }
  }

  const starterAssets = inspectStarterDefaultAssets(rootDir);
  if (starterAssets.unchangedFavicons.length > 0) {
    pushCheck(
      'warn',
      `Starter default favicon asset(s) have not been replaced: ${starterAssets.unchangedFavicons.join(', ')}.`,
      'Generate or replace public/favicon.svg & public/favicon.ico via assets:generate --brand-only or upload client favicon files.',
      'tools',
      'assets'
    );
  }
  if (starterAssets.unchangedOg.length > 0) {
    pushCheck(
      'warn',
      `Starter default OG image is unchanged (${starterAssets.unchangedOg.join(', ')}).`,
      'Replace src/assets/og-default.png or run assets:generate --force for the client social preview.',
      'tools',
      'assets'
    );
  }

  const apiReadiness = inspectApiConfigReadiness(rootDir, mergedConfig, envInfo.vars || {});
  if (apiReadiness.invalidEnvProvider) {
    pushCheck(
      'error',
      `PUBLIC_API_PROVIDER ("${apiReadiness.rawEnvProvider}") is invalid.`,
      'Set PUBLIC_API_PROVIDER to one of: custom, web3forms, formspree, basin, webhook in Project & Wizard -> .env.',
      'wizard'
    );
  }
  if (apiReadiness.missingWeb3formsKey) {
    pushCheck(
      'warn',
      'api.provider is "web3forms" but neither api.accessKey nor PUBLIC_WEB3FORMS_KEY is set.',
      'Set api.accessKey in Config & Branding or PUBLIC_WEB3FORMS_KEY in Project & Wizard -> .env.',
      'config',
      'analytics'
    );
  }

  const { hasContactEndpoint, contactEmail, hasPlaceholderEmail } = apiReadiness;
  if (!hasContactEndpoint && !contactEmail) {
    pushCheck(
      'warn',
      'Both api.baseUrl and site.contactEmail are empty.',
      'Set site.contactEmail (mailto fallback) or configure a form API provider.',
      'config',
      'analytics'
    );
  } else if (hasPlaceholderEmail) {
    pushCheck(
      'warn',
      contactEmail
        ? `site.contactEmail ("${contactEmail}") uses a placeholder domain.`
        : 'site.contactEmail is empty — configure the client email for mailto fallback & Schema.org metadata.',
      'Set site.contactEmail in Config & Branding -> Site Identity.',
      'config',
      'site'
    );
  } else {
    pushCheck('ok', 'Contact form destination & site.contactEmail are configured.', '', 'config', 'analytics');
  }

  const demoFormCheck = inspectDemoForms(rootDir, mergedConfig, localeConfig.locales, envInfo.vars || {});
  if (demoFormCheck.testEndpoints.length > 0) {
    const sample = demoFormCheck.testEndpoints.map((e) => `${e.label} (${e.url})`).join(', ');
    pushCheck(
      'warn',
      `Test/placeholder API endpoints configured: ${sample}.`,
      'Replace test URLs with production endpoints before client handoff.',
      'config',
      'analytics'
    );
  }
  if (demoFormCheck.issues.length > 0) {
    const sample = demoFormCheck.issues
      .slice(0, 3)
      .map((i) => `${i.source}: ${i.reason}`)
      .join('; ');
    pushCheck(
      'warn',
      `${demoFormCheck.issues.length} active demo/test form(s) detected (${sample}${demoFormCheck.issues.length > 3 ? '; …' : ''}).`,
      'Mark showcase pages (components) as draft: true or remove preview/demo forms before handoff.',
      'content'
    );
  } else if (demoFormCheck.testEndpoints.length === 0) {
    pushCheck('ok', 'No active demo/test forms or sandbox webhook URLs detected.', '', 'content');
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

  const disallowedPublicImages = findDisallowedPublicImages(rootDir);
  if (disallowedPublicImages.length > 0) {
    const sample = disallowedPublicImages
      .slice(0, 3)
      .map((item) => `${item.relPath} → ${item.suggestion}`)
      .join(', ');
    const hasPublicUploads = disallowedPublicImages.some((item) =>
      item.relPath.startsWith('public/uploads/')
    );
    pushCheck(
      'error',
      `${disallowedPublicImages.length} disallowed image file(s) in public/ outside root favicon/PWA whitelist (${sample}${disallowedPublicImages.length > 3 ? ', …' : ''}).`,
      hasPublicUploads
        ? `Move to "${disallowedPublicImages[0].suggestion}" or run "npm run media:optimize" (Studio Tools -> media:optimize) for public/uploads/.`
        : `Move image file(s) to src/assets/ (e.g. "${disallowedPublicImages[0].suggestion}") and update references.`,
      'tools',
      'assets'
    );
  }

  const disallowedConfigImgs = collectConfigImageRefs(mergedConfig).filter(
    (entry) => entry.field !== 'ui.homeSections' && isDisallowedPublicImageRef(entry.ref)
  );
  if (disallowedConfigImgs.length > 0) {
    const first = disallowedConfigImgs[0];
    pushCheck(
      'error',
      `${disallowedConfigImgs.length} config image reference(s) point outside src/assets/ (${first.field}: "${first.ref}").`,
      `Move the image to "${suggestSrcAssetsPath(first.ref)}" and update ${first.field}.`,
      'config',
      'brand'
    );
  }

  const disallowedClientRefs = findDisallowedClientImageRefs(rootDir);
  if (disallowedClientRefs.length > 0) {
    const first = disallowedClientRefs[0];
    pushCheck(
      'error',
      `${disallowedClientRefs.length} disallowed root-relative image reference(s) in client/ (${first.file}: "${first.ref}").`,
      `Move artwork to "${first.suggestion}" and resolve via src/assets/ or <ResponsiveImage>.`,
      'tools',
      'assets'
    );
  }

  const homeSectionRefs = Array.isArray(mergedConfig.ui?.homeSections)
    ? collectSectionAssetRefs(mergedConfig.ui.homeSections)
    : [];
  const brokenHomeSectionRefs = homeSectionRefs.filter(
    (ref) => isDisallowedPublicImageRef(ref) || !isExistingAssetRef(ref, rootDir, rootDir)
  );
  if (brokenHomeSectionRefs.length > 0) {
    const firstBroken = brokenHomeSectionRefs[0];
    const hasDisallowed = brokenHomeSectionRefs.some((ref) => isDisallowedPublicImageRef(ref));
    pushCheck(
      'error',
      `${brokenHomeSectionRefs.length} ui.homeSections image reference(s) ${hasDisallowed ? 'point outside src/assets/ or to missing files' : 'point to missing files'} (${brokenHomeSectionRefs.slice(0, 3).join(', ')}${brokenHomeSectionRefs.length > 3 ? ', …' : ''}).`,
      hasDisallowed
        ? `Move artwork to "${suggestSrcAssetsPath(firstBroken)}" and update Home Sections.`
        : 'Fix or re-select broken image paths in Home Sections.',
      'config',
      'ui'
    );
  }

  const starterTopBanner = inspectStarterTopBanner(mergedConfig);
  if (starterTopBanner.activeStarterBanners.length > 0) {
    pushCheck(
      'warn',
      `ui.topBanner is enabled with starter fallback text (${starterTopBanner.activeStarterBanners.join(', ')}).`,
      'Customize ui.topBanner messages or disable ui.topBanner before handoff.',
      'config',
      'banner'
    );
  }

  const knownTypeSet = new Set(getKnownTypes(rootDir));
  const activeContentTypes = readContentTypes(mergedConfig, rootDir).filter(
    (type) => knownTypeSet.has(type.key) && (type.key === 'pages' || type.enabled !== false)
  );
  const brokenContentRefs = [];
  const disallowedContentRefs = [];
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
        const { data, body } = parseFrontmatter(source);
        const entryRefs = [
          ...(typeof data.image === 'string' && data.image.trim() ? [data.image.trim()] : []),
          ...(Array.isArray(data.sections) ? collectSectionAssetRefs(data.sections) : []),
          ...collectMdxAssetRefs(body),
        ];
        for (const ref of entryRefs) {
          if (isDisallowedPublicImageRef(ref)) {
            disallowedContentRefs.push({
              ref,
              suggestion: suggestSrcAssetsPath(ref, { collection: type.key, group }),
            });
          } else if (!isExistingAssetRef(ref, rootDir, groupDir)) {
            brokenContentRefs.push(ref);
          }
        }
      }
    }
  }

  const brokenContentImages = brokenContentRefs.length;
  if (disallowedContentRefs.length > 0) {
    pushCheck(
      'error',
      `${disallowedContentRefs.length} content image reference(s) use disallowed public/root-relative paths (${disallowedContentRefs.slice(0, 3).map((r) => r.ref).join(', ')}${disallowedContentRefs.length > 3 ? ', …' : ''}).`,
      `Move artwork to "${disallowedContentRefs[0].suggestion}" and reference src/assets/... instead.`,
      'content'
    );
  }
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
  if (
    disallowedContentRefs.length === 0 &&
    brokenContentImages === 0 &&
    placeholderContentSlugs.length === 0 &&
    contentTodoCount === 0
  ) {
    pushCheck('ok', 'Content collections have valid image paths, native slugs, and no [TODO:] markers.', '', 'content');
  }

  const stagingModeActive =
    isTruthyEnvFlag(stagingEnv) ||
    mergedConfig.site?.robotsPolicy === 'staging-noindex';

  const i18nDetailParts = [];
  if (syncPreview.totalAdded > 0) i18nDetailParts.push(`${syncPreview.totalAdded} missing key(s)`);
  if (todoCount + contentTodoCount > 0) i18nDetailParts.push(`${todoCount + contentTodoCount} [TODO:]`);
  if (placeholderContentSlugs.length > 0) {
    i18nDetailParts.push(`${placeholderContentSlugs.length} placeholder slug(s)`);
  }

  const handoffChecklist = [
    {
      id: 'brand-assets',
      passed: starterAssets.unchangedFavicons.length === 0 && starterAssets.unchangedOg.length === 0,
      labelEn: 'Replace default favicon & og-default.png',
      labelFa: 'تعویض favicon و og-default.png پیش‌فرض استارتر',
      detail:
        starterAssets.unchanged.length > 0
          ? starterAssets.unchanged.join(', ')
          : 'Custom brand favicon & OG image ready.',
      tab: 'tools',
      subTab: 'assets',
      cli: 'assets:generate',
      cliForce: starterAssets.unchangedOg.length > 0,
      cliBrandOnly: starterAssets.unchangedOg.length === 0,
    },
    {
      id: 'contact-email',
      passed: !isPlaceholderContactEmail(contactEmail),
      labelEn: 'Configure client site.contactEmail',
      labelFa: 'تنظیم ایمیل واقعی مشتری (site.contactEmail)',
      detail: contactEmail || 'Not configured yet',
      tab: 'config',
      subTab: 'site',
    },
    {
      id: 'demo-forms',
      passed: demoFormCheck.clean,
      labelEn: 'Disable showcase/demo forms & test webhooks',
      labelFa: 'غیرفعال‌سازی فرم‌های آزمایشی و دمو',
      detail: demoFormCheck.clean
        ? 'No active demo forms or test endpoints.'
        : `${demoFormCheck.issues.length + demoFormCheck.testEndpoints.length} active demo form/endpoint item(s)`,
      tab: 'content',
      subTab: '',
    },
    {
      id: 'site-url-seo',
      passed: Boolean(siteUrl) && !isPlaceholderSiteUrl(siteUrl) && !stagingModeActive,
      labelEn: 'Set production SITE_URL & disable staging noindex',
      labelFa: 'تنظیم SITE_URL تولید و غیرفعال‌سازی noindex موقت',
      detail: stagingModeActive
        ? 'Staging noindex is active'
        : siteUrl || 'SITE_URL missing',
      tab: stagingModeActive ? 'config' : 'wizard',
      subTab: stagingModeActive ? 'site' : '',
    },
    {
      id: 'i18n-content',
      passed:
        syncPreview.totalAdded === 0 &&
        todoCount === 0 &&
        contentTodoCount === 0 &&
        placeholderContentSlugs.length === 0,
      labelEn: 'Complete translations & localized slugs',
      labelFa: 'تکمیل ترجمه‌ها و اسلاگ‌های بومی ([TODO:])',
      detail:
        i18nDetailParts.length === 0
          ? 'All locales and slugs ready.'
          : i18nDetailParts.join(' · '),
      tab: todoCount + syncPreview.totalAdded > 0 ? 'i18n' : 'content',
      subTab: '',
      ...(syncPreview.totalAdded > 0 ? { cli: 'i18n:sync-keys' } : {}),
    },
  ];

  const errors = checks.filter((c) => c.level === 'error').length;
  const warnings = checks.filter((c) => c.level === 'warn').length;
  const passed = checks.filter((c) => c.level === 'ok').length;
  const status = errors > 0 ? 'error' : warnings > 0 ? 'warn' : 'ok';

  return {
    ok: true,
    status,
    summary: { errors, warnings, passed },
    checks,
    handoffChecklist,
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
      if (payload.addToNav) args.push('--add-to-nav');
      if (payload.navIcon) args.push(`--nav-icon=${assertSafeKey(payload.navIcon, 'nav icon')}`);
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
      const calendar = payload.calendar ? String(payload.calendar).trim() : '';
      if (calendar) {
        if (!VALID_LOCALE_CALENDARS.has(calendar)) {
          throw new Error(`Invalid calendar "${calendar}". Expected one of: ${[...VALID_LOCALE_CALENDARS].join(', ')}.`);
        }
        args.push(`--calendar=${calendar}`);
      }
      const validPresets = new Set(TYPOGRAPHY_PRESET_KEYS);
      const validSpacings = new Set(TYPOGRAPHY_LETTER_SPACING_MODES);
      const bodyPreset = String(payload.bodyPreset || payload.font || '').trim();
      if (bodyPreset) {
        if (!validPresets.has(bodyPreset)) {
          throw new Error(`Invalid bodyPreset "${bodyPreset}". Expected one of: ${TYPOGRAPHY_PRESET_KEYS.join(', ')}.`);
        }
        args.push(`--body-font=${bodyPreset}`);
      }
      const displayPreset = String(payload.displayPreset || '').trim();
      if (displayPreset) {
        if (!validPresets.has(displayPreset)) {
          throw new Error(`Invalid displayPreset "${displayPreset}". Expected one of: ${TYPOGRAPHY_PRESET_KEYS.join(', ')}.`);
        }
        args.push(`--display-font=${displayPreset}`);
      }
      if (payload.lineHeight !== undefined && payload.lineHeight !== '' && payload.lineHeight !== null) {
        const lh = Number(payload.lineHeight);
        if (!Number.isFinite(lh) || lh < 0.9 || lh > 3) {
          throw new Error('Invalid lineHeight: expected a finite number between 0.9 and 3.0.');
        }
        args.push(`--line-height=${lh}`);
      }
      const letterSpacing = String(payload.letterSpacing || '').trim();
      if (letterSpacing) {
        if (!validSpacings.has(letterSpacing)) {
          throw new Error(`Invalid letterSpacing "${letterSpacing}". Expected zero or natural.`);
        }
        args.push(`--letter-spacing=${letterSpacing}`);
      }
      const ogFontPath = String(payload.ogFontPath || '').trim();
      if (ogFontPath) {
        if (/[;{}]/.test(ogFontPath)) {
          throw new Error('Invalid ogFontPath.');
        }
        args.push(`--og-font=${ogFontPath}`);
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
      if (payload.cleanUploads) args.push('--clean-uploads');
      if (payload.cleanMessages) args.push('--clean-messages');
      if (payload.keepClientCode) args.push('--keep-client-code');
      if (payload.backup) args.push('--backup');
      return { cmd: node, args };
    }
    case 'site:restore': {
      const args = [binScript('site-restore.mjs')];
      if (payload.list) {
        args.push('--list');
        return { cmd: node, args };
      }
      if (payload.from) {
        const rawFrom = String(payload.from).trim();
        const backupRoot = path.join(rootDir, '.backup');
        const resolved = assertConfinedPath(backupRoot, path.resolve(rootDir, rawFrom));
        const relFrom = path.relative(rootDir, resolved).replace(/\\/g, '/');
        args.push(`--from=${relFrom}`);
      } else {
        args.push('--latest');
      }
      if (payload.dryRun) {
        args.push('--dry-run');
      } else {
        args.push('--yes');
      }
      return { cmd: node, args };
    }
    case 'media:optimize': {
      const args = [binScript('media-optimize.mjs')];
      if (payload.dryRun) args.push('--dry-run');
      if (payload.keep) args.push('--keep');
      if (payload.quality !== undefined && payload.quality !== '') {
        const q = Number(payload.quality);
        if (!Number.isInteger(q) || q < 1 || q > 100) {
          throw new Error('media:optimize quality must be an integer between 1 and 100.');
        }
        args.push(`--quality=${q}`);
      }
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
      if (payload.handoff || payload.strict) args.push('--handoff');
      if (payload.ci) args.push('--ci');
      return { cmd: node, args };
    }
    case 'client:doctor': {
      const args = [binScript('doctor.mjs')];
      if (payload.strict !== false || payload.handoff) args.push('--strict');
      if (payload.ci) args.push('--ci');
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
          localNodeStep('knip', 'knip', []),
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

function isPrivateOrReservedIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIp(rawIp) {
  const ip = String(rawIp || '').trim().split('%')[0].toLowerCase();
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = Number.parseInt(hexParts[0], 16);
        const lo = Number.parseInt(hexParts[1], 16);
        if (Number.isInteger(hi) && Number.isInteger(lo)) {
          return isPrivateOrReservedIpv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
        }
      }
      return true;
    }
    const firstWord = Number.parseInt(ip.split(':')[0] || '0', 16);
    if ((firstWord & 0xfe00) === 0xfc00) return true; // ULA fc00::/7
    if ((firstWord & 0xffc0) === 0xfe80) return true; // Link-local fe80::/10
    if ((firstWord & 0xff00) === 0xff00) return true; // Multicast ff00::/8
    return false;
  }
  return true;
}

export async function assertSafeWebhookTargetUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw Object.assign(new Error('Webhook target must be a valid absolute HTTP(S) URL.'), { statusCode: 400 });
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw Object.assign(new Error('Webhook protocol must be http: or https:.'), { statusCode: 400 });
  }
  if (parsed.username || parsed.password) {
    throw Object.assign(new Error('Webhook URL must not include embedded credentials.'), { statusCode: 400 });
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.arpa')
  ) {
    throw Object.assign(new Error(`Blocked internal/local webhook host "${hostname}".`), { statusCode: 400 });
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw Object.assign(new Error(`Blocked private or reserved IP address "${hostname}".`), { statusCode: 400 });
    }
    return parsed;
  }
  let records;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw Object.assign(new Error(`Could not resolve webhook host "${hostname}".`), { statusCode: 400 });
  }
  if (!Array.isArray(records) || records.length === 0) {
    throw Object.assign(new Error(`No DNS records found for "${hostname}".`), { statusCode: 400 });
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw Object.assign(new Error(`Blocked private/reserved DNS target for "${hostname}".`), { statusCode: 400 });
    }
  }
  return parsed;
}

export async function testWebhookEndpoint(rootDir = defaultRootDir, payload = {}) {
  const mergedConfig = readMergedConfig(rootDir);
  const envVars = parseAllowListedEnv(rootDir).vars || {};
  const formKey = payload.formKey ? assertSafeKey(String(payload.formKey).trim(), 'formKey') : 'contact';
  const provider = String(payload.provider || envVars.PUBLIC_API_PROVIDER || mergedConfig.api?.provider || 'custom').trim();

  let rawTarget = typeof payload.url === 'string' ? payload.url.trim() : '';
  if (!rawTarget) {
    const baseUrl = String(envVars.PUBLIC_API_BASE_URL || mergedConfig.api?.baseUrl || '').trim();
    const envEndpoint =
      formKey === 'contact'
        ? envVars.PUBLIC_CONTACT_API_URL
        : formKey === 'newsletter'
          ? envVars.PUBLIC_NEWSLETTER_API_URL
          : '';
    const customEndpoint = String(envEndpoint || mergedConfig.api?.endpoints?.[formKey] || '').trim();

    if (/^https?:\/\//i.test(customEndpoint)) {
      rawTarget = customEndpoint;
    } else if (/^https?:\/\//i.test(baseUrl)) {
      const suffix = customEndpoint ? `/${customEndpoint.replace(/^\/+/, '')}` : '';
      rawTarget = `${baseUrl.replace(/\/+$/, '')}${suffix}`;
    } else if (provider === 'web3forms') {
      rawTarget = 'https://api.web3forms.com/submit';
    }
  }

  if (!rawTarget) {
    throw Object.assign(
      new Error('No absolute API URL is configured. Set an https:// api.baseUrl, endpoint, or provider "web3forms".'),
      { statusCode: 400 }
    );
  }

  const parsed = await assertSafeWebhookTargetUrl(rawTarget);
  const accessKey = String(envVars.PUBLIC_WEB3FORMS_KEY || mergedConfig.api?.accessKey || '').trim();
  const bodyObj = {
    name: 'Studio Endpoint Test',
    email: 'studio-test@example.invalid',
    message: `Connectivity check from Studio for "${formKey}" (${provider}).`,
    source: 'studio-endpoint-test',
    ...(provider === 'web3forms' && accessKey ? { access_key: accessKey } : {}),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  const startedAt = Date.now();
  try {
    const response = await fetch(parsed.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(bodyObj),
      redirect: 'manual',
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    const rawText = await response.text().catch(() => '');
    const sanitizedText = accessKey ? rawText.split(accessKey).join('[REDACTED]') : rawText;
    return {
      ok: response.ok,
      status: response.status,
      statusText: response.statusText || '',
      redirected: response.status >= 300 && response.status < 400,
      latencyMs,
      targetHost: parsed.host,
      provider,
      formKey,
      preview: sanitizedText.slice(0, 240),
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    return {
      ok: false,
      status: 0,
      statusText: err?.name === 'AbortError' ? 'Timeout (5000ms)' : err?.message || 'Network request failed',
      redirected: false,
      latencyMs,
      targetHost: parsed.host,
      provider,
      formKey,
      preview: '',
    };
  } finally {
    clearTimeout(timer);
  }
}
