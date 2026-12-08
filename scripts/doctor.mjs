#!/usr/bin/env node
/**
 * Pre-flight health check for a project built from this starter.
 *
 * Inspects three-tier configuration (`app.config.json` + `client/config.json` + `client/cms.json`),
 * `client/locales.json`, merged dictionaries, brand assets, contact/demo form readiness, and content health.
 *
 * Usage:
 *   npm run doctor -- [--json] [--handoff] [--strict] [--ci]
 *   npm run client:doctor -- --strict [--ci]
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  inspectApiConfigReadiness,
  inspectDemoForms,
  inspectStarterDefaultAssets,
  inspectStarterTopBanner,
} from './lib/client-readiness.mjs';
import {
  inspectClientBlockRegistrations,
  inspectClientTemplateRegistrations,
  inspectCustomSectionHero,
} from './lib/client-templates.mjs';
import {
  contentDirFor,
  getKnownTypes,
  groupDirs,
  readContentTypes,
  rootDir,
} from './lib/content-types.mjs';
import { CORE_RESERVED_ROUTE_BASES } from './lib/content-constants.mjs';
import { inspectCommercialFontSetup } from './lib/brand-fonts.mjs';
import {
  HERO_SECTION_NAMES,
  TYPOGRAPHY_LETTER_SPACING_MODES,
  TYPOGRAPHY_PRESET_KEYS,
} from './lib/schema-rules.mjs';
import { detectPkgManager, installDepsCmd } from './lib/pkg-manager.mjs';
import {
  clientConfigPathFor,
  cmsConfigPathFor,
  coreConfigPathFor,
  mergeLayeredConfig,
} from './lib/config.mjs';
import { validateRedirects } from './lib/redirects.mjs';
import { localeConfigPathFor, readLocaleConfig } from './lib/locales.mjs';
import {
  readCoreMessages,
  readMergedMessages,
  stripSchema,
} from './lib/merge-messages.mjs';
import {
  computeMessagesSourceHash,
  PARAGLIDE_STAMP_FILENAME,
} from './lib/compile-messages.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import { collectMdxAssetRefs, parseMdxSections } from './lib/mdx-sections.mjs';
import {
  collectConfigImageRefs,
  collectSectionAssetRefs,
  findDisallowedClientImageRefs,
  findDisallowedPublicImages,
  findImagesInContentDir,
  findImagesInStarterContentDir,
  isDisallowedPublicImageRef,
  isExistingAssetRef,
  suggestSrcAssetsPath,
} from './lib/image-reference.mjs';
import {
  findMissingPublicDownloads,
  formatGroupedMissingDownloads,
} from './lib/download-links.mjs';
import { findPlaceholderSlugs } from './lib/slug.mjs';
import {
  CLARITY_ID_RE,
  GA4_ID_RE,
  GTM_ID_RE,
  HEX_COLOR_RE,
  isDefaultSiteAuthor,
  isPlaceholderSiteUrl,
  isPlaceholderSocialUrl,
  isStarterBrandName,
  isTruthyEnvFlag,
  readDotEnvValue,
  VALID_ROBOTS_POLICIES,
  VALID_SOCIAL_CARD_MODES,
  validateCustomOgFontPath,
} from './lib/validate.mjs';

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`Usage: npm run client:doctor -- [options]

Options:
  --strict / --handoff   Escalate client-readiness warnings to failing errors (recommended before delivery)
  --json                 Emit machine-readable JSON report
  --ci / --format=github Emit GitHub Actions workflow annotations (::error:: / ::warning::)
  --quiet                Suppress per-item passed checks in human output
`);
  process.exit(0);
}

const wantsJson = process.argv.includes('--json');
const wantsCi = process.argv.includes('--ci') || process.argv.includes('--format=github');
const wantsQuiet = process.argv.includes('--quiet');
const isHandoff = process.argv.includes('--handoff') || process.argv.includes('--strict');
const strictLevel = isHandoff ? 'error' : 'warn';
const findings = [];
const add = (level, title, fix) => findings.push({ level, title, fix });

const RESERVED_BASES = new Set(CORE_RESERVED_ROUTE_BASES);

// ---------------------------------------------------------------- runtime ---
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8'));
const requiredNode = /(\d+)\.(\d+)\.(\d+)/.exec(packageJson.engines?.node ?? '');
const [major, minor] = process.versions.node.split('.').map(Number);
if (requiredNode) {
  const needed = requiredNode.slice(1, 3).map(Number);
  const tooOld = major < needed[0] || (major === needed[0] && minor < needed[1]);
  if (tooOld) {
    add(
      'error',
      `Node ${process.versions.node} is older than the required ${packageJson.engines.node}.`,
      'Install the version pinned in package.json "engines".'
    );
  } else {
    add('ok', `Node ${process.versions.node} satisfies ${packageJson.engines.node}.`);
  }
}

const hasLockfile =
  fs.existsSync(path.join(rootDir, 'package-lock.json')) ||
  fs.existsSync(path.join(rootDir, 'pnpm-lock.yaml')) ||
  fs.existsSync(path.join(rootDir, 'bun.lock')) ||
  fs.existsSync(path.join(rootDir, 'bun.lockb'));
if (!hasLockfile) {
  add(
    strictLevel,
    'No lockfile (package-lock.json, pnpm-lock.yaml, or bun.lock) found.',
    `Run \`${installDepsCmd(detectPkgManager(rootDir))}\` and commit the lockfile.`
  );
} else {
  add('ok', 'Dependency lockfile is present.');
}

// ----------------------------------------------------------------- config ---
let coreConfig = null;
let clientConfig = {};
let cmsConfig = {};
let appConfig = null;

try {
  coreConfig = JSON.parse(fs.readFileSync(coreConfigPathFor(rootDir), 'utf-8'));
  add('ok', 'app.config.json parses.');
} catch (error) {
  add('error', `app.config.json is not valid JSON: ${error.message}`, 'Fix the JSON syntax.');
}

const clientCfgPath = clientConfigPathFor(rootDir);
if (fs.existsSync(clientCfgPath)) {
  try {
    const raw = fs.readFileSync(clientCfgPath, 'utf-8').trim();
    clientConfig = raw ? JSON.parse(raw) : {};
    add('ok', 'client/config.json parses.');
  } catch (error) {
    add('error', `client/config.json is not valid JSON: ${error.message}`, 'Fix the JSON syntax.');
  }
} else {
  add('warn', 'client/config.json is missing.', 'Create `{}` in client/config.json or run `npm run site:init`.');
}

const cmsCfgPath = cmsConfigPathFor(rootDir);
if (fs.existsSync(cmsCfgPath)) {
  try {
    const raw = fs.readFileSync(cmsCfgPath, 'utf-8').trim();
    cmsConfig = raw ? JSON.parse(raw) : {};
    add('ok', 'client/cms.json parses.');
  } catch (error) {
    add('error', `client/cms.json is not valid JSON: ${error.message}`, 'Fix the JSON syntax.');
  }
}

if (coreConfig) {
  appConfig = mergeLayeredConfig(coreConfig, clientConfig, cmsConfig);
}

let locales = [];
let defaultLocale = 'en';
let localeConfigData = null;
try {
  localeConfigData = readLocaleConfig(rootDir);
  locales = localeConfigData.locales;
  defaultLocale = localeConfigData.defaultLocale || locales[0] || 'en';
  add('ok', `client/locales.json defines ${locales.length} locale(s) (default: ${defaultLocale}).`);
} catch (error) {
  add('error', error instanceof Error ? error.message : String(error), 'Create valid client/locales.json.');
}

const knownTypes = getKnownTypes(rootDir);
const types = appConfig ? readContentTypes(appConfig, rootDir) : [];

const unknown = types.filter((type) => !knownTypes.includes(type.key));
for (const type of unknown) {
  add(
    'error',
    `Unknown content type "${type.key}" in content.types.`,
    `Register its collection in client/content.ts or remove it from client/config.json (known: ${knownTypes.join(', ')}).`
  );
}

const seenBases = new Map();
for (const type of types) {
  if (type.key === 'pages') continue;
  if (!type.base) {
    add('error', `Content type "${type.key}" has an empty base.`, 'Give it a route segment.');
    continue;
  }
  if (RESERVED_BASES.has(type.base) || locales.includes(type.base)) {
    add(
      'error',
      `Content type "${type.key}" uses the reserved base "${type.base}".`,
      'Pick another segment; the router, the build output and locale prefixes own those paths.'
    );
  }
  if (seenBases.has(type.base)) {
    add(
      'error',
      `Content types "${seenBases.get(type.base)}" and "${type.key}" share the base "${type.base}".`,
      'Give each type its own route segment.'
    );
  }
  seenBases.set(type.base, type.key);
}

const disabled = types.filter((type) => !type.enabled);
if (disabled.length > 0) {
  add(
    'warn',
    `Disabled content type(s): ${disabled.map((type) => type.key).join(', ')}.`,
    'Their routes, sitemap entries and navigation links are not built. Re-enable with `npm run content:enable -- <type>`.'
  );
}

if (appConfig) {
  if (isStarterBrandName(appConfig.site?.name)) {
    add(
      strictLevel,
      `Site name is still the template default ("${appConfig.site?.name}").`,
      'Run `npm run site:init` or set site overrides in client/config.json.'
    );
  } else {
    add('ok', `Site identity is customised (${appConfig.site.name}).`);
  }

  if (isHandoff && isDefaultSiteAuthor(appConfig.site?.author)) {
    add(
      'error',
      `Default site author is still "${appConfig.site?.author || '(empty)'}" in handoff mode.`,
      'Set site.author in client/config.json or pass `--author` to `site:init` / `client:bootstrap`.'
    );
  }

  const starterAssets = inspectStarterDefaultAssets(rootDir);
  if (starterAssets.unchangedFavicons.length > 0) {
    add(
      strictLevel,
      `Starter default favicon asset(s) have not been replaced: ${starterAssets.unchangedFavicons.join(', ')}.`,
      'Replace public/favicon.svg & public/favicon.ico for the client brand or run `npm run assets:generate -- --brand-only`.'
    );
  }
  if (starterAssets.unchangedOg.length > 0) {
    add(
      strictLevel,
      `Starter default social share image is unchanged (${starterAssets.unchangedOg.join(', ')}).`,
      'Replace src/assets/og-default.png with the client social preview or run `npm run assets:generate -- --force`.'
    );
  }

  const logoObj = appConfig.brand?.logo;
  const assetsRoot = path.resolve(rootDir, 'src', 'assets');
  const assetExists = (rawRef) => {
    if (!/^\/?src\/assets\//i.test(rawRef)) return false;
    const rel = rawRef.replace(/^\/?src\/assets\/+/i, '');
    const candidate = path.resolve(assetsRoot, rel);
    return candidate.startsWith(assetsRoot + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile();
  };
  for (const variant of ['light', 'dark']) {
    const rawLogo = typeof logoObj?.[variant] === 'string' ? logoObj[variant].trim() : '';
    if (!rawLogo || /^https?:\/\//i.test(rawLogo)) continue;
    if (isDisallowedPublicImageRef(rawLogo)) {
      add(
        'error',
        `brand.logo.${variant} ("${rawLogo}") points outside src/assets/.`,
        `Move the image to "${suggestSrcAssetsPath(rawLogo)}" and update brand.logo.${variant}.`
      );
    } else if (!assetExists(rawLogo)) {
      add(
        strictLevel,
        `brand.logo.${variant} ("${rawLogo}") does not exist in src/assets/.`,
        'Pass a valid asset path via `npm run site:init -- --logo=<path>` or remove the broken path.'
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
          add(
            'error',
            `brand.logo.byLocale.${loc}.${variant} ("${rawLogo}") points outside src/assets/.`,
            `Move the image to "${suggestSrcAssetsPath(rawLogo)}" and update brand.logo.byLocale.${loc}.${variant}.`
          );
        } else if (!assetExists(rawLogo)) {
          add(
            strictLevel,
            `brand.logo.byLocale.${loc}.${variant} ("${rawLogo}") does not exist in src/assets/.`,
            'Fix the localized logo path in client/config.json or remove the broken override.'
          );
        }
      }
    }
  }
  const rawOgPath = typeof appConfig.site?.socialImage?.path === 'string' ? appConfig.site.socialImage.path.trim() : '';
  if (rawOgPath && isDisallowedPublicImageRef(rawOgPath)) {
    add(
      'error',
      `site.socialImage.path ("${rawOgPath}") points outside src/assets/.`,
      `Move the social image to "${suggestSrcAssetsPath(rawOgPath)}" and set site.socialImage.path accordingly.`
    );
  } else if (rawOgPath && /^\/?src\/assets\//i.test(rawOgPath) && !assetExists(rawOgPath)) {
    add(
      'error',
      `site.socialImage.path ("${rawOgPath}") does not exist in src/assets/.`,
      'Choose an existing image from Media Manager or reset site.socialImage.path to src/assets/og-default.png.'
    );
  }
  for (const cfgImg of collectConfigImageRefs(appConfig)) {
    if (!cfgImg.field.startsWith('content.types.')) continue;
    if (isDisallowedPublicImageRef(cfgImg.ref)) {
      add(
        'error',
        `${cfgImg.field} ("${cfgImg.ref}") points outside src/assets/.`,
        `Move the image to "${suggestSrcAssetsPath(cfgImg.ref)}" and update ${cfgImg.field} in client/config.json.`
      );
    } else if (/^\/?src\/assets\//i.test(cfgImg.ref) && !assetExists(cfgImg.ref)) {
      add(
        'error',
        `${cfgImg.field} ("${cfgImg.ref}") does not exist in src/assets/.`,
        `Place the file at "${cfgImg.ref}" or update ${cfgImg.field}.`
      );
    }
  }

  const globalOgFontCheck = validateCustomOgFontPath(appConfig.brand?.ogFontPath, rootDir);
  if (!globalOgFontCheck.empty) {
    if (!globalOgFontCheck.ok && globalOgFontCheck.reason === 'missing') {
      add(
        'error',
        `brand.ogFontPath ("${globalOgFontCheck.cleanFont}") does not exist inside the workspace.`,
        'Place the client font (.ttf, .otf, or .woff2) under public/fonts/ or src/assets/ and update client/config.json.'
      );
    } else if (!globalOgFontCheck.ok && globalOgFontCheck.reason === 'format') {
      add(
        'error',
        `brand.ogFontPath ("${globalOgFontCheck.cleanFont}") uses unsupported format "${globalOgFontCheck.ext || 'none'}".`,
        'Use a .ttf, .otf, or .woff2 font file for branded OG card generation.'
      );
    } else {
      add('ok', `Custom OG font configured for brand.ogFontPath: ${globalOgFontCheck.cleanFont}.`);
    }
  }

  if (
    appConfig.site?.robotsPolicy !== undefined &&
    !VALID_ROBOTS_POLICIES.includes(appConfig.site.robotsPolicy)
  ) {
    add(
      'error',
      `Invalid site.robotsPolicy "${appConfig.site.robotsPolicy}".`,
      'Use "index" or "staging-noindex".'
    );
  }

  const presetsFile = path.join(rootDir, 'src', 'libs', 'config', 'theme-presets.json');
  if (fs.existsSync(presetsFile)) {
    const themePresets = JSON.parse(fs.readFileSync(presetsFile, 'utf-8'));
    const brand = appConfig.brand ?? {};
    if (brand.preset && !(brand.preset in themePresets.palettes)) {
      add(
        'error',
        `Unknown brand.preset "${brand.preset}" in merged config.`,
        `Use one of: ${Object.keys(themePresets.palettes).join(', ')}.`
      );
    }
    if (brand.primaryColor && !HEX_COLOR_RE.test(brand.primaryColor)) {
      add(
        'error',
        `Invalid brand.primaryColor "${brand.primaryColor}".`,
        'Use a 6-digit hex color like "#1e40af".'
      );
    }
    if (brand.accentColor && !HEX_COLOR_RE.test(brand.accentColor)) {
      add(
        'error',
        `Invalid brand.accentColor "${brand.accentColor}".`,
        'Use a 6-digit hex color like "#f59e0b".'
      );
    }
    if (brand.socialCardMode && !VALID_SOCIAL_CARD_MODES.has(brand.socialCardMode)) {
      add(
        'error',
        `Unknown brand.socialCardMode "${brand.socialCardMode}".`,
        'Use "branded", "artwork", or "default".'
      );
    }

    const inspectedCommercial = new Set();
    const typoPresets = themePresets.typographyPresets ?? {};
    for (const loc of locales) {
      const typo = localeConfigData?.metadata?.[loc]?.typography;
      if (!typo || typeof typo !== 'object') {
        add(
          'error',
          `client/locales.json metadata["${loc}"] is missing a "typography" profile.`,
          `Set typography.bodyPreset (one of: ${TYPOGRAPHY_PRESET_KEYS.join(', ')}) in client/locales.json.`
        );
        continue;
      }
      if (!typo.bodyPreset || !(typo.bodyPreset in typoPresets)) {
        add(
          'error',
          `Unknown typography.bodyPreset "${typo.bodyPreset ?? ''}" for locale "${loc}".`,
          `Use one of: ${Object.keys(typoPresets).join(', ')}.`
        );
      }
      if (typo.displayPreset !== undefined && !(typo.displayPreset in typoPresets)) {
        add(
          'error',
          `Unknown typography.displayPreset "${typo.displayPreset}" for locale "${loc}".`,
          `Use one of: ${Object.keys(typoPresets).join(', ')}.`
        );
      }
      if (
        typo.letterSpacing !== undefined &&
        !TYPOGRAPHY_LETTER_SPACING_MODES.includes(typo.letterSpacing)
      ) {
        add(
          'error',
          `Invalid typography.letterSpacing "${typo.letterSpacing}" for locale "${loc}".`,
          'Use "zero" or "natural".'
        );
      }
      if (typo.ogFontPath !== undefined) {
        const locOgCheck = validateCustomOgFontPath(typo.ogFontPath, rootDir);
        if (!locOgCheck.empty) {
          if (!locOgCheck.ok && locOgCheck.reason === 'missing') {
            add(
              'error',
              `locales.${loc}.typography.ogFontPath ("${locOgCheck.cleanFont}") does not exist inside the workspace.`,
              'Place the font (.ttf, .otf, or .woff2) under public/fonts/ or src/assets/ and update client/locales.json.'
            );
          } else if (!locOgCheck.ok && locOgCheck.reason === 'format') {
            add(
              'error',
              `locales.${loc}.typography.ogFontPath ("${locOgCheck.cleanFont}") uses unsupported format "${locOgCheck.ext || 'none'}".`,
              'Use a .ttf, .otf, or .woff2 font file for branded OG card generation.'
            );
          } else {
            add('ok', `Custom OG font configured for locales.${loc}.typography.ogFontPath: ${locOgCheck.cleanFont}.`);
          }
        }
      }

      for (const presetKey of [typo.bodyPreset, typo.displayPreset].filter(Boolean)) {
        if (inspectedCommercial.has(presetKey)) continue;
        inspectedCommercial.add(presetKey);
        const commercialFont = inspectCommercialFontSetup(rootDir, presetKey);
        if (!commercialFont.isCommercial) continue;
        if (!commercialFont.hasFontFace) {
          add(
            'warn',
            `Locale "${loc}" uses "${presetKey}" (${commercialFont.label}), which has no active @font-face rule in client/styles.css (currently falling back to Vazirmatn).`,
            'Place licensed .woff2 files in public/fonts/ and uncomment the matching @font-face rule in client/styles.css.'
          );
        } else if (commercialFont.missingFiles.length > 0) {
          add(
            'error',
            `Active @font-face for "${presetKey}" in client/styles.css references missing file(s): ${commercialFont.missingFiles.join(', ')}.`,
            'Place the missing .woff2 font file(s) under public/ or fix the url(...) paths in client/styles.css.'
          );
        } else {
          add('ok', `Commercial font "${presetKey}" (${commercialFont.label}) is configured with valid font assets.`);
        }
      }
    }
  }

  const hasPlaceholderSocial = Object.values(appConfig.social ?? {}).some((url) =>
    isPlaceholderSocialUrl(url)
  );
  if (hasPlaceholderSocial) {
    add(
      strictLevel,
      'Social links still point at placeholders.',
      'Set your client links (or clear unused keys) under `social` in client/config.json.'
    );
  }

  const apiReadiness = inspectApiConfigReadiness(rootDir, appConfig);
  if (apiReadiness.invalidEnvProvider) {
    add(
      'error',
      `PUBLIC_API_PROVIDER ("${apiReadiness.rawEnvProvider}") is invalid.`,
      'Use one of: custom, web3forms, formspree, basin, webhook in .env.'
    );
  }
  if (apiReadiness.missingWeb3formsKey) {
    add(
      strictLevel,
      'api.provider is "web3forms" but neither api.accessKey nor PUBLIC_WEB3FORMS_KEY is set.',
      'Set api.accessKey in client/config.json or PUBLIC_WEB3FORMS_KEY in .env.'
    );
  }

  const { hasContactEndpoint, contactEmail, hasPlaceholderEmail } = apiReadiness;
  if (!hasContactEndpoint && !contactEmail) {
    add(
      strictLevel,
      'The contact form has no destination (api.baseUrl and site.contactEmail are both empty).',
      'Set site.contactEmail in client/config.json for mailto fallback and/or api.baseUrl for an external endpoint.'
    );
  } else if (hasPlaceholderEmail) {
    add(
      strictLevel,
      contactEmail
        ? `site.contactEmail ("${contactEmail}") uses a placeholder address.`
        : 'site.contactEmail is empty (mailto fallback and Organization contact email are unset).',
      'Set site.contactEmail in client/config.json to the real client address before handoff.'
    );
  } else {
    add('ok', `Contact fallback address: ${contactEmail}.`);
  }

  const demoFormCheck = inspectDemoForms(rootDir, appConfig, locales);
  if (demoFormCheck.testEndpoints.length > 0) {
    const sample = demoFormCheck.testEndpoints.map((e) => `${e.label} (${e.url})`).join(', ');
    add(
      strictLevel,
      `Form/API endpoint(s) point to test or placeholder URLs: ${sample}.`,
      'Replace test URLs with production endpoints or clear them in client/config.json / .env.'
    );
  }
  if (demoFormCheck.issues.length > 0) {
    const sample = demoFormCheck.issues
      .slice(0, 3)
      .map((item) => `${item.source}: ${item.reason}`)
      .join('; ');
    add(
      strictLevel,
      `${demoFormCheck.issues.length} active demo/test form(s) found (${sample}${demoFormCheck.issues.length > 3 ? '; …' : ''}).`,
      'Set showcase pages to `draft: true` or remove `<AuthFormCard preview />` / `demo-*` test forms before delivery.'
    );
  } else if (demoFormCheck.testEndpoints.length === 0) {
    add('ok', 'No active demo/test forms or sandbox webhook URLs detected.');
  }

  const baseDictionary = locales.length ? readMergedMessages(defaultLocale, rootDir) : null;
  if (baseDictionary) {
    const messageDescription = baseDictionary.site_description;
    const appDescription = appConfig.site?.description;
    const coreDescription = coreConfig?.site?.description;
    const hasCustomSiteDescription =
      typeof appDescription === 'string' &&
      typeof coreDescription === 'string' &&
      appDescription.trim() !== coreDescription.trim();

    if (typeof messageDescription !== 'string' || !messageDescription.trim()) {
      add(
        'error',
        `Merged dictionary for "${defaultLocale}" is missing a non-empty "site_description".`,
        `Add "site_description" in client/messages/${defaultLocale}.json.`
      );
    } else if (
      (defaultLocale === 'en' || hasCustomSiteDescription) &&
      typeof appDescription === 'string' &&
      messageDescription.trim() !== appDescription.trim()
    ) {
      add(
        'warn',
        `Site description differs between merged config and "${defaultLocale}" dictionary.`,
        `Keep site.description in client/config.json aligned with site_description in client/messages/${defaultLocale}.json.`
      );
    }
  }

  const analytics = appConfig.analytics ?? {};
  const cookiesEnabled = appConfig.cookies?.enabled !== false;
  if (analytics.ga4Id && !GA4_ID_RE.test(String(analytics.ga4Id).trim())) {
    add('error', `Invalid analytics.ga4Id "${analytics.ga4Id}".`, 'Use a valid GA4 Measurement ID like "G-XXXXXXXXXX".');
  }
  if (analytics.gtmId && !GTM_ID_RE.test(String(analytics.gtmId).trim())) {
    add('error', `Invalid analytics.gtmId "${analytics.gtmId}".`, 'Use a valid Google Tag Manager ID like "GTM-XXXXXXX".');
  }
  if (analytics.clarityId && !CLARITY_ID_RE.test(String(analytics.clarityId).trim())) {
    add('error', `Invalid analytics.clarityId "${analytics.clarityId}".`, 'Use a valid Microsoft Clarity project ID.');
  }
  if (analytics.umamiWebsiteId && !analytics.umamiSrc) {
    add('error', 'analytics.umamiWebsiteId is set without analytics.umamiSrc.', 'Provide the full Umami script URL in analytics.umamiSrc.');
  }
  if (!cookiesEnabled) {
    const requireConsent = analytics.requireConsent !== false;
    const hasCookieDependent = Boolean(analytics.ga4Id || analytics.gtmId || analytics.clarityId);
    const hasCookieless = Boolean(analytics.plausibleDomain || (analytics.umamiWebsiteId && analytics.umamiSrc));
    if (hasCookieDependent && requireConsent) {
      add(
        strictLevel,
        'Cookie-dependent analytics (GA4 / GTM / Clarity) are configured while cookies.enabled is false — consent-gated tags stay inactive.',
        'Set cookies.enabled: true in client/config.json (for GDPR compliance) or set analytics.requireConsent: false if the consent banner is intentionally disabled.'
      );
    } else if (hasCookieDependent && !requireConsent) {
      add('ok', 'Cookie-dependent analytics are configured with analytics.requireConsent: false (direct mode).');
    }
    if (hasCookieless && requireConsent && analytics.allowCookielessWithoutBanner !== true) {
      add(
        strictLevel,
        'Plausible/Umami analytics are configured while cookies.enabled is false and analytics.allowCookielessWithoutBanner is false — tags will stay blocked.',
        'Enable cookies.enabled or set analytics.allowCookielessWithoutBanner: true in client/config.json.'
      );
    }
  }

  const redirects = appConfig.redirects ?? [];
  const redirectErrors = validateRedirects(redirects);
  for (const errMsg of redirectErrors) {
    add('error', errMsg, 'Fix the redirect rule in client/config.json or client/cms.json.');
  }
  if (redirects.length > 0 && redirectErrors.length === 0) {
    add('ok', `${redirects.length} redirect rule(s) validated.`);
  }

  const homeSectionRefs = Array.isArray(appConfig.ui?.homeSections)
    ? collectSectionAssetRefs(appConfig.ui.homeSections)
    : [];
  const disallowedHomeSectionRefs = homeSectionRefs.filter((ref) => isDisallowedPublicImageRef(ref));
  if (disallowedHomeSectionRefs.length > 0) {
    const sample = disallowedHomeSectionRefs
      .slice(0, 3)
      .map((ref) => `${ref} → ${suggestSrcAssetsPath(ref)}`)
      .join(', ');
    add(
      'error',
      `ui.homeSections: ${disallowedHomeSectionRefs.length} image reference(s) use disallowed public/root-relative paths (${sample}${disallowedHomeSectionRefs.length > 3 ? ', …' : ''}).`,
      `Move images under src/assets/ (e.g. "${suggestSrcAssetsPath(disallowedHomeSectionRefs[0])}") so Astro optimizes them to WebP.`
    );
  }
  const brokenHomeSectionRefs = homeSectionRefs.filter(
    (ref) => !isDisallowedPublicImageRef(ref) && !isExistingAssetRef(ref, rootDir, rootDir)
  );
  if (brokenHomeSectionRefs.length > 0) {
    add(
      'error',
      `ui.homeSections: ${brokenHomeSectionRefs.length} image reference(s) point at files that do not exist (${brokenHomeSectionRefs.slice(0, 3).join(', ')}${brokenHomeSectionRefs.length > 3 ? ', …' : ''}).`,
      'Fix or re-select broken image paths in `ui.homeSections` (`client/config.json`).'
    );
  }

  const starterTopBanner = inspectStarterTopBanner(appConfig);
  if (starterTopBanner.activeStarterBanners.length > 0) {
    add(
      'warn',
      `ui.topBanner is enabled and still uses starter fallback message(s) (${starterTopBanner.activeStarterBanners.join(', ')}).`,
      'Set custom `message` / `messageByLocale` copy or set `ui.topBanner.enabled: false` in `client/config.json` before client handoff.'
    );
  }
}

const rawSiteUrl = (process.env.SITE_URL ?? readDotEnvValue(rootDir, 'SITE_URL') ?? process.env.APP_URL ?? '').trim();
if (!rawSiteUrl) {
  add(
    strictLevel,
    'SITE_URL is not set in the shell or .env.',
    'Set it in .env or CI before a production build so canonical URLs, hreflang, the feed and the sitemap use the real origin.'
  );
} else if (isHandoff && isPlaceholderSiteUrl(rawSiteUrl)) {
  add(
    'error',
    `SITE_URL ("${rawSiteUrl}") points to localhost or a placeholder domain in handoff mode.`,
    'Set SITE_URL to the client production domain (e.g. "https://client-domain.com").'
  );
} else {
  add('ok', `SITE_URL is set (${rawSiteUrl}).`);
}

const envStagingNoindex = isTruthyEnvFlag(process.env.STAGING_NOINDEX ?? readDotEnvValue(rootDir, 'STAGING_NOINDEX'));
const cfgStagingNoindex = appConfig?.site?.robotsPolicy === 'staging-noindex';
if (envStagingNoindex || cfgStagingNoindex) {
  add(
    strictLevel,
    `Staging noindex mode is active (${envStagingNoindex ? 'STAGING_NOINDEX' : 'site.robotsPolicy="staging-noindex"'}) — search engines are blocked across every route.`,
    'Unset STAGING_NOINDEX and set site.robotsPolicy to "index" before production client handoff.'
  );
}

// ------------------------------------------------------------- dictionaries ---
const dictionaries = {};
for (const locale of locales) {
  const hasCore = Object.keys(stripSchema(readCoreMessages(locale, rootDir))).length > 0;
  const clientFile = path.join(rootDir, 'client', 'messages', `${locale}.json`);
  if (!hasCore && !fs.existsSync(clientFile)) {
    add('error', `client/messages/${locale}.json is missing.`, 'Run `npm run messages:compile` or create it.');
    continue;
  }
  try {
    dictionaries[locale] = readMergedMessages(locale, rootDir);
  } catch (error) {
    add('error', `Dictionary for "${locale}" could not be loaded: ${error.message}`, 'Fix the JSON syntax.');
  }
}

const baseDictionary = dictionaries[defaultLocale];
if (baseDictionary) {
  const baseKeys = Object.keys(baseDictionary).filter((key) => !key.startsWith('$'));

  for (const locale of locales) {
    const dictionary = dictionaries[locale];
    if (!dictionary || locale === defaultLocale) continue;
    const missing = baseKeys.filter((key) => !(key in dictionary));
    if (missing.length > 0) {
      add(
        'error',
        `Merged "${locale}" dictionary is missing ${missing.length} key(s), e.g. ${missing.slice(0, 3).join(', ')}.`,
        'Run `npm run audit:i18n` for the full list.'
      );
    }
  }

  const todos = locales
    .filter((locale) => locale !== defaultLocale)
    .map((locale) => {
      const dictionary = dictionaries[locale] ?? {};
      return {
        locale,
        count: Object.values(dictionary).filter(
          (value) => typeof value === 'string' && value.includes('[TODO:')
        ).length,
      };
    })
    .filter((entry) => entry.count > 0);

  if (todos.length > 0) {
    add(
      strictLevel,
      `Untranslated message keys: ${todos.map((entry) => `${entry.locale} ${entry.count}`).join(', ')}.`,
      'Translate them in client/messages/<locale>.json. A [TODO: …] value ships as visible copy.'
    );
  } else {
    add('ok', `No [TODO: …] values in the ${locales.length} active dictionaries.`);
  }
}

// Check compiled Paraglide output freshness via content-hash stamp (with mtime fallback)
const compiledBarrel = path.join(rootDir, 'src', 'paraglide', 'messages', '_index.js');
const compiledMessages = fs.existsSync(compiledBarrel)
  ? compiledBarrel
  : path.join(rootDir, 'src', 'paraglide', 'messages.js');
const stampFile = path.join(rootDir, 'src', 'paraglide', PARAGLIDE_STAMP_FILENAME);

if (!fs.existsSync(compiledMessages)) {
  add(strictLevel, 'src/paraglide/ is not compiled.', 'Run `npm run messages:compile`.');
} else if (fs.existsSync(stampFile)) {
  let stampHash = null;
  try {
    stampHash = JSON.parse(fs.readFileSync(stampFile, 'utf-8'))?.hash ?? null;
  } catch {
    stampHash = null;
  }
  const currentHash = computeMessagesSourceHash(rootDir);
  if (stampHash !== currentHash) {
    add(
      strictLevel,
      'Message dictionaries or client/locales.json changed after src/paraglide/ was compiled.',
      'Run `npm run messages:compile`.'
    );
  } else {
    add('ok', 'Compiled messages are up to date.');
  }
} else {
  const compiledAt = fs.statSync(compiledMessages).mtimeMs;
  const watchFiles = [
    localeConfigPathFor(rootDir),
    ...locales.flatMap((locale) => [
      path.join(rootDir, 'messages', 'core', `${locale}.json`),
      path.join(rootDir, 'client', 'messages', `${locale}.json`),
    ]),
  ];
  const newestSource = Math.max(
    0,
    ...watchFiles.map((file) => (fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0))
  );
  if (newestSource > compiledAt + 1000) {
    add(
      strictLevel,
      'Message dictionaries or client/locales.json changed after src/paraglide/ was compiled.',
      'Run `npm run messages:compile`.'
    );
  } else {
    add('ok', 'Compiled messages are up to date.');
  }
}

// ------------------------------------------------------------------ content ---
const clientBlockRegistrations = inspectClientBlockRegistrations(rootDir);
const HERO_SECTION_SET = new Set([
  ...HERO_SECTION_NAMES,
  ...clientBlockRegistrations.heroKeys,
]);
const heroComponentPattern = [...HERO_SECTION_SET]
  .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');
const BODY_H1_PATTERN = new RegExp(
  `(?:<h1[\\s>]|<(?:PageHeader|HeroCopy|${heroComponentPattern})\\b|^\\s*#\\s+\\S)`,
  'm'
);
const clientTemplateRegistrations = inspectClientTemplateRegistrations(rootDir);
const hasClientDefaultPageTemplate = clientTemplateRegistrations.pageKeys.has('default');
const hasClientHomePageTemplate = clientTemplateRegistrations.pageKeys.has('home');
const hasHomeSectionsHero =
  Array.isArray(appConfig?.ui?.homeSections) &&
  appConfig.ui.homeSections.some((sec) => sec && HERO_SECTION_SET.has(sec.block));

for (const type of types.filter(
  (candidate) =>
    knownTypes.includes(candidate.key) &&
    (candidate.key === 'pages' || candidate.enabled !== false)
)) {
  const groups = groupDirs(type.key);
  if (groups.length === 0) {
    if (type.enabled && type.key !== 'pages') {
      add(
        'ok',
        `Content type "${type.key}" is enabled with 0 entries (clean base).`,
        `Seed starter demo entries with \`npm run starter:seed\` or create an entry with \`npm run content:new -- ${type.key} <slug>\`.`
      );
    }
    continue;
  }

  let missingFiles = 0;
  const brokenImageRefs = [];
  const disallowedContentRefs = [];
  let todoEntries = 0;

  for (const group of groups) {
    const groupDir = path.join(contentDirFor(type.key), group);
    for (const locale of locales) {
      const file = ['mdx', 'md']
        .map((ext) => path.join(groupDir, `${locale}.${ext}`))
        .find((candidate) => fs.existsSync(candidate));
      if (!file) {
        missingFiles += 1;
        continue;
      }
      const source = fs.readFileSync(file, 'utf-8');
      const { data, body } = parseFrontmatter(source);
      if (source.includes('[TODO:')) todoEntries += 1;
      const entryRefs = [
        ...(typeof data.image === 'string' && data.image.trim() ? [data.image.trim()] : []),
        ...(Array.isArray(data.sections) ? collectSectionAssetRefs(data.sections) : []),
        ...collectMdxAssetRefs(body),
      ];
      for (const ref of entryRefs) {
        if (isDisallowedPublicImageRef(ref)) {
          disallowedContentRefs.push({
            ref,
            entry: `${type.key}/${group}/${locale}`,
            suggestion: suggestSrcAssetsPath(ref, { collection: type.key, group }),
          });
        } else if (!isExistingAssetRef(ref, rootDir, groupDir)) {
          brokenImageRefs.push(ref);
        }
      }
      if (
        type.key === 'pages' &&
        data.draft !== true &&
        !data.template &&
        !hasClientDefaultPageTemplate &&
        !(group === 'home' && hasClientHomePageTemplate) &&
        (data.hero === undefined || data.hero === 'none' || data.hero === false)
      ) {
        const parsedMdxBody =
          !Array.isArray(data.sections) || data.sections.length === 0
            ? parseMdxSections(body, clientBlockRegistrations.blockKeys)
            : null;
        const effectiveSections =
          Array.isArray(data.sections) && data.sections.length > 0
            ? data.sections
            : parsedMdxBody?.sections?.length > 0
              ? parsedMdxBody.sections
              : group === 'home' && Array.isArray(appConfig?.ui?.homeSections)
                ? appConfig.ui.homeSections
                : [];
        const hasSectionHero =
          effectiveSections.some((sec) => sec && HERO_SECTION_SET.has(sec.block)) ||
          (group === 'home' && hasHomeSectionsHero);
        const hasBodyHeading = BODY_H1_PATTERN.test(
          body.replace(/^import\s.+$/gm, '').trim()
        );
        if (!hasSectionHero && !hasBodyHeading) {
          const customHeroNames = [
            ...new Set(
              effectiveSections
                .filter(
                  (sec) =>
                    sec &&
                    sec.block &&
                    inspectCustomSectionHero(rootDir, sec.block, clientBlockRegistrations)
                      .isCustomHero
                )
                .map((sec) => sec.block)
            ),
          ];
          if (customHeroNames.length > 0) {
            add(
              'warn',
              `pages/${group}/${locale} uses custom client hero block(s) (${customHeroNames.join(', ')}) not listed in CLIENT_HERO_BLOCKS.`,
              `Add ${customHeroNames.map((n) => `'${n}'`).join(', ')} to CLIENT_HERO_BLOCKS in client/blocks/index.ts so <SectionComposer /> manages single-<h1> headingTag automatically.`
            );
          } else {
            add(
              strictLevel,
              `pages/${group}/${locale} has hero="none" with no hero section or <h1> heading in its body.`,
              'Set hero: "minimal" | "default" | "split", include a Hero block in sections, or add an <h1> / PageHeader so every page emits exactly one <h1>.'
            );
          }
        }
      }
    }
  }

  const brokenImages = brokenImageRefs.length;
  if (missingFiles > 0) {
    add(
      strictLevel,
      `${type.key}: ${missingFiles} group/locale file(s) missing.`,
      'Run `npm run content:status` for the matrix.'
    );
  }
  if (disallowedContentRefs.length > 0) {
    const sample = disallowedContentRefs
      .slice(0, 3)
      .map((item) => `${item.entry}: "${item.ref}" → "${item.suggestion}"`)
      .join('; ');
    add(
      'error',
      `${type.key}: ${disallowedContentRefs.length} image reference(s) use disallowed public/root-relative paths (${sample}${disallowedContentRefs.length > 3 ? '; …' : ''}).`,
      `Move referenced artwork into "${disallowedContentRefs[0].suggestion}" and update frontmatter/MDX to reference src/assets/... instead.`
    );
  }
  if (brokenImages > 0) {
    add(
      'error',
      `${type.key}: ${brokenImages} frontmatter/section image reference(s) point at files that do not exist (${brokenImageRefs.slice(0, 3).join(', ')}${brokenImageRefs.length > 3 ? ', …' : ''}).`,
      'Fix the `image` path (`src/assets/...`) or run `npm run assets:generate`.'
    );
  }
  if (todoEntries > 0) {
    add(
      strictLevel,
      `${type.key}: ${todoEntries} entr(ies) still contain [TODO: …] placeholders.`,
      'Translate all remaining [TODO: …] placeholders before publishing that locale.'
    );
  }

  const placeholderSlugs = groups.flatMap((group) =>
    findPlaceholderSlugs(path.join(contentDirFor(type.key), group), group, locales).map(
      (entry) => `${group}/${entry.locale} → "${entry.slug}"`
    )
  );
  if (placeholderSlugs.length > 0) {
    add(
      strictLevel,
      `${type.key}: ${placeholderSlugs.length} placeholder slug(s): ${placeholderSlugs.slice(0, 3).join(', ')}${placeholderSlugs.length > 3 ? ', …' : ''}.`,
      'Set a native slug per language before publishing.'
    );
  }
  if (
    missingFiles === 0 &&
    brokenImages === 0 &&
    disallowedContentRefs.length === 0 &&
    todoEntries === 0
  ) {
    add('ok', `${type.key}: ${groups.length} group(s) complete across ${locales.length} locale(s).`);
  }
}

const disallowedPublicImages = findDisallowedPublicImages(rootDir);
if (disallowedPublicImages.length > 0) {
  const sample = disallowedPublicImages
    .slice(0, 4)
    .map((item) => `${item.relPath} → ${item.suggestion}`)
    .join(', ');
  const hasPublicUploads = disallowedPublicImages.some((item) =>
    item.relPath.startsWith('public/uploads/')
  );
  add(
    'error',
    `${disallowedPublicImages.length} disallowed image file(s) in public/ outside favicon/PWA whitelist (${sample}${disallowedPublicImages.length > 4 ? ', …' : ''}).`,
    hasPublicUploads
      ? `Move public/ images to src/assets/ (e.g. "${disallowedPublicImages[0].suggestion}") or run \`npm run media:optimize\` for public/uploads/ so Astro optimizes every image to WebP.`
      : `Move these image file(s) into src/assets/ (e.g. "${disallowedPublicImages[0].suggestion}") and update references so Astro optimizes them to WebP.`
  );
} else {
  add('ok', 'All image files under public/ conform to the root favicon/PWA whitelist.');
}

const disallowedClientRefs = findDisallowedClientImageRefs(rootDir);
if (disallowedClientRefs.length > 0) {
  const sample = disallowedClientRefs
    .slice(0, 3)
    .map((item) => `${item.file}: "${item.ref}" → "${item.suggestion}"`)
    .join('; ');
  add(
    'error',
    `${disallowedClientRefs.length} disallowed root-relative/public image reference(s) in client/ (${sample}${disallowedClientRefs.length > 3 ? '; …' : ''}).`,
    `Import or resolve assets from src/assets/ (e.g. "${disallowedClientRefs[0].suggestion}") or use <ResponsiveImage> instead of <img src="/...">. Only root favicons/PWA icons belong in public/.`
  );
}

const imagesInContent = findImagesInContentDir(rootDir);
if (imagesInContent.length > 0) {
  add(
    'error',
    `${imagesInContent.length} image file(s) found inside src/content/ instead of src/assets/ (${imagesInContent.slice(0, 3).join(', ')}${imagesInContent.length > 3 ? ', …' : ''}).`,
    'Move all images under src/assets/ (e.g. src/assets/content/<collection>/<group>/) so Astro optimizes them during build.'
  );
}

const missingPublicDownloads = findMissingPublicDownloads(rootDir, appConfig);
if (missingPublicDownloads.length > 0) {
  const lines = formatGroupedMissingDownloads(missingPublicDownloads, 5);
  const extra =
    missingPublicDownloads.length > 5 ? `; +${missingPublicDownloads.length - 5} more` : '';
  add(
    'error',
    `${missingPublicDownloads.length} missing downloadable file(s) expected in public/: ${lines.join('; ')}${extra}.`,
    `Place the missing document(s) inside public/ (e.g. "${missingPublicDownloads[0].expectedPath}") or fix the reference.`
  );
}

if (fs.existsSync(path.join(rootDir, 'starter-kit'))) {
  const starterImagesInContent = findImagesInStarterContentDir(rootDir);
  if (starterImagesInContent.length > 0) {
    add(
      'warn',
      `${starterImagesInContent.length} image file(s) found inside starter-kit/content/ instead of starter-kit/assets/content/ (${starterImagesInContent.slice(0, 3).join(', ')}${starterImagesInContent.length > 3 ? ', …' : ''}).`,
      'Move starter demo images under starter-kit/assets/content/ so `npm run starter:seed` keeps src/content/ clean.'
    );
  } else {
    add('ok', 'starter-kit/ demo bundle is available (`npm run starter:seed`).');
  }
}

const aistudioDir = path.join(rootDir, 'public', 'assets', 'aistudio');
if (fs.existsSync(aistudioDir) && fs.readdirSync(aistudioDir).length > 0) {
  add(
    'ok',
    'Dev-only scratch folder public/assets/aistudio/ is isolated (omitted from dist/ on build).'
  );
}

if (!fs.existsSync(path.join(rootDir, 'dist'))) {
  add(strictLevel, 'No dist/ build yet.', 'Run `npm run build` before `npm run smoke`.');
}

// ------------------------------------------------------------------- output ---
const errors = findings.filter((finding) => finding.level === 'error');
const warnings = findings.filter((finding) => finding.level === 'warn');

if (wantsJson) {
  console.log(
    JSON.stringify(
      {
        ok: errors.length === 0,
        strict: isHandoff,
        handoff: isHandoff,
        errors: errors.length,
        warnings: warnings.length,
        findings,
      },
      null,
      2
    )
  );
  process.exit(errors.length === 0 ? 0 : 1);
}

if (wantsCi) {
  const escapeAnnotation = (val) =>
    String(val ?? '')
      .replace(/%/g, '%25')
      .replace(/\r/g, '%0D')
      .replace(/\n/g, '%0A');
  for (const finding of findings) {
    if (finding.level !== 'error' && finding.level !== 'warn') continue;
    const type = finding.level === 'error' ? 'error' : 'warning';
    const msg = finding.fix ? `${finding.title} (Fix: ${finding.fix})` : finding.title;
    console.log(`::${type} title=client:doctor::${escapeAnnotation(msg)}`);
  }
  console.log(
    `client:doctor (${isHandoff ? 'strict' : 'standard'}): ${errors.length} error(s), ${warnings.length} warning(s).`
  );
  process.exit(errors.length === 0 ? 0 : 1);
}

const icon = { ok: '✅', warn: '⚠️ ', error: '❌' };
console.log(isHandoff ? '🩺 Project doctor (strict --handoff / client:doctor gate)\n' : '🩺 Project doctor\n');
for (const finding of findings) {
  if (wantsQuiet && finding.level === 'ok') continue;
  console.log(`${icon[finding.level]} ${finding.title}`);
  if (finding.fix && finding.level !== 'ok') console.log(`   → ${finding.fix}`);
}

console.log(
  `\n${errors.length} error(s), ${warnings.length} warning(s).` +
    (errors.length === 0
      ? isHandoff
        ? ' All handoff readiness checks passed.'
        : ' No blocking problems found.'
      : ' Fix the errors above, then re-run.')
);
process.exit(errors.length === 0 ? 0 : 1);
