/**
 * One-shot declarative site provisioner (`npm run site:apply`).
 *
 * Accepts a structured JSON spec and applies:
 *   1. Blueprint & three-tier config (`client/config.json`: site, brand, business,
 *      social, analytics, cookies, api, redirects, ui, content.types, ui.navigation,
 *      ui.homeSections)
 *   2. Collection schema & directory sync (`content:sync`)
 *   3. Client message dictionary overrides (`client/messages/<locale>.json`)
 *   4. Pages (`src/content/pages/<group>/<locale>.mdx`) & `ui.navigation.pages`
 *   5. Collection entries (`src/content/<collection>/<group>/<locale>.mdx`)
 *   6. Locale mode / default-locale switches (`client/locales.json`)
 *   7. Automatic missing-key sync (`i18n:sync-keys`) + Paraglide compile
 *   8. Brand asset refresh (`generate-assets.mjs --brand-only --force`)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { applyBlueprintToConfig, VALID_BLUEPRINTS } from './blueprints.mjs';
import { ALL_SECTION_BLOCK_NAMES } from './blocks-catalog.mjs';
import { inspectClientBlockRegistrations } from './client-templates.mjs';
import { compileMessages } from './compile-messages.mjs';
import {
  cmsConfigPathFor,
  deepMergeConfig,
  listCmsOverridePaths,
  readCmsConfig,
  readCoreAndClientConfig,
  writeClientConfig,
} from './config.mjs';
export { listCmsOverridePaths };
import { contentStub, postStub } from './content-stub.mjs';
import { getKnownTypes } from './content-types.mjs';
import { parseFrontmatter, stringifyFrontmatter } from './frontmatter.mjs';
import { syncDictionaryKeys } from './i18n-sync.mjs';
import { contentAssetDir, contentAssetRef, placeArtworkFor } from './image-reference.mjs';
import { resolveDefaultLocaleTypography } from './brand-fonts.mjs';
import { readLocaleConfig, writeLocaleConfig } from './locales.mjs';
import { switchDefaultLocale, switchToSingleLocale } from './locale-mutations.mjs';
import {
  readClientMessages,
  readCoreMessages,
  stripSchema,
  writeClientMessages,
} from './merge-messages.mjs';
import { syncCollections } from '../content-sync.mjs';
import { validateRedirects } from './redirects.mjs';
import {
  collectHttpUrlError,
  collectNumericBoundError,
  CONFIG_NUMERIC_BOUNDS,
  CSS_TIMING_FN_RE,
  EMAIL_RE,
  HEX_COLOR_RE,
  isPlainObject,
  isUnsafeProtocolHref,
  SAFE_MENU_ID_RE,
  TYPOGRAPHY_LETTER_SPACING_MODES,
  VALID_API_PROVIDERS,
  VALID_BACKDROP_VARIANTS,
  VALID_BANNER_DISMISS_MODES,
  VALID_BANNER_VARIANTS,
  VALID_BRAND_SURFACE_KEYS,
  VALID_BUSINESS_TYPES,
  VALID_COLLECTION_HERO_MODES,
  VALID_CONTAINER_VALUES,
  VALID_HEADER_VARIANTS,
  VALID_HERO_BACKGROUNDS,
  VALID_HERO_OVERLAYS,
  VALID_HERO_SURFACES,
  VALID_HERO_VALUES,
  VALID_ITEM_CHILDREN_DISPLAY,
  VALID_LOGO_EXTS,
  VALID_MENU_DISPLAY_MODES,
  VALID_MOBILE_BEHAVIORS,
  VALID_MOTION_PRESETS,
  VALID_QUICK_CONTACT_CHANNELS,
  VALID_RADIUS_PRESETS,
  VALID_SOCIAL_CARD_MODES,
  VALID_STAGGER_MODES,
  VALID_SURFACE_STYLES,
  VALID_THEME_MODES,
  assertSafeLocale,
  isValidSocialImagePath,
} from './schema-rules.mjs';
import { isValidScheduleString, parseScheduleBound } from './schedule.mjs';
import { entryKeyError, VALID_ROBOTS_POLICIES, validateCustomOgFontPath } from './validate.mjs';

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const VALID_SECTION_BLOCKS = new Set(ALL_SECTION_BLOCK_NAMES);

function loadThemePresets(rootDir) {
  const presetsPath = path.join(rootDir, 'src', 'libs', 'config', 'theme-presets.json');
  const fallbackPath = path.join(defaultRootDir, 'src', 'libs', 'config', 'theme-presets.json');
  const target = fs.existsSync(presetsPath) ? presetsPath : fallbackPath;
  return JSON.parse(fs.readFileSync(target, 'utf-8'));
}

function validateSectionArray(sections, location, errors, clientBlockKeys = new Set()) {
  if (!Array.isArray(sections)) {
    errors.push(`${location} must be an array of { block, props }.`);
    return;
  }
  sections.forEach((item, idx) => {
    if (!isPlainObject(item) || typeof item.block !== 'string') {
      errors.push(`${location}[${idx}] must be an object with a string "block".`);
      return;
    }
    if (!VALID_SECTION_BLOCKS.has(item.block) && !clientBlockKeys.has(item.block)) {
      errors.push(
        `${location}[${idx}].block "${item.block}" is not a valid section block.`
      );
    }
    if (item.props !== undefined && !isPlainObject(item.props)) {
      errors.push(`${location}[${idx}].props must be a plain object when provided.`);
    }
  });
}

function resolveLocalLogoSource(rawPath, rootDir) {
  if (typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.startsWith('/')) return null;
  const resolved = path.resolve(rootDir, trimmed);
  return { trimmed, resolved, ext: path.extname(resolved).toLowerCase() };
}

function validateHeroFrontmatterFields(node, prefix, errors) {
  if (node.heroBackground !== undefined && !VALID_HERO_BACKGROUNDS.has(node.heroBackground)) {
    errors.push(`Invalid ${prefix}.heroBackground "${node.heroBackground}".`);
  }
  if (node.heroBackdrop !== undefined && !VALID_BACKDROP_VARIANTS.has(node.heroBackdrop)) {
    errors.push(`Invalid ${prefix}.heroBackdrop "${node.heroBackdrop}".`);
  }
  if (node.heroSurface !== undefined && !VALID_HERO_SURFACES.has(node.heroSurface)) {
    errors.push(`Invalid ${prefix}.heroSurface "${node.heroSurface}".`);
  }
  if (node.heroOverlay !== undefined && !VALID_HERO_OVERLAYS.has(node.heroOverlay)) {
    errors.push(`Invalid ${prefix}.heroOverlay "${node.heroOverlay}".`);
  }
}

function validateCollectionHeroNode(heroCfg, prefix, errors) {
  if (!isPlainObject(heroCfg)) {
    errors.push(`${prefix} must be an object with "index" and/or "entry" hero settings.`);
    return;
  }
  for (const viewKey of ['index', 'entry']) {
    const view = heroCfg[viewKey];
    if (view === undefined) continue;
    if (!isPlainObject(view)) {
      errors.push(`${prefix}.${viewKey} must be an object.`);
      continue;
    }
    if (view.mode !== undefined && !VALID_COLLECTION_HERO_MODES.has(view.mode)) {
      errors.push(`Invalid ${prefix}.${viewKey}.mode "${view.mode}".`);
    }
    if (view.background !== undefined && !VALID_HERO_BACKGROUNDS.has(view.background)) {
      errors.push(`Invalid ${prefix}.${viewKey}.background "${view.background}".`);
    }
    if (view.backdrop !== undefined && !VALID_BACKDROP_VARIANTS.has(view.backdrop)) {
      errors.push(`Invalid ${prefix}.${viewKey}.backdrop "${view.backdrop}".`);
    }
    if (view.surface !== undefined && !VALID_HERO_SURFACES.has(view.surface)) {
      errors.push(`Invalid ${prefix}.${viewKey}.surface "${view.surface}".`);
    }
    if (view.overlay !== undefined && !VALID_HERO_OVERLAYS.has(view.overlay)) {
      errors.push(`Invalid ${prefix}.${viewKey}.overlay "${view.overlay}".`);
    }
    if (view.image !== undefined) {
      const img = String(view.image).trim();
      if (!img || (!isValidSocialImagePath(img) && !/^https?:\/\//i.test(img))) {
        errors.push(`${prefix}.${viewKey}.image "${img}" must start with "src/assets/", "/", or "http(s)://".`);
      }
    }
  }
}

export function validateSiteSpec(spec, { rootDir = defaultRootDir } = {}) {
  const errors = [];
  if (!isPlainObject(spec)) {
    return ['Site spec root must be a JSON object.'];
  }

  const localeConfig = readLocaleConfig(rootDir);
  const { blockKeys: clientBlockKeys } = inspectClientBlockRegistrations(rootDir);
  const themePresets = loadThemePresets(rootDir);
  const validPresets = new Set(Object.keys(themePresets.palettes ?? {}));
  const validTypographyPresets = new Set(Object.keys(themePresets.typographyPresets ?? {}));

  if (spec.blueprint !== undefined && !VALID_BLUEPRINTS.includes(spec.blueprint)) {
    errors.push(
      `Invalid blueprint "${spec.blueprint}". Valid: ${VALID_BLUEPRINTS.join(', ')}.`
    );
  }

  if (spec.site !== undefined) {
    if (!isPlainObject(spec.site)) {
      errors.push('spec.site must be an object.');
    } else {
      for (const field of ['name', 'shortName', 'description']) {
        if (spec.site[field] !== undefined && !String(spec.site[field]).trim()) {
          errors.push(`spec.site.${field} cannot be empty.`);
        }
      }
      if (
        spec.site.contactEmail !== undefined &&
        String(spec.site.contactEmail).trim() !== '' &&
        !EMAIL_RE.test(String(spec.site.contactEmail).trim())
      ) {
        errors.push(`Invalid spec.site.contactEmail "${spec.site.contactEmail}".`);
      }
      if (
        spec.site.robotsPolicy !== undefined &&
        !VALID_ROBOTS_POLICIES.includes(String(spec.site.robotsPolicy))
      ) {
        errors.push(
          `Invalid spec.site.robotsPolicy "${spec.site.robotsPolicy}". Valid: index, staging-noindex.`
        );
      }
      if (spec.site.url !== undefined && String(spec.site.url).trim() !== '') {
        try {
          const parsedUrl = new URL(String(spec.site.url).trim());
          if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
            errors.push(`Invalid spec.site.url "${spec.site.url}". Expected http:// or https:// URL.`);
          }
        } catch {
          errors.push(`Invalid spec.site.url "${spec.site.url}". Expected valid URL.`);
        }
      }
    }
  }

  if (spec.brand !== undefined) {
    if (!isPlainObject(spec.brand)) {
      errors.push('spec.brand must be an object.');
    } else {
      const b = spec.brand;
      if (b.preset !== undefined && !validPresets.has(b.preset)) {
        errors.push(`Invalid spec.brand.preset "${b.preset}". Valid: ${[...validPresets].join(', ')}.`);
      }
      for (const hexKey of ['primaryColor', 'accentColor', 'themeColor', 'darkThemeColor', 'backgroundColor']) {
        if (b[hexKey] !== undefined && String(b[hexKey]).trim() !== '' && !HEX_COLOR_RE.test(String(b[hexKey]).trim())) {
          errors.push(`Invalid spec.brand.${hexKey} "${b[hexKey]}". Expected 6-digit hex like #1e40af.`);
        }
      }
      if (b.socialCardMode !== undefined && !VALID_SOCIAL_CARD_MODES.has(b.socialCardMode)) {
        errors.push(`Invalid spec.brand.socialCardMode "${b.socialCardMode}". Valid: branded, artwork, default.`);
      }
      if (b.defaultTheme !== undefined && !VALID_THEME_MODES.has(b.defaultTheme)) {
        errors.push(`Invalid spec.brand.defaultTheme "${b.defaultTheme}". Valid: system, light, dark.`);
      }
      if (b.radiusPreset !== undefined && !VALID_RADIUS_PRESETS.has(b.radiusPreset)) {
        errors.push(`Invalid spec.brand.radiusPreset "${b.radiusPreset}". Valid: pill, soft, sharp.`);
      }
      if (b.strictBrandColor !== undefined && typeof b.strictBrandColor !== 'boolean') {
        errors.push('spec.brand.strictBrandColor must be a boolean.');
      }
      if (b.surfaces !== undefined) {
        if (!isPlainObject(b.surfaces)) {
          errors.push('spec.brand.surfaces must be an object with "light" and/or "dark" maps.');
        } else {
          for (const mode of ['light', 'dark']) {
            if (b.surfaces[mode] === undefined) continue;
            if (!isPlainObject(b.surfaces[mode])) {
              errors.push(`spec.brand.surfaces.${mode} must be an object.`);
              continue;
            }
            for (const [sKey, sVal] of Object.entries(b.surfaces[mode])) {
              if (!VALID_BRAND_SURFACE_KEYS.has(sKey)) {
                errors.push(`Unknown spec.brand.surfaces.${mode} token "${sKey}".`);
              } else if (sVal !== undefined && String(sVal).trim() !== '' && !HEX_COLOR_RE.test(String(sVal).trim())) {
                errors.push(`Invalid spec.brand.surfaces.${mode}.${sKey} "${sVal}". Expected 6-digit hex color.`);
              }
            }
          }
        }
      }
      if (b.ogFontPath !== undefined) {
        const check = validateCustomOgFontPath(b.ogFontPath, rootDir);
        if (!check.empty) {
          if (!check.ok && check.reason === 'missing') {
            errors.push(`Font file not found for spec.brand.ogFontPath: "${check.cleanFont}".`);
          } else if (!check.ok && check.reason === 'format') {
            errors.push(
              `Unsupported font format for spec.brand.ogFontPath: "${check.ext || 'none'}". Use .ttf, .otf, or .woff2.`
            );
          }
        }
      }
      if (b.logo !== undefined) {
        if (!isPlainObject(b.logo)) {
          errors.push('spec.brand.logo must be an object.');
        } else {
          for (const variant of ['light', 'dark']) {
            const val = b.logo[variant];
            if (val === undefined || val === '') continue;
            const local = resolveLocalLogoSource(val, rootDir);
            if (local) {
              if (!fs.existsSync(local.resolved) || !fs.statSync(local.resolved).isFile()) {
                errors.push(`Logo file not found for spec.brand.logo.${variant}: "${local.trimmed}".`);
              } else if (!VALID_LOGO_EXTS.has(local.ext)) {
                errors.push(
                  `Unsupported logo format for spec.brand.logo.${variant}: "${local.ext || 'none'}".`
                );
              }
            }
          }
          if (b.logo.byLocale !== undefined) {
            if (!isPlainObject(b.logo.byLocale)) {
              errors.push('spec.brand.logo.byLocale must be an object.');
            } else {
              for (const [loc, locLogo] of Object.entries(b.logo.byLocale)) {
                if (!localeConfig.locales.includes(loc)) {
                  errors.push(
                    `spec.brand.logo.byLocale.${loc} refers to an unregistered locale.`
                  );
                  continue;
                }
                if (!isPlainObject(locLogo)) {
                  errors.push(`spec.brand.logo.byLocale.${loc} must be an object.`);
                  continue;
                }
                for (const variant of ['light', 'dark']) {
                  const val = locLogo[variant];
                  if (val === undefined || val === '') continue;
                  const local = resolveLocalLogoSource(val, rootDir);
                  if (local) {
                    if (!fs.existsSync(local.resolved) || !fs.statSync(local.resolved).isFile()) {
                      errors.push(
                        `Logo file not found for spec.brand.logo.byLocale.${loc}.${variant}: "${local.trimmed}".`
                      );
                    } else if (!VALID_LOGO_EXTS.has(local.ext)) {
                      errors.push(
                        `Unsupported logo format for spec.brand.logo.byLocale.${loc}.${variant}: "${local.ext || 'none'}".`
                      );
                    }
                  }
                }
                for (const dimKey of ['width', 'height']) {
                  if (locLogo[dimKey] !== undefined) {
                    collectNumericBoundError(
                      locLogo[dimKey],
                      `spec.brand.logo.byLocale.${loc}.${dimKey}`,
                      { min: 1, int: true },
                      errors
                    );
                  }
                }
              }
            }
          }
        }
      }
      if (b.appleTouchIcon !== undefined) {
        if (typeof b.appleTouchIcon === 'string') {
          if (!b.appleTouchIcon.trim()) {
            errors.push('spec.brand.appleTouchIcon cannot be empty.');
          }
        } else if (isPlainObject(b.appleTouchIcon)) {
          if (!String(b.appleTouchIcon.file ?? '').trim()) {
            errors.push('spec.brand.appleTouchIcon.file cannot be empty.');
          }
          if (
            b.appleTouchIcon.size !== undefined &&
            (!Number.isInteger(b.appleTouchIcon.size) || b.appleTouchIcon.size <= 0)
          ) {
            errors.push('spec.brand.appleTouchIcon.size must be a positive integer.');
          }
        } else {
          errors.push('spec.brand.appleTouchIcon must be a string path or an object { file, size }.');
        }
      }
      if (b.icons !== undefined) {
        if (!Array.isArray(b.icons) || b.icons.length === 0) {
          errors.push('spec.brand.icons must be a non-empty array.');
        } else {
          b.icons.forEach((icon, idx) => {
            if (!isPlainObject(icon)) {
              errors.push(`spec.brand.icons[${idx}] must be an object.`);
              return;
            }
            if (!String(icon.file ?? '').trim()) {
              errors.push(`spec.brand.icons[${idx}].file cannot be empty.`);
            }
            if (!Number.isInteger(icon.size) || icon.size <= 0) {
              errors.push(`spec.brand.icons[${idx}].size must be a positive integer.`);
            }
            if (icon.purpose !== undefined && (typeof icon.purpose !== 'string' || !icon.purpose.trim())) {
              errors.push(`spec.brand.icons[${idx}].purpose must be a non-empty string when specified.`);
            }
          });
        }
      }
    }
  }

  if (spec.business !== undefined) {
    if (!isPlainObject(spec.business)) {
      errors.push('spec.business must be an object.');
    } else {
      const biz = spec.business;
      if (biz.type !== undefined && !VALID_BUSINESS_TYPES.has(biz.type)) {
        errors.push(
          `Invalid spec.business.type "${biz.type}". Valid: ${[...VALID_BUSINESS_TYPES].join(', ')}.`
        );
      }
      if (biz.mapEmbedUrl !== undefined && String(biz.mapEmbedUrl).trim() !== '') {
        try {
          const parsedMapUrl = new URL(String(biz.mapEmbedUrl).trim());
          if (!['http:', 'https:'].includes(parsedMapUrl.protocol)) {
            errors.push(`Invalid spec.business.mapEmbedUrl "${biz.mapEmbedUrl}". Expected http:// or https:// URL.`);
          }
        } catch {
          errors.push(`Invalid spec.business.mapEmbedUrl "${biz.mapEmbedUrl}". Expected valid URL.`);
        }
      }
      if (biz.geo !== undefined && biz.geo !== null) {
        if (!isPlainObject(biz.geo)) {
          errors.push('spec.business.geo must be an object with numeric "lat" and "lng".');
        } else {
          const { lat: latBound, lng: lngBound } = CONFIG_NUMERIC_BOUNDS.businessGeo;
          const lat = typeof biz.geo.lat === 'boolean' || biz.geo.lat === '' ? NaN : Number(biz.geo.lat);
          const lng = typeof biz.geo.lng === 'boolean' || biz.geo.lng === '' ? NaN : Number(biz.geo.lng);
          if (
            !Number.isFinite(lat) ||
            !Number.isFinite(lng) ||
            lat < latBound.min ||
            lat > latBound.max ||
            lng < lngBound.min ||
            lng > lngBound.max
          ) {
            errors.push(
              `spec.business.geo must have finite lat in [${latBound.min}, ${latBound.max}] and lng in [${lngBound.min}, ${lngBound.max}].`
            );
          }
        }
      }
    }
  }

  if (spec.cookies !== undefined) {
    if (!isPlainObject(spec.cookies)) {
      errors.push('spec.cookies must be an object.');
    } else {
      if (spec.cookies.expirationDays !== undefined) {
        collectNumericBoundError(
          spec.cookies.expirationDays,
          'spec.cookies.expirationDays',
          CONFIG_NUMERIC_BOUNDS.cookies.expirationDays,
          errors
        );
      }
      if (spec.cookies.consentVersion !== undefined) {
        collectNumericBoundError(
          spec.cookies.consentVersion,
          'spec.cookies.consentVersion',
          CONFIG_NUMERIC_BOUNDS.cookies.consentVersion,
          errors
        );
      }
    }
  }

  if (spec.api !== undefined) {
    if (!isPlainObject(spec.api)) {
      errors.push('spec.api must be an object.');
    } else {
      if (spec.api.provider !== undefined && !VALID_API_PROVIDERS.has(spec.api.provider)) {
        errors.push(`Invalid spec.api.provider "${spec.api.provider}".`);
      }
      if (spec.api.baseUrl !== undefined && String(spec.api.baseUrl).trim() !== '') {
        collectHttpUrlError(spec.api.baseUrl, 'spec.api.baseUrl', errors, { allowRelative: true });
      }
      if (spec.api.timeoutMs !== undefined) {
        collectNumericBoundError(
          spec.api.timeoutMs,
          'spec.api.timeoutMs',
          CONFIG_NUMERIC_BOUNDS.api.timeoutMs,
          errors
        );
      }
      if (
        spec.api.requirePrivacyConsent !== undefined &&
        typeof spec.api.requirePrivacyConsent !== 'boolean'
      ) {
        errors.push('spec.api.requirePrivacyConsent must be a boolean.');
      }
      if (spec.api.endpoints !== undefined) {
        if (!isPlainObject(spec.api.endpoints)) {
          errors.push('spec.api.endpoints must be an object.');
        } else {
          for (const [ek, ev] of Object.entries(spec.api.endpoints)) {
            if (!SAFE_MENU_ID_RE.test(ek)) {
              errors.push(`Invalid spec.api.endpoints key "${ek}".`);
            }
            if (ev !== undefined && String(ev).trim() !== '') {
              collectHttpUrlError(ev, `spec.api.endpoints.${ek}`, errors, { allowRelative: true });
            }
          }
        }
      }
      if (spec.api.redirects !== undefined) {
        if (!isPlainObject(spec.api.redirects)) {
          errors.push('spec.api.redirects must be an object.');
        } else {
          for (const [rk, rv] of Object.entries(spec.api.redirects)) {
            if (!SAFE_MENU_ID_RE.test(rk)) {
              errors.push(`Invalid spec.api.redirects key "${rk}".`);
            }
            if (rv !== undefined && String(rv).trim() !== '') {
              collectHttpUrlError(rv, `spec.api.redirects.${rk}`, errors, { allowRelative: true });
            }
          }
        }
      }
    }
  }

  if (spec.redirects !== undefined) {
    for (const msg of validateRedirects(spec.redirects)) {
      errors.push(msg.startsWith('redirects') ? `spec.${msg}` : msg);
    }
  }

  if (spec.ui !== undefined) {
    if (!isPlainObject(spec.ui)) {
      errors.push('spec.ui must be an object.');
    } else {
      if (spec.ui.ctaPage !== undefined && spec.ui.ctaPage !== '' && entryKeyError(String(spec.ui.ctaPage), 'spec.ui.ctaPage')) {
        errors.push(`Invalid spec.ui.ctaPage "${spec.ui.ctaPage}". Expected safe group key.`);
      }
      if (spec.ui.headerVariant !== undefined && !VALID_HEADER_VARIANTS.has(spec.ui.headerVariant)) {
        errors.push(`Invalid spec.ui.headerVariant "${spec.ui.headerVariant}". Valid: floating, bar, minimal.`);
      }
      if (spec.ui.surfaceStyle !== undefined && !VALID_SURFACE_STYLES.has(spec.ui.surfaceStyle)) {
        errors.push(`Invalid spec.ui.surfaceStyle "${spec.ui.surfaceStyle}". Valid: glow, editorial-flat.`);
      }
      if (spec.ui.motionPreset !== undefined && !VALID_MOTION_PRESETS.has(spec.ui.motionPreset)) {
        errors.push(`Invalid spec.ui.motionPreset "${spec.ui.motionPreset}". Valid: editorial, snappy, calm, none.`);
      }
      if (spec.ui.languageSwitcherOrder !== undefined) {
        if (!Array.isArray(spec.ui.languageSwitcherOrder)) {
          errors.push('spec.ui.languageSwitcherOrder must be an array.');
        } else {
          spec.ui.languageSwitcherOrder.forEach((loc, idx) => {
            if (typeof loc !== 'string' || !loc.trim()) {
              errors.push(`spec.ui.languageSwitcherOrder[${idx}] must be a non-empty locale code.`);
            } else {
              try {
                assertSafeLocale(loc.trim());
              } catch (err) {
                errors.push(`spec.ui.languageSwitcherOrder[${idx}]: ${err.message}`);
              }
            }
          });
        }
      }
      if (spec.ui.navbar !== undefined) {
        if (!isPlainObject(spec.ui.navbar)) {
          errors.push('spec.ui.navbar must be an object.');
        } else {
          for (const [k, bound] of Object.entries(CONFIG_NUMERIC_BOUNDS.navbar)) {
            if (spec.ui.navbar[k] !== undefined) {
              collectNumericBoundError(spec.ui.navbar[k], `spec.ui.navbar.${k}`, bound, errors);
            }
          }
        }
      }
      if (spec.ui.motion !== undefined) {
        if (!isPlainObject(spec.ui.motion)) {
          errors.push('spec.ui.motion must be an object.');
        } else {
          const mt = spec.ui.motion;
          for (const [k, bound] of Object.entries(CONFIG_NUMERIC_BOUNDS.motion)) {
            if (mt[k] !== undefined) {
              collectNumericBoundError(mt[k], `spec.ui.motion.${k}`, bound, errors);
            }
          }
          if (mt.staggerMode !== undefined && !VALID_STAGGER_MODES.has(mt.staggerMode)) {
            errors.push(`Invalid spec.ui.motion.staggerMode "${mt.staggerMode}".`);
          }
          if (mt.revealEasing !== undefined && (!String(mt.revealEasing).trim() || !CSS_TIMING_FN_RE.test(String(mt.revealEasing)))) {
            errors.push('spec.ui.motion.revealEasing must be a valid CSS timing function without semicolons or braces.');
          }
          if (mt.mobileBehavior !== undefined && !VALID_MOBILE_BEHAVIORS.has(mt.mobileBehavior)) {
            errors.push(`Invalid spec.ui.motion.mobileBehavior "${mt.mobileBehavior}".`);
          }
          for (const boolKey of [
            'animationsDesktop',
            'animationsTablet',
            'animationsMobile',
            'smoothScroll',
            'smoothScrollDesktop',
            'smoothScrollTablet',
            'smoothScrollMobile',
          ]) {
            if (mt[boolKey] !== undefined && typeof mt[boolKey] !== 'boolean') {
              errors.push(`spec.ui.motion.${boolKey} must be a boolean.`);
            }
          }
        }
      }
      if (spec.ui.quickContact !== undefined) {
        if (!isPlainObject(spec.ui.quickContact)) {
          errors.push('spec.ui.quickContact must be an object.');
        } else if (spec.ui.quickContact.channels !== undefined) {
          if (!Array.isArray(spec.ui.quickContact.channels)) {
            errors.push('spec.ui.quickContact.channels must be an array.');
          } else {
            for (const ch of spec.ui.quickContact.channels) {
              if (!VALID_QUICK_CONTACT_CHANNELS.has(ch)) {
                errors.push(`Invalid spec.ui.quickContact.channels entry "${ch}".`);
              }
            }
          }
        }
      }
      if (spec.ui.topBanner !== undefined) {
        const validateBannerNode = (tb, prefix) => {
          if (!isPlainObject(tb)) {
            errors.push(`${prefix} must be an object.`);
            return;
          }
          for (const bk of ['enabled', 'external', 'dismissible', 'showDesktop', 'showTablet', 'showMobile']) {
            if (tb[bk] !== undefined && typeof tb[bk] !== 'boolean') {
              errors.push(`${prefix}.${bk} must be a boolean.`);
            }
          }
          if (tb.variant !== undefined && !VALID_BANNER_VARIANTS.has(tb.variant)) {
            errors.push(`Invalid ${prefix}.variant "${tb.variant}".`);
          }
          if (tb.dismissMode !== undefined && !VALID_BANNER_DISMISS_MODES.has(tb.dismissMode)) {
            errors.push(`Invalid ${prefix}.dismissMode "${tb.dismissMode}".`);
          }
          if (tb.heightPx !== undefined) {
            collectNumericBoundError(tb.heightPx, `${prefix}.heightPx`, CONFIG_NUMERIC_BOUNDS.topBanner.heightPx, errors);
          }
          if (tb.dismissTtlDays !== undefined) {
            collectNumericBoundError(
              tb.dismissTtlDays,
              `${prefix}.dismissTtlDays`,
              CONFIG_NUMERIC_BOUNDS.topBanner.dismissTtlDays,
              errors
            );
          }
          if (tb.dismissVersion !== undefined) {
            collectNumericBoundError(
              tb.dismissVersion,
              `${prefix}.dismissVersion`,
              CONFIG_NUMERIC_BOUNDS.topBanner.dismissVersion,
              errors
            );
          }
          if (tb.ctaHref !== undefined && isUnsafeProtocolHref(tb.ctaHref)) {
            errors.push(`${prefix}.ctaHref uses a disallowed URL scheme.`);
          }
          if (tb.startsAt !== undefined && tb.startsAt !== '' && !isValidScheduleString(tb.startsAt)) {
            errors.push(`Invalid ${prefix}.startsAt "${tb.startsAt}".`);
          }
          if (tb.endsAt !== undefined && tb.endsAt !== '' && !isValidScheduleString(tb.endsAt)) {
            errors.push(`Invalid ${prefix}.endsAt "${tb.endsAt}".`);
          }
          if (tb.startsAt && tb.endsAt) {
            const sMs = parseScheduleBound(tb.startsAt, 'start');
            const eMs = parseScheduleBound(tb.endsAt, 'end');
            if (sMs !== null && eMs !== null && eMs < sMs) {
              errors.push(`${prefix}.endsAt must not be earlier than startsAt.`);
            }
          }
        };
        validateBannerNode(spec.ui.topBanner, 'spec.ui.topBanner');
        if (isPlainObject(spec.ui.topBanner) && spec.ui.topBanner.items !== undefined) {
          if (!Array.isArray(spec.ui.topBanner.items)) {
            errors.push('spec.ui.topBanner.items must be an array.');
          } else {
            spec.ui.topBanner.items.forEach((item, idx) =>
              validateBannerNode(item, `spec.ui.topBanner.items[${idx}]`)
            );
          }
        }
      }
      if (spec.ui.homeSections !== undefined) {
        validateSectionArray(spec.ui.homeSections, 'spec.ui.homeSections', errors, clientBlockKeys);
      }
      if (spec.ui.navigation !== undefined) {
        if (!isPlainObject(spec.ui.navigation)) {
          errors.push('spec.ui.navigation must be an object.');
        } else {
          const nav = spec.ui.navigation;
          if (nav.pages !== undefined) {
            if (!Array.isArray(nav.pages)) {
              errors.push('spec.ui.navigation.pages must be an array.');
            } else {
              nav.pages.forEach((p, idx) => {
                if (!isPlainObject(p) || !String(p.group ?? '').trim()) {
                  errors.push(`spec.ui.navigation.pages[${idx}] must define a non-empty "group".`);
                }
              });
            }
          }
          if (nav.footerColumns !== undefined) {
            if (!Array.isArray(nav.footerColumns)) {
              errors.push('spec.ui.navigation.footerColumns must be an array.');
            } else {
              nav.footerColumns.forEach((col, idx) => {
                if (!isPlainObject(col) || !String(col.key ?? '').trim()) {
                  errors.push(`spec.ui.navigation.footerColumns[${idx}] must define a non-empty "key".`);
                  return;
                }
                if (col.items !== undefined) {
                  if (!Array.isArray(col.items)) {
                    errors.push(`spec.ui.navigation.footerColumns[${idx}].items must be an array.`);
                  } else {
                    col.items.forEach((item, itemIdx) => {
                      if (
                        !isPlainObject(item) ||
                        (!String(item.group ?? '').trim() &&
                          !String(item.contentType ?? '').trim() &&
                          !String(item.href ?? '').trim())
                      ) {
                        errors.push(
                          `spec.ui.navigation.footerColumns[${idx}].items[${itemIdx}] must define "group", "contentType", or "href".`
                        );
                      }
                    });
                  }
                }
              });
            }
          }
          if (nav.menus !== undefined) {
            if (!Array.isArray(nav.menus)) {
              errors.push('spec.ui.navigation.menus must be an array.');
            } else {
              const seenIds = new Set();
              const validateTree = (items, prefix) => {
                if (!Array.isArray(items)) {
                  errors.push(`${prefix} must be an array.`);
                  return;
                }
                items.forEach((it, ii) => {
                  const p = `${prefix}[${ii}]`;
                  if (!isPlainObject(it)) {
                    errors.push(`${p} must be an object.`);
                    return;
                  }
                  const hasTarget = Boolean(
                    String(it.group ?? '').trim() ||
                      String(it.contentType ?? '').trim() ||
                      String(it.href ?? '').trim()
                  );
                  const hasChildren = Array.isArray(it.children) && it.children.length > 0;
                  if (!hasTarget && !hasChildren) {
                    errors.push(`${p} must define "group", "contentType", "href", or "children".`);
                  }
                  if (it.children !== undefined) {
                    validateTree(it.children, `${p}.children`);
                  }
                });
              };
              nav.menus.forEach((menu, mi) => {
                if (!isPlainObject(menu) || !String(menu.id ?? '').trim()) {
                  errors.push(`spec.ui.navigation.menus[${mi}] must define a non-empty "id".`);
                  return;
                }
                const id = String(menu.id).trim();
                if (seenIds.has(id)) {
                  errors.push(`Duplicate spec.ui.navigation.menus id "${id}".`);
                }
                seenIds.add(id);
                if (
                  menu.displayMode !== undefined &&
                  !VALID_MENU_DISPLAY_MODES.has(menu.displayMode)
                ) {
                  errors.push(`spec.ui.navigation.menus[${mi}].displayMode must be "dropdown" or "list".`);
                }
                if (menu.items !== undefined) {
                  validateTree(menu.items, `spec.ui.navigation.menus[${mi}].items`);
                }
              });
            }
          }
          if (nav.slots !== undefined) {
            if (!isPlainObject(nav.slots)) {
              errors.push('spec.ui.navigation.slots must be an object.');
            } else {
              for (const dmKey of ['headerDisplayMode', 'drawerDisplayMode', 'footerDisplayMode']) {
                if (
                  nav.slots[dmKey] !== undefined &&
                  !VALID_ITEM_CHILDREN_DISPLAY.has(nav.slots[dmKey])
                ) {
                  errors.push(
                    `spec.ui.navigation.slots.${dmKey} must be "inherit", "dropdown", or "list".`
                  );
                }
              }
              if (nav.slots.footer !== undefined) {
                if (!Array.isArray(nav.slots.footer)) {
                  errors.push('spec.ui.navigation.slots.footer must be an array.');
                } else {
                  nav.slots.footer.forEach((entry, fi) => {
                    if (typeof entry === 'string') return;
                    if (!isPlainObject(entry) || !String(entry.id ?? '').trim()) {
                      errors.push(`spec.ui.navigation.slots.footer[${fi}] must be a string ID or { id, displayMode } object.`);
                      return;
                    }
                    if (
                      entry.displayMode !== undefined &&
                      !VALID_ITEM_CHILDREN_DISPLAY.has(entry.displayMode)
                    ) {
                      errors.push(
                        `spec.ui.navigation.slots.footer[${fi}].displayMode must be "inherit", "dropdown", or "list".`
                      );
                    }
                  });
                }
              }
            }
          }
        }
      }
    }
  }

  if (spec.blog !== undefined) {
    if (!isPlainObject(spec.blog)) {
      errors.push('spec.blog must be an object.');
    } else {
      if (spec.blog.postsPerPage !== undefined) {
        collectNumericBoundError(
          spec.blog.postsPerPage,
          'spec.blog.postsPerPage',
          { min: 1, int: true },
          errors
        );
      }
      for (const boolKey of ['showReadingTime', 'showTableOfContents', 'showRelatedPosts']) {
        if (spec.blog[boolKey] !== undefined && typeof spec.blog[boolKey] !== 'boolean') {
          errors.push(`spec.blog.${boolKey} must be a boolean.`);
        }
      }
    }
  }

  if (spec.locale !== undefined) {
    if (!isPlainObject(spec.locale)) {
      errors.push('spec.locale must be an object.');
    } else {
      if (
        spec.locale.defaultLocale !== undefined &&
        !localeConfig.locales.includes(spec.locale.defaultLocale)
      ) {
        errors.push(
          `spec.locale.defaultLocale "${spec.locale.defaultLocale}" is not registered (${localeConfig.locales.join(', ')}).`
        );
      }
      if (spec.locale.typography !== undefined) {
        if (!isPlainObject(spec.locale.typography)) {
          errors.push('spec.locale.typography must be an object keyed by locale.');
        } else {
          for (const [loc, typo] of Object.entries(spec.locale.typography)) {
            if (!localeConfig.locales.includes(loc)) {
              errors.push(`spec.locale.typography.${loc} refers to an unregistered locale.`);
              continue;
            }
            if (!isPlainObject(typo)) {
              errors.push(`spec.locale.typography.${loc} must be an object.`);
              continue;
            }
            if (!typo.bodyPreset || !validTypographyPresets.has(typo.bodyPreset)) {
              errors.push(
                `Invalid spec.locale.typography.${loc}.bodyPreset "${typo.bodyPreset ?? ''}". Valid: ${[...validTypographyPresets].join(', ')}.`
              );
            }
            if (typo.displayPreset !== undefined && !validTypographyPresets.has(typo.displayPreset)) {
              errors.push(
                `Invalid spec.locale.typography.${loc}.displayPreset "${typo.displayPreset}". Valid: ${[...validTypographyPresets].join(', ')}.`
              );
            }
            if (
              typo.letterSpacing !== undefined &&
              !TYPOGRAPHY_LETTER_SPACING_MODES.includes(typo.letterSpacing)
            ) {
              errors.push(
                `Invalid spec.locale.typography.${loc}.letterSpacing "${typo.letterSpacing}". Valid: zero, natural.`
              );
            }
            if (
              typo.lineHeight !== undefined &&
              (typeof typo.lineHeight !== 'number' || !Number.isFinite(typo.lineHeight) || typo.lineHeight <= 0.8)
            ) {
              errors.push(
                `Invalid spec.locale.typography.${loc}.lineHeight "${typo.lineHeight}". Expected a number > 0.8.`
              );
            }
            if (typo.ogFontPath !== undefined) {
              const check = validateCustomOgFontPath(typo.ogFontPath, rootDir);
              if (!check.empty) {
                if (!check.ok && check.reason === 'missing') {
                  errors.push(
                    `Font file not found for spec.locale.typography.${loc}.ogFontPath: "${check.cleanFont}".`
                  );
                } else if (!check.ok && check.reason === 'format') {
                  errors.push(
                    `Unsupported font format for spec.locale.typography.${loc}.ogFontPath: "${check.ext || 'none'}". Use .ttf, .otf, or .woff2.`
                  );
                }
              }
            }
          }
        }
      }
    }
  }

  if (spec.messages !== undefined) {
    if (!isPlainObject(spec.messages)) {
      errors.push('spec.messages must be an object keyed by locale.');
    } else {
      for (const [loc, entries] of Object.entries(spec.messages)) {
        if (!localeConfig.locales.includes(loc)) {
          errors.push(`spec.messages.${loc} refers to an unregistered locale.`);
        } else if (!isPlainObject(entries)) {
          errors.push(`spec.messages.${loc} must be a key-value dictionary object.`);
        }
      }
    }
  }

  if (spec.pages !== undefined) {
    if (!isPlainObject(spec.pages)) {
      errors.push('spec.pages must be an object keyed by page group.');
    } else {
      for (const [group, pageSpec] of Object.entries(spec.pages)) {
        if (entryKeyError(group, 'page group')) {
          errors.push(`Invalid page group key "${group}" in spec.pages.`);
          continue;
        }
        if (!isPlainObject(pageSpec)) {
          errors.push(`spec.pages.${group} must be an object.`);
          continue;
        }
        if (pageSpec.hero !== undefined && !VALID_HERO_VALUES.has(pageSpec.hero)) {
          errors.push(`Invalid spec.pages.${group}.hero "${pageSpec.hero}".`);
        }
        validateHeroFrontmatterFields(pageSpec, `spec.pages.${group}`, errors);
        if (pageSpec.container !== undefined && !VALID_CONTAINER_VALUES.has(pageSpec.container)) {
          errors.push(`Invalid spec.pages.${group}.container "${pageSpec.container}".`);
        }
        if (pageSpec.sections !== undefined) {
          validateSectionArray(pageSpec.sections, `spec.pages.${group}.sections`, errors, clientBlockKeys);
        }
        if (typeof pageSpec.slug === 'string' && pageSpec.slug !== '' && (/^\/|\/$/.test(pageSpec.slug) || pageSpec.slug.includes('//'))) {
          errors.push(`Invalid spec.pages.${group}.slug "${pageSpec.slug}". Omit leading/trailing "/" (use "" for home).`);
        }
        if (isPlainObject(pageSpec.locales)) {
          for (const [loc, locData] of Object.entries(pageSpec.locales)) {
            if (!localeConfig.locales.includes(loc)) {
              errors.push(`spec.pages.${group}.locales.${loc} refers to an unregistered locale.`);
            } else if (!isPlainObject(locData)) {
              errors.push(`spec.pages.${group}.locales.${loc} must be an object.`);
            } else {
              if (locData.hero !== undefined && !VALID_HERO_VALUES.has(locData.hero)) {
                errors.push(`Invalid spec.pages.${group}.locales.${loc}.hero "${locData.hero}".`);
              }
              validateHeroFrontmatterFields(locData, `spec.pages.${group}.locales.${loc}`, errors);
              if (locData.container !== undefined && !VALID_CONTAINER_VALUES.has(locData.container)) {
                errors.push(`Invalid spec.pages.${group}.locales.${loc}.container "${locData.container}".`);
              }
              if (typeof locData.slug === 'string' && locData.slug !== '' && (/^\/|\/$/.test(locData.slug) || locData.slug.includes('//'))) {
                errors.push(`Invalid spec.pages.${group}.locales.${loc}.slug "${locData.slug}". Omit leading/trailing "/".`);
              }
              if (locData.sections !== undefined) {
                validateSectionArray(
                  locData.sections,
                  `spec.pages.${group}.locales.${loc}.sections`,
                  errors,
                  clientBlockKeys
                );
              }
            }
          }
        }
      }
    }
  }

  if (isPlainObject(spec.content?.types)) {
    for (const [typeKey, typeCfg] of Object.entries(spec.content.types)) {
      if (isPlainObject(typeCfg) && typeCfg.hero !== undefined) {
        validateCollectionHeroNode(typeCfg.hero, `spec.content.types.${typeKey}.hero`, errors);
      }
    }
  }

  // Project config to know which collections will exist after blueprint + spec.content.types
  const projectedConfig = readCoreAndClientConfig(rootDir);
  if (spec.blueprint && VALID_BLUEPRINTS.includes(spec.blueprint)) {
    applyBlueprintToConfig(projectedConfig, spec.blueprint, { rootPresets: themePresets });
  }
  if (isPlainObject(spec.content?.types)) {
    projectedConfig.content = projectedConfig.content ?? {};
    projectedConfig.content.types = deepMergeConfig(
      projectedConfig.content.types ?? {},
      spec.content.types
    );
  }
  const projectedKnownTypes = new Set(getKnownTypes(rootDir, projectedConfig));

  if (spec.entries !== undefined) {
    if (!isPlainObject(spec.entries)) {
      errors.push('spec.entries must be an object keyed by collection name.');
    } else {
      for (const [collection, groups] of Object.entries(spec.entries)) {
        if (collection === 'pages') {
          errors.push('spec.entries cannot target "pages"; use spec.pages instead.');
          continue;
        }
        if (!projectedKnownTypes.has(collection)) {
          errors.push(
            `Unknown collection "${collection}" in spec.entries (not declared in blueprint, content.types, or client/content.ts).`
          );
          continue;
        }
        if (!isPlainObject(groups)) {
          errors.push(`spec.entries.${collection} must be an object keyed by entry group.`);
          continue;
        }
        for (const [group, entrySpec] of Object.entries(groups)) {
          if (entryKeyError(group, 'entry group')) {
            errors.push(`Invalid entry group key "${group}" in spec.entries.${collection}.`);
          } else if (!isPlainObject(entrySpec)) {
            errors.push(`spec.entries.${collection}.${group} must be an object.`);
          } else {
            if (entrySpec.hero !== undefined && !VALID_HERO_VALUES.has(entrySpec.hero)) {
              errors.push(`Invalid spec.entries.${collection}.${group}.hero "${entrySpec.hero}".`);
            }
            validateHeroFrontmatterFields(entrySpec, `spec.entries.${collection}.${group}`, errors);
            if (isPlainObject(entrySpec.locales)) {
              for (const [loc, locData] of Object.entries(entrySpec.locales)) {
                if (!localeConfig.locales.includes(loc)) {
                  errors.push(
                    `spec.entries.${collection}.${group}.locales.${loc} refers to an unregistered locale.`
                  );
                } else if (!isPlainObject(locData)) {
                  errors.push(
                    `spec.entries.${collection}.${group}.locales.${loc} must be an object.`
                  );
                } else {
                  if (locData.hero !== undefined && !VALID_HERO_VALUES.has(locData.hero)) {
                    errors.push(
                      `Invalid spec.entries.${collection}.${group}.locales.${loc}.hero "${locData.hero}".`
                    );
                  }
                  validateHeroFrontmatterFields(
                    locData,
                    `spec.entries.${collection}.${group}.locales.${loc}`,
                    errors
                  );
                }
              }
            }
          }
        }
      }
    }
  }

  return errors;
}

function mergeNavPageEntry(existingPages, nextEntry) {
  const list = Array.isArray(existingPages) ? existingPages.map((item) => ({ ...item })) : [];
  const idx = list.findIndex((item) => item.group === nextEntry.group);
  if (idx >= 0) {
    list[idx] = deepMergeConfig(list[idx], nextEntry);
  } else {
    list.push(nextEntry);
  }
  return list;
}

function removeBrandPrefix(brandDir, prefix) {
  if (!fs.existsSync(brandDir)) return;
  for (const file of fs.readdirSync(brandDir)) {
    if (file.startsWith(`${prefix}.`)) {
      fs.rmSync(path.join(brandDir, file), { force: true });
    }
  }
}

function findExistingEntryFile(groupDir, locale) {
  for (const ext of ['mdx', 'md']) {
    const candidate = path.join(groupDir, `${locale}.${ext}`);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function buildConfigFromSpec(spec, rootDir, { dryRun = false } = {}) {
  const config = readCoreAndClientConfig(rootDir);
  const themePresets = loadThemePresets(rootDir);
  const copiedBrandFiles = [];

  const initialPreset = config.brand?.preset;
  if (spec.blueprint) {
    applyBlueprintToConfig(config, spec.blueprint, {
      rootPresets: themePresets,
      rootDir,
      dryRun,
    });
    if (config.brand?.preset !== initialPreset) {
      delete config.brand.primaryColor;
      delete config.brand.accentColor;
    }
  }

  if (spec.site) {
    const {
      url: _ignoredSiteUrl,
      socialImage,
      socialImageWidth,
      socialImageHeight,
      ...siteRest
    } = spec.site;
    if (typeof socialImage === 'string' && socialImage.trim()) {
      siteRest.socialImage = {
        ...(config.site?.socialImage ?? {}),
        path: socialImage.trim(),
        ...(Number.isInteger(socialImageWidth) && socialImageWidth > 0 ? { width: socialImageWidth } : {}),
        ...(Number.isInteger(socialImageHeight) && socialImageHeight > 0 ? { height: socialImageHeight } : {}),
      };
    } else if (isPlainObject(socialImage)) {
      siteRest.socialImage = socialImage;
    }
    config.site = deepMergeConfig(config.site ?? {}, siteRest);
  }

  if (spec.brand) {
    const { logo, appleTouchIcon, icons, icon192: _ignored192, icon512: _ignored512, ...brandRest } = spec.brand;
    if (typeof appleTouchIcon === 'string' && appleTouchIcon.trim()) {
      brandRest.appleTouchIcon = {
        size: config.brand?.appleTouchIcon?.size ?? 180,
        file: appleTouchIcon.trim(),
      };
    } else if (isPlainObject(appleTouchIcon)) {
      brandRest.appleTouchIcon = {
        size: appleTouchIcon.size ?? config.brand?.appleTouchIcon?.size ?? 180,
        file: String(appleTouchIcon.file).trim(),
      };
    }
    if (Array.isArray(icons)) {
      brandRest.icons = icons.map((ic) => ({
        file: String(ic.file).trim(),
        size: ic.size,
        purpose: typeof ic.purpose === 'string' && ic.purpose.trim() ? ic.purpose.trim() : 'any',
      }));
    }
    const presetChanged = brandRest.preset !== undefined && brandRest.preset !== config.brand?.preset;
    config.brand = deepMergeConfig(config.brand ?? {}, brandRest);

    if (presetChanged) {
      if (brandRest.primaryColor === undefined) delete config.brand.primaryColor;
      if (brandRest.accentColor === undefined) delete config.brand.accentColor;
    }
    const effectivePreset = config.brand.preset;
    const presetPalette = effectivePreset ? themePresets.palettes?.[effectivePreset] : null;
    if (brandRest.themeColor === undefined) {
      const nextTheme = config.brand.primaryColor || presetPalette?.primary || config.brand.themeColor;
      if (nextTheme) config.brand.themeColor = String(nextTheme).toLowerCase();
    }

    if (logo) {
      const brandDir = path.join(rootDir, 'src', 'assets', 'brand');
      const legacyBrandDir = path.join(rootDir, 'public', 'brand');
      const nextLogo = {
        ...(config.brand.logo ?? {}),
        ...logo,
        alt: logo.alt || config.site?.name || config.brand.logo?.alt || 'Logo',
        showText: logo.showText ?? config.brand.logo?.showText ?? true,
      };
      for (const variant of ['light', 'dark']) {
        const prefix = variant === 'light' ? 'logo' : 'logo-dark';
        if (logo[variant] === '') {
          delete nextLogo[variant];
          if (!dryRun) {
            removeBrandPrefix(brandDir, prefix);
            removeBrandPrefix(legacyBrandDir, prefix);
          }
          continue;
        }
        const local = resolveLocalLogoSource(logo[variant], rootDir);
        if (local) {
          const destName = `${prefix}${local.ext}`;
          const destPath = path.join(brandDir, destName);
          if (!dryRun) {
            fs.mkdirSync(brandDir, { recursive: true });
            if (path.resolve(local.resolved) !== path.resolve(destPath)) {
              removeBrandPrefix(brandDir, prefix);
              fs.copyFileSync(local.resolved, destPath);
            }
            removeBrandPrefix(legacyBrandDir, prefix);
            if (fs.existsSync(legacyBrandDir) && fs.readdirSync(legacyBrandDir).length === 0) {
              fs.rmSync(legacyBrandDir, { recursive: true, force: true });
            }
          }
          copiedBrandFiles.push(path.relative(rootDir, destPath).replace(/\\/g, '/'));
          nextLogo[variant] = `src/assets/brand/${destName}`;
        }
      }
      if (isPlainObject(logo.byLocale)) {
        const prevByLocale = isPlainObject(config.brand.logo?.byLocale)
          ? config.brand.logo.byLocale
          : {};
        const nextByLocale = {};
        for (const [k, v] of Object.entries(prevByLocale)) {
          if (isPlainObject(v)) nextByLocale[k] = { ...v };
        }
        for (const [loc, locLogo] of Object.entries(logo.byLocale)) {
          if (!isPlainObject(locLogo)) continue;
          const nextLoc = { ...(nextByLocale[loc] ?? {}), ...locLogo };
          for (const variant of ['light', 'dark']) {
            const prefix = variant === 'light' ? `logo-${loc}` : `logo-${loc}-dark`;
            if (locLogo[variant] === '') {
              delete nextLoc[variant];
              if (!dryRun) {
                removeBrandPrefix(brandDir, prefix);
                removeBrandPrefix(legacyBrandDir, prefix);
              }
              continue;
            }
            const local = resolveLocalLogoSource(locLogo[variant], rootDir);
            if (local) {
              const destName = `${prefix}${local.ext}`;
              const destPath = path.join(brandDir, destName);
              if (!dryRun) {
                fs.mkdirSync(brandDir, { recursive: true });
                if (path.resolve(local.resolved) !== path.resolve(destPath)) {
                  removeBrandPrefix(brandDir, prefix);
                  fs.copyFileSync(local.resolved, destPath);
                }
                removeBrandPrefix(legacyBrandDir, prefix);
                if (fs.existsSync(legacyBrandDir) && fs.readdirSync(legacyBrandDir).length === 0) {
                  fs.rmSync(legacyBrandDir, { recursive: true, force: true });
                }
              }
              copiedBrandFiles.push(path.relative(rootDir, destPath).replace(/\\/g, '/'));
              nextLoc[variant] = `src/assets/brand/${destName}`;
            }
          }
          nextByLocale[loc] = nextLoc;
        }
        nextLogo.byLocale = nextByLocale;
      }
      config.brand.logo = nextLogo;
    }
  }

  for (const key of ['blog', 'business', 'social', 'analytics', 'cookies', 'api']) {
    if (spec[key] !== undefined) {
      config[key] = deepMergeConfig(config[key] ?? {}, spec[key]);
    }
  }

  if (spec.redirects !== undefined) {
    config.redirects = spec.redirects;
  }

  if (spec.ui !== undefined) {
    config.ui = deepMergeConfig(config.ui ?? {}, spec.ui);
  }

  if (spec.content?.types !== undefined) {
    config.content = config.content ?? {};
    config.content.types = deepMergeConfig(config.content.types ?? {}, spec.content.types);
  }

  // Merge pages[*].nav into config.ui.navigation.pages
  if (isPlainObject(spec.pages)) {
    let navPages = config.ui?.navigation?.pages ? [...config.ui.navigation.pages] : [];
    let touchedNav = false;

    for (const [group, pageSpec] of Object.entries(spec.pages)) {
      if (!pageSpec.nav) continue;
      touchedNav = true;
      const navObj = isPlainObject(pageSpec.nav) ? pageSpec.nav : {};
      const inferredLabels = {};
      if (isPlainObject(pageSpec.locales)) {
        for (const [loc, locData] of Object.entries(pageSpec.locales)) {
          if (typeof locData?.title === 'string' && locData.title.trim()) {
            inferredLabels[loc] = locData.title.trim();
          }
        }
      }
      if (isPlainObject(pageSpec.titles)) {
        for (const [loc, t] of Object.entries(pageSpec.titles)) {
          if (typeof t === 'string' && t.trim()) inferredLabels[loc] = t.trim();
        }
      }
      const nextNavEntry = {
        group,
        ...navObj,
        ...(navObj.labels || Object.keys(inferredLabels).length > 0
          ? { labels: { ...inferredLabels, ...(navObj.labels ?? {}) } }
          : {}),
      };
      navPages = mergeNavPageEntry(navPages, nextNavEntry);
    }

    if (touchedNav) {
      config.ui = config.ui ?? {};
      config.ui.navigation = {
        ...(config.ui.navigation ?? {}),
        pages: navPages,
      };
    }
  }

  return { config, copiedBrandFiles };
}

function resolvePageLocalePayload(pageSpec, locale, defaultLocale) {
  const locOverride = isPlainObject(pageSpec.locales?.[locale]) ? pageSpec.locales[locale] : {};
  const hasExplicitLocale = isPlainObject(pageSpec.locales?.[locale]) || Boolean(pageSpec.titles?.[locale]);

  const title =
    locOverride.title ??
    pageSpec.titles?.[locale] ??
    (locale === defaultLocale ? pageSpec.title : undefined);

  const slug =
    locOverride.slug ??
    pageSpec.slugs?.[locale] ??
    (locale === defaultLocale ? pageSpec.slug : undefined);

  const description =
    locOverride.description ??
    pageSpec.descriptions?.[locale] ??
    (locale === defaultLocale ? pageSpec.description : undefined);

  const body =
    locOverride.body ??
    pageSpec.bodies?.[locale] ??
    (locale === defaultLocale ? pageSpec.body : undefined);

  const draft =
    locOverride.draft ??
    (pageSpec.publish === true ? false : pageSpec.publish === false ? true : pageSpec.draft);

  const noindex = locOverride.noindex ?? pageSpec.noindex;

  return {
    hasExplicitLocale,
    title,
    slug,
    description,
    body,
    draft,
    noindex,
    hero: locOverride.hero ?? pageSpec.hero,
    heroBackground: locOverride.heroBackground ?? pageSpec.heroBackground,
    heroBackdrop: locOverride.heroBackdrop ?? pageSpec.heroBackdrop,
    heroSurface: locOverride.heroSurface ?? pageSpec.heroSurface,
    heroOverlay: locOverride.heroOverlay ?? pageSpec.heroOverlay,
    container: locOverride.container ?? pageSpec.container,
    flushTop: locOverride.flushTop ?? pageSpec.flushTop,
    template: locOverride.template ?? pageSpec.template,
    image: locOverride.image ?? pageSpec.image,
    sections: locOverride.sections ?? pageSpec.sections,
  };
}

function resolveImageForGroup(rawImage, rootDir, groupDir, collection, group, dryRun) {
  if (rawImage === undefined || rawImage === '') return undefined;
  const trimmed = String(rawImage).trim();
  if (trimmed === 'none') return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^\/?src\/assets\//i.test(trimmed)) {
    const clean = trimmed.replace(/^\/+/, '');
    if (!dryRun) {
      const placed = placeArtworkFor({
        value: clean,
        rootDir,
        groupDir,
        targetDir: contentAssetDir(rootDir, collection, group),
        collection,
        group,
      });
      if (placed) return placed;
    }
    return clean;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  const targetDir = contentAssetDir(rootDir, collection, group);
  if (!dryRun) {
    const placed = placeArtworkFor({
      value: trimmed,
      rootDir,
      groupDir,
      targetDir,
      collection,
      group,
    });
    if (placed) return placed;
  }
  const baseName = path.basename(trimmed);
  return contentAssetRef(collection, group, baseName || `${group}.png`);
}

export function applySiteSpec(
  spec,
  { rootDir = defaultRootDir, dryRun = false, skipAssets = false, clearCms = false } = {}
) {
  const validationErrors = validateSiteSpec(spec, { rootDir });
  if (validationErrors.length > 0) {
    throw new Error(`Invalid site spec:\n- ${validationErrors.join('\n- ')}`);
  }

  const localeConfig = readLocaleConfig(rootDir);
  const currentDefaultLocale = localeConfig.defaultLocale || localeConfig.locales[0] || 'en';
  const targetDefaultLocale = spec.locale?.defaultLocale || currentDefaultLocale;
  const targetSolo = spec.locale?.solo === true;
  const activeLocalesAfterSwitch = targetSolo ? [targetDefaultLocale] : localeConfig.locales;

  const { config, copiedBrandFiles } = buildConfigFromSpec(spec, rootDir, { dryRun });

  const existingCms = readCmsConfig(rootDir);
  const activeCmsPaths = listCmsOverridePaths(existingCms);
  let cmsCleared = false;
  let cmsShadowingPaths = activeCmsPaths;

  if (clearCms) {
    if (activeCmsPaths.length > 0) {
      cmsCleared = !dryRun;
      cmsShadowingPaths = [];
    }
    if (!dryRun) {
      const cmsPath = cmsConfigPathFor(rootDir);
      fs.mkdirSync(path.dirname(cmsPath), { recursive: true });
      fs.writeFileSync(cmsPath, '{}\n', 'utf-8');
    }
  }

  const plannedPages = [];
  const plannedEntries = [];
  const plannedMessages = [];
  const generatedArtTargets = [];

  // Plan / write config
  let configChanges = {};
  if (!dryRun) {
    configChanges = writeClientConfig(config, { rootDir, sparse: true });
  } else {
    configChanges = config;
  }

  // Sync collection directories and .pages.yml when blueprint or content types were provided
  let collectionSync = { ymlChanged: false, missingDirs: [] };
  if (!dryRun && (spec.blueprint !== undefined || spec.content?.types !== undefined)) {
    collectionSync = syncCollections(rootDir, { check: false });
  }

  // Write spec.messages overrides
  if (isPlainObject(spec.messages)) {
    for (const [locale, overrides] of Object.entries(spec.messages)) {
      const keys = Object.keys(overrides);
      plannedMessages.push({ locale, keys });
      if (!dryRun && keys.length > 0) {
        const currentClient = stripSchema(readClientMessages(locale, rootDir));
        const nextClient = { ...currentClient, ...overrides };
        writeClientMessages(locale, nextClient, rootDir);
      }
    }
  }

  // Sync site_description in target default locale dictionary when spec.site.description changed
  if (spec.site?.description && !(spec.messages?.[targetDefaultLocale]?.site_description)) {
    const coreDict = stripSchema(readCoreMessages(targetDefaultLocale, rootDir));
    const clientDict = stripSchema(readClientMessages(targetDefaultLocale, rootDir));
    const currentDesc = clientDict.site_description ?? coreDict.site_description;
    if (currentDesc !== spec.site.description) {
      plannedMessages.push({ locale: targetDefaultLocale, keys: ['site_description'] });
      if (!dryRun) {
        writeClientMessages(
          targetDefaultLocale,
          { ...clientDict, site_description: spec.site.description },
          rootDir
        );
      }
    }
  }

  // Pages
  if (isPlainObject(spec.pages)) {
    for (const [group, pageSpec] of Object.entries(spec.pages)) {
      const groupDir = path.join(rootDir, 'src', 'content', 'pages', group);
      const imageRef = resolveImageForGroup(pageSpec.image, rootDir, groupDir, 'pages', group, dryRun);

      for (const locale of activeLocalesAfterSwitch) {
        const existingFile = findExistingEntryFile(groupDir, locale);
        const payload = resolvePageLocalePayload(pageSpec, locale, targetDefaultLocale);

        // Skip touching locales that were not mentioned when the file already exists and no shared structural keys exist
        const hasSharedUpdate =
          payload.hero !== undefined ||
          payload.heroBackground !== undefined ||
          payload.heroBackdrop !== undefined ||
          payload.heroSurface !== undefined ||
          payload.heroOverlay !== undefined ||
          payload.container !== undefined ||
          payload.flushTop !== undefined ||
          payload.template !== undefined ||
          imageRef !== undefined ||
          payload.sections !== undefined ||
          payload.draft !== undefined ||
          payload.noindex !== undefined;

        if (!payload.hasExplicitLocale && existingFile && !hasSharedUpdate) {
          continue;
        }
        if (!payload.hasExplicitLocale && !existingFile && locale !== targetDefaultLocale && targetSolo) {
          continue;
        }

        const parsedExisting = existingFile
          ? parseFrontmatter(fs.readFileSync(existingFile, 'utf-8'))
          : { data: {}, body: '' };

        const data = { ...parsedExisting.data };
        const fallbackTitle =
          locale === targetDefaultLocale
            ? group.charAt(0).toUpperCase() + group.slice(1)
            : `[TODO: ${locale}] ${pageSpec.locales?.[targetDefaultLocale]?.title || pageSpec.title || group}`;

        if (payload.title !== undefined) data.title = payload.title;
        else if (!data.title) data.title = fallbackTitle;

        if (payload.slug !== undefined) {
          data.slug = payload.slug;
        } else if (data.slug === undefined) {
          data.slug = group === 'home' ? '' : group;
        }

        if (payload.description !== undefined) data.description = payload.description;
        if (payload.template !== undefined) data.template = payload.template;
        if (payload.hero !== undefined) data.hero = payload.hero;
        else if (data.hero === undefined) data.hero = payload.sections ? 'none' : 'default';
        if (payload.heroBackground !== undefined) data.heroBackground = payload.heroBackground;
        if (payload.heroBackdrop !== undefined) data.heroBackdrop = payload.heroBackdrop;
        if (payload.heroSurface !== undefined) data.heroSurface = payload.heroSurface;
        if (payload.heroOverlay !== undefined) data.heroOverlay = payload.heroOverlay;

        if (payload.container !== undefined) data.container = payload.container;
        else if (data.container === undefined) data.container = payload.sections ? 'canvas' : 'contained';

        if (payload.flushTop !== undefined) data.flushTop = payload.flushTop;

        const locImageRef =
          payload.image !== pageSpec.image
            ? resolveImageForGroup(payload.image, rootDir, groupDir, 'pages', group, dryRun)
            : imageRef;
        if (locImageRef === null) delete data.image;
        else if (locImageRef !== undefined) data.image = locImageRef;

        if (payload.sections !== undefined) data.sections = payload.sections;

        if (payload.draft !== undefined) {
          data.draft = payload.draft;
        } else if (data.draft === undefined) {
          data.draft = typeof data.title === 'string' && data.title.includes('[TODO');
        }

        if (payload.noindex === true) {
          data.noindex = true;
        } else if (payload.noindex === false) {
          delete data.noindex;
        }

        let body = parsedExisting.body;
        if (payload.body !== undefined) {
          body = payload.body.startsWith('\n') ? payload.body : `\n${payload.body}`;
        } else if (!existingFile) {
          if (Array.isArray(data.sections) && data.sections.length > 0) {
            body = '\n';
          } else if (data.draft === false) {
            body = `\n## ${data.title}\n\n${data.description || ''}\n`;
          } else {
            body = `\n${contentStub(locale)}\n`;
          }
        }

        const outPath = existingFile || path.join(groupDir, `${locale}.mdx`);
        plannedPages.push({
          group,
          locale,
          file: path.relative(rootDir, outPath),
          action: existingFile ? 'update' : 'create',
        });

        if (!dryRun) {
          fs.mkdirSync(groupDir, { recursive: true });
          fs.writeFileSync(outPath, stringifyFrontmatter(data, body), 'utf-8');
          if (typeof data.image === 'string' && /^\/?src\/assets\//i.test(data.image)) {
            const targetAsset = path.resolve(rootDir, data.image.replace(/^\/+/, ''));
            if (!fs.existsSync(targetAsset)) generatedArtTargets.push(targetAsset);
          } else if (typeof data.image === 'string' && data.image.startsWith('./')) {
            const targetAsset = path.resolve(groupDir, data.image);
            if (!fs.existsSync(targetAsset)) generatedArtTargets.push(targetAsset);
          }
        }
      }
    }
  }

  // Collection entries (blog, projects, services, products, etc.)
  if (isPlainObject(spec.entries)) {
    const today = new Date().toISOString().split('T')[0];

    for (const [collection, groups] of Object.entries(spec.entries)) {
      for (const [group, entrySpec] of Object.entries(groups)) {
        const groupDir = path.join(rootDir, 'src', 'content', collection, group);
        const imageRef = resolveImageForGroup(entrySpec.image, rootDir, groupDir, collection, group, dryRun);

        const sharedExtra = {};
        for (const [k, v] of Object.entries(entrySpec)) {
          if (
            [
              'locales',
              'titles',
              'slugs',
              'descriptions',
              'bodies',
              'title',
              'slug',
              'description',
              'body',
              'image',
              'draft',
              'publish',
            ].includes(k)
          ) {
            continue;
          }
          sharedExtra[k] = v;
        }

        for (const locale of activeLocalesAfterSwitch) {
          const existingFile = findExistingEntryFile(groupDir, locale);
          const locOverride = isPlainObject(entrySpec.locales?.[locale])
            ? entrySpec.locales[locale]
            : {};
          const hasExplicitLocale =
            isPlainObject(entrySpec.locales?.[locale]) || Boolean(entrySpec.titles?.[locale]);

          if (!hasExplicitLocale && existingFile && Object.keys(sharedExtra).length === 0 && imageRef === undefined) {
            continue;
          }
          if (!hasExplicitLocale && !existingFile && locale !== targetDefaultLocale && targetSolo) {
            continue;
          }

          const parsedExisting = existingFile
            ? parseFrontmatter(fs.readFileSync(existingFile, 'utf-8'))
            : { data: {}, body: '' };

          const data = { ...parsedExisting.data, ...sharedExtra };
          const locExtra = {};
          for (const [k, v] of Object.entries(locOverride)) {
            if (!['title', 'slug', 'description', 'body', 'draft', 'image'].includes(k)) {
              locExtra[k] = v;
            }
          }
          Object.assign(data, locExtra);
          if (data.noindex === false) delete data.noindex;

          const title =
            locOverride.title ??
            entrySpec.titles?.[locale] ??
            (locale === targetDefaultLocale ? entrySpec.title : undefined);
          const slug =
            locOverride.slug ??
            entrySpec.slugs?.[locale] ??
            (locale === targetDefaultLocale ? entrySpec.slug : undefined);
          const description =
            locOverride.description ??
            entrySpec.descriptions?.[locale] ??
            (locale === targetDefaultLocale ? entrySpec.description : undefined);

          if (title !== undefined) data.title = title;
          else if (!data.title) {
            data.title =
              locale === targetDefaultLocale
                ? group
                : `[TODO: ${locale}] ${entrySpec.locales?.[targetDefaultLocale]?.title || entrySpec.title || group}`;
          }

          if (slug !== undefined) data.slug = slug;
          else if (!data.slug) data.slug = group;

          if (description !== undefined) data.description = description;
          else if (!data.description) {
            data.description = `${data.title} overview.`;
          }

          if (collection === 'blog' && !data.publishedAt) {
            data.publishedAt = entrySpec.publishedAt ?? today;
          }

          const locImageRef =
            locOverride.image !== undefined
              ? resolveImageForGroup(locOverride.image, rootDir, groupDir, collection, group, dryRun)
              : imageRef;
          if (locImageRef === null) delete data.image;
          else if (locImageRef !== undefined) data.image = locImageRef;
          else if (!data.image) data.image = contentAssetRef(collection, group);

          const draft =
            locOverride.draft ??
            (entrySpec.publish === true ? false : entrySpec.publish === false ? true : entrySpec.draft);
          if (draft !== undefined) data.draft = draft;
          else if (data.draft === undefined) {
            data.draft = typeof data.title === 'string' && data.title.includes('[TODO');
          }

          const explicitBody =
            locOverride.body ??
            entrySpec.bodies?.[locale] ??
            (locale === targetDefaultLocale ? entrySpec.body : undefined);
          let body = parsedExisting.body;
          if (explicitBody !== undefined) {
            body = explicitBody.startsWith('\n') ? explicitBody : `\n${explicitBody}`;
          } else if (!existingFile) {
            if (data.draft === false) {
              body = `\n## ${data.title}\n\n${data.description || ''}\n`;
            } else {
              body = `\n${collection === 'blog' ? postStub(locale) : contentStub(locale)}\n`;
            }
          }

          const outPath = existingFile || path.join(groupDir, `${locale}.mdx`);
          plannedEntries.push({
            collection,
            group,
            locale,
            file: path.relative(rootDir, outPath),
            action: existingFile ? 'update' : 'create',
          });

          if (!dryRun) {
            fs.mkdirSync(groupDir, { recursive: true });
            fs.writeFileSync(outPath, stringifyFrontmatter(data, body), 'utf-8');
            if (typeof data.image === 'string' && /^\/?src\/assets\//i.test(data.image)) {
              const targetAsset = path.resolve(rootDir, data.image.replace(/^\/+/, ''));
              if (!fs.existsSync(targetAsset)) generatedArtTargets.push(targetAsset);
            } else if (typeof data.image === 'string' && data.image.startsWith('./')) {
              const targetAsset = path.resolve(groupDir, data.image);
              if (!fs.existsSync(targetAsset)) generatedArtTargets.push(targetAsset);
            }
          }
        }
      }
    }
  }

  if (!dryRun && spec.locale?.typography && isPlainObject(spec.locale.typography)) {
    const nextLocaleCfg = readLocaleConfig(rootDir);
    const presetsMap = loadThemePresets(rootDir).typographyPresets ?? {};
    let typoChanged = false;
    for (const [loc, typoPatch] of Object.entries(spec.locale.typography)) {
      const meta = nextLocaleCfg.metadata?.[loc];
      if (!meta || !isPlainObject(typoPatch)) continue;
      const baseTypo = resolveDefaultLocaleTypography(loc, meta.dir);
      const bodySpec = presetsMap[typoPatch.bodyPreset] ?? {};
      const nextTypo = {
        ...baseTypo,
        ...(meta.typography ?? {}),
        ...typoPatch,
        ...(typoPatch.lineHeight === undefined && typeof bodySpec.recommendedLineHeight === 'number'
          ? { lineHeight: bodySpec.recommendedLineHeight }
          : {}),
        ...(typoPatch.letterSpacing === undefined && bodySpec.defaultLetterSpacing
          ? { letterSpacing: bodySpec.defaultLetterSpacing }
          : {}),
      };
      if (typoPatch.italic === undefined && typeof bodySpec.supportsItalic === 'boolean') {
        nextTypo.italic = bodySpec.supportsItalic;
      }
      if (typoPatch.opsz === undefined && typeof bodySpec.supportsOpsz === 'boolean') {
        nextTypo.opsz = bodySpec.supportsOpsz;
      }
      if (nextTypo.displayPreset === nextTypo.bodyPreset) {
        delete nextTypo.displayPreset;
      }
      if (nextTypo.ogFontPath === '') {
        delete nextTypo.ogFontPath;
      }
      meta.typography = nextTypo;
      typoChanged = true;
    }
    if (typoChanged) {
      writeLocaleConfig(nextLocaleCfg, rootDir);
    }
  }

  // Apply locale mode switches (after pages are written so home/<locale>.mdx is ready)
  let localeResult = {
    changed: false,
    defaultLocale: currentDefaultLocale,
    locales: localeConfig.locales,
  };
  if (!dryRun && spec.locale) {
    if (targetSolo) {
      const soloRes = switchToSingleLocale(targetDefaultLocale, {
        rootDir,
        keepContent: !spec.locale.deleteContent,
        allowDraftHome: Boolean(spec.locale.allowDraft),
        compile: false,
      });
      localeResult = {
        changed: soloRes.changed,
        defaultLocale: targetDefaultLocale,
        locales: [targetDefaultLocale],
        removedLocales: soloRes.removedLocales,
      };
    } else if (spec.locale.defaultLocale && spec.locale.defaultLocale !== currentDefaultLocale) {
      const defRes = switchDefaultLocale(targetDefaultLocale, {
        rootDir,
        allowDraftHome: Boolean(spec.locale.allowDraft),
        compile: false,
      });
      localeResult = {
        changed: defRes.changed,
        defaultLocale: targetDefaultLocale,
        locales: readLocaleConfig(rootDir).locales,
      };
    }
  } else if (dryRun && spec.locale) {
    localeResult = {
      changed:
        targetSolo ||
        (Boolean(spec.locale.defaultLocale) && spec.locale.defaultLocale !== currentDefaultLocale),
      defaultLocale: targetDefaultLocale,
      locales: activeLocalesAfterSwitch,
    };
  }

  // Sync missing dictionary keys and compile Paraglide messages
  const i18nSync = syncDictionaryKeys(rootDir, { dryRun, compile: true });
  if (!dryRun && !i18nSync.compiled) {
    compileMessages(rootDir);
    i18nSync.compiled = true;
  }

  // Refresh brand icons & missing content artwork inside the main workspace
  let assetsGenerated = false;
  if (!dryRun && !skipAssets && path.resolve(rootDir) === defaultRootDir) {
    const genScript = path.join(defaultRootDir, 'scripts', 'generate-assets.mjs');
    execFileSync(process.execPath, [genScript, '--brand-only', '--force'], {
      cwd: rootDir,
      stdio: 'pipe',
    });
    if (generatedArtTargets.length > 0) {
      execFileSync(process.execPath, [genScript], {
        cwd: rootDir,
        stdio: 'pipe',
      });
    }
    assetsGenerated = true;
  }

  return {
    ok: true,
    dryRun,
    blueprint: spec.blueprint ?? null,
    configKeysUpdated: Object.keys(configChanges),
    copiedBrandFiles,
    cmsCleared,
    cmsShadowingPaths,
    collectionSync,
    locale: localeResult,
    messagesUpdated: plannedMessages,
    pages: plannedPages,
    entries: plannedEntries,
    i18nSync: {
      totalAdded: i18nSync.totalAdded,
      addedByLocale: i18nSync.addedByLocale,
      compiled: i18nSync.compiled,
    },
    assetsGenerated,
  };
}
