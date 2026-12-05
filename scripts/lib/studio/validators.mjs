/**
 * Shared validation, sanitization, and schema-normalization logic for Studio API endpoints.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO_BLOCK_NAMES, STRUCTURAL_SECTION_NAMES } from '../blocks-catalog.mjs';
import { CORE_RESERVED_ROUTE_BASES } from '../content-constants.mjs';
import { CORE_TYPES, readClientCollectionKeys, readContentTypes } from '../content-types.mjs';
import { readLocaleConfig } from '../locales.mjs';
import { validateRedirects } from '../redirects.mjs';
import { isValidScheduleString, parseScheduleBound } from '../schedule.mjs';
import {
  CLARITY_ID_RE,
  CONFIG_NUMERIC_BOUNDS,
  COOKIE_KEY_RE,
  CSS_TIMING_FN_RE,
  EMAIL_RE,
  FILTER_PARAM_RE,
  GA4_ID_RE,
  GTM_ID_RE,
  HEX_COLOR_RE,
  HOSTNAME_RE,
  SAFE_FIELD_NAME_RE,
  SAFE_KEY_RE,
  SAFE_MENU_ID_RE,
  UUID_RE,
  VALID_API_PROVIDERS,
  VALID_ASPECT_RATIOS,
  VALID_BACKDROP_VARIANTS,
  VALID_BANNER_DISMISS_MODES,
  VALID_BANNER_VARIANTS,
  VALID_BRAND_SURFACE_KEYS,
  VALID_BUSINESS_TYPES,
  VALID_CARD_LAYOUTS,
  VALID_COLLECTION_HERO_MODES,
  VALID_FIELD_TYPES,
  VALID_FILTER_MODES,
  VALID_FILTER_SORTS,
  VALID_FOOTER_SLOT_MODES,
  VALID_HEADER_VARIANTS,
  VALID_HERO_BACKGROUNDS,
  VALID_HERO_OVERLAYS,
  VALID_HERO_SURFACES,
  VALID_ITEM_CHILDREN_DISPLAY,
  VALID_LOGO_DARK_BACKING_MODES,
  VALID_MENU_DISPLAY_MODES,
  VALID_MOBILE_BEHAVIORS,
  VALID_MOTION_PRESETS,
  VALID_QUICK_CONTACT_CHANNELS,
  VALID_RADIUS_PRESETS,
  VALID_ROBOTS_POLICIES,
  VALID_SOCIAL_CARD_MODES,
  VALID_STAGGER_MODES,
  VALID_SURFACE_STYLES,
  VALID_THEME_MODES,
  assertSafeKey,
  assertSafeLocale,
  collectHttpUrlError,
  collectNumericBoundError,
  isPlainObject,
  isUnsafeProtocolHref,
  isValidSocialImagePath,
} from '../schema-rules.mjs';
import { validateCustomOgFontPath } from '../validate.mjs';

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const RESERVED_BASES = new Set(CORE_RESERVED_ROUTE_BASES);

export const SECTION_BLOCKS_META = [
  ...HERO_BLOCK_NAMES.map((name) => ({ name, category: 'hero' })),
  ...STRUCTURAL_SECTION_NAMES.map((name) => ({ name, category: 'section' })),
];

export function loadThemePresets(rootDir = defaultRootDir) {
  const presetsPath = path.join(rootDir, 'src', 'libs', 'config', 'theme-presets.json');
  const fallbackPresetsPath = path.join(defaultRootDir, 'src', 'libs', 'config', 'theme-presets.json');
  return JSON.parse(
    fs.readFileSync(fs.existsSync(presetsPath) ? presetsPath : fallbackPresetsPath, 'utf-8')
  );
}

export function validateTopBannerNode(tb, prefix, errors) {
  if (!isPlainObject(tb)) {
    errors.push(`${prefix} must be an object.`);
    return;
  }
  for (const bk of ['enabled', 'external', 'dismissible', 'showDesktop', 'showTablet', 'showMobile']) {
    if (tb[bk] !== undefined && typeof tb[bk] !== 'boolean') {
      errors.push(`${prefix}.${bk} must be a boolean.`);
    }
  }
  if (tb.id !== undefined && !String(tb.id).trim()) {
    errors.push(`${prefix}.id cannot be empty.`);
  }
  if (tb.variant !== undefined && !VALID_BANNER_VARIANTS.has(tb.variant)) {
    errors.push(`${prefix}.variant "${tb.variant}" is invalid.`);
  }
  if (tb.dismissMode !== undefined && !VALID_BANNER_DISMISS_MODES.has(tb.dismissMode)) {
    errors.push(`${prefix}.dismissMode "${tb.dismissMode}" must be "session" or "persistent".`);
  }
  if (tb.dismissTtlDays !== undefined) {
    if (typeof tb.dismissTtlDays === 'string' && tb.dismissTtlDays.trim() === '') {
      errors.push(`${prefix}.dismissTtlDays cannot be blank (omit to clear).`);
    } else {
      collectNumericBoundError(
        tb.dismissTtlDays,
        `${prefix}.dismissTtlDays`,
        CONFIG_NUMERIC_BOUNDS.topBanner.dismissTtlDays,
        errors
      );
    }
  }
  if (tb.dismissVersion !== undefined) {
    if (typeof tb.dismissVersion === 'string' && tb.dismissVersion.trim() === '') {
      errors.push(`${prefix}.dismissVersion cannot be blank.`);
    } else {
      collectNumericBoundError(
        tb.dismissVersion,
        `${prefix}.dismissVersion`,
        CONFIG_NUMERIC_BOUNDS.topBanner.dismissVersion,
        errors
      );
    }
  }
  if (tb.heightPx !== undefined) {
    if (typeof tb.heightPx === 'string' && tb.heightPx.trim() === '') {
      errors.push(`${prefix}.heightPx cannot be blank (omit to clear).`);
    } else {
      collectNumericBoundError(
        tb.heightPx,
        `${prefix}.heightPx`,
        CONFIG_NUMERIC_BOUNDS.topBanner.heightPx,
        errors
      );
    }
  }
  if (tb.ctaHref !== undefined && isUnsafeProtocolHref(tb.ctaHref)) {
    errors.push(`${prefix}.ctaHref uses a disallowed URL scheme.`);
  }
  if (isPlainObject(tb.ctaHrefByLocale)) {
    for (const [loc, href] of Object.entries(tb.ctaHrefByLocale)) {
      if (isUnsafeProtocolHref(href)) {
        errors.push(`${prefix}.ctaHrefByLocale.${loc} uses a disallowed URL scheme.`);
      }
    }
  }
  if (tb.startsAt !== undefined && tb.startsAt !== '' && !isValidScheduleString(tb.startsAt)) {
    errors.push(`${prefix}.startsAt "${tb.startsAt}" must be YYYY-MM-DD or ISO datetime.`);
  }
  if (tb.endsAt !== undefined && tb.endsAt !== '' && !isValidScheduleString(tb.endsAt)) {
    errors.push(`${prefix}.endsAt "${tb.endsAt}" must be YYYY-MM-DD or ISO datetime.`);
  }
  if (tb.startsAt && tb.endsAt) {
    const sMs = parseScheduleBound(tb.startsAt, 'start');
    const eMs = parseScheduleBound(tb.endsAt, 'end');
    if (sMs !== null && eMs !== null && eMs < sMs) {
      errors.push(`${prefix}.endsAt must not be earlier than startsAt.`);
    }
  }
}

export function validateConfigObject(cfg, rootDir) {
  const errors = [];
  if (!isPlainObject(cfg)) return ['Configuration must be a JSON object.'];

  if (cfg.site !== undefined) {
    if (!isPlainObject(cfg.site)) {
      errors.push('site must be an object.');
    } else {
      for (const k of ['name', 'shortName', 'description']) {
        if (cfg.site[k] !== undefined && !String(cfg.site[k]).trim()) {
          errors.push(`site.${k} cannot be empty.`);
        }
      }
      if (
        cfg.site.contactEmail !== undefined &&
        String(cfg.site.contactEmail).trim() !== '' &&
        !EMAIL_RE.test(String(cfg.site.contactEmail).trim())
      ) {
        errors.push(`Invalid site.contactEmail "${cfg.site.contactEmail}".`);
      }
      if (
        cfg.site.robotsPolicy !== undefined &&
        !VALID_ROBOTS_POLICIES.includes(String(cfg.site.robotsPolicy))
      ) {
        errors.push(`Invalid site.robotsPolicy "${cfg.site.robotsPolicy}". Use "index" or "staging-noindex".`);
      }
      if (cfg.site.localizedNames !== undefined) {
        if (!isPlainObject(cfg.site.localizedNames)) {
          errors.push('site.localizedNames must be an object.');
        } else {
          for (const [loc, val] of Object.entries(cfg.site.localizedNames)) {
            if (typeof val !== 'string') {
              errors.push(`site.localizedNames.${loc} must be a string.`);
            }
          }
        }
      }
      if (cfg.site.socialImage !== undefined) {
        if (!isPlainObject(cfg.site.socialImage)) {
          errors.push('site.socialImage must be an object.');
        } else {
          const si = cfg.site.socialImage;
          const siPath = String(si.path ?? '').trim();
          const validSiPath =
            /^\/?src\/assets\/(?!.*\.\.)[^\s]+$/i.test(siPath) ||
            (siPath.startsWith('/') && !siPath.startsWith('//') && !/\s/.test(siPath));
          if (!validSiPath) {
            errors.push('site.socialImage.path must start with "/" or "src/assets/".');
          }
          const w = Number(si.width);
          const h = Number(si.height);
          if (!Number.isInteger(w) || w <= 0) {
            errors.push('site.socialImage.width must be a positive integer.');
          }
          if (!Number.isInteger(h) || h <= 0) {
            errors.push('site.socialImage.height must be a positive integer.');
          }
        }
      }
      if (isPlainObject(cfg.site.authors)) {
        for (const [id, author] of Object.entries(cfg.site.authors)) {
          if (!isPlainObject(author) || !String(author.name ?? '').trim()) {
            errors.push(`site.authors.${id}.name cannot be empty.`);
            continue;
          }
          for (const strKey of ['name', 'url', 'jobTitle', 'description', 'image']) {
            if (author[strKey] !== undefined && typeof author[strKey] !== 'string') {
              errors.push(`site.authors.${id}.${strKey} must be a plain string.`);
            }
          }
          if (author.url) {
            collectHttpUrlError(author.url, `site.authors.${id}.url`, errors, { allowRelative: true });
          }
          if (author.sameAs !== undefined) {
            if (!Array.isArray(author.sameAs)) {
              errors.push(`site.authors.${id}.sameAs must be an array.`);
            } else {
              author.sameAs.forEach((u, ui) => {
                collectHttpUrlError(u, `site.authors.${id}.sameAs[${ui}]`, errors);
              });
            }
          }
        }
      }
    }
  }

  if (cfg.brand !== undefined) {
    if (!isPlainObject(cfg.brand)) {
      errors.push('brand must be an object.');
    } else {
      const presets = loadThemePresets(rootDir);
      if (cfg.brand.preset && !(cfg.brand.preset in (presets.palettes ?? {}))) {
        errors.push(`Invalid brand.preset "${cfg.brand.preset}".`);
      }
      if (cfg.brand.fontPreset && !(cfg.brand.fontPreset in (presets.latinFonts ?? {}))) {
        errors.push(`Invalid brand.fontPreset "${cfg.brand.fontPreset}".`);
      }
      if (cfg.brand.rtlFontPreset && !(cfg.brand.rtlFontPreset in (presets.rtlFonts ?? {}))) {
        errors.push(`Invalid brand.rtlFontPreset "${cfg.brand.rtlFontPreset}".`);
      }
      if (cfg.brand.defaultTheme !== undefined && !VALID_THEME_MODES.has(cfg.brand.defaultTheme)) {
        errors.push(`Invalid brand.defaultTheme "${cfg.brand.defaultTheme}".`);
      }
      if (cfg.brand.radiusPreset !== undefined && cfg.brand.radiusPreset !== '' && !VALID_RADIUS_PRESETS.has(cfg.brand.radiusPreset)) {
        errors.push(`Invalid brand.radiusPreset "${cfg.brand.radiusPreset}".`);
      }
      if (cfg.brand.strictBrandColor !== undefined && typeof cfg.brand.strictBrandColor !== 'boolean') {
        errors.push('brand.strictBrandColor must be a boolean.');
      }
      if (cfg.brand.surfaces !== undefined) {
        if (!isPlainObject(cfg.brand.surfaces)) {
          errors.push('brand.surfaces must be an object with optional "light" and "dark" maps.');
        } else {
          for (const mode of ['light', 'dark']) {
            const modeMap = cfg.brand.surfaces[mode];
            if (modeMap === undefined) continue;
            if (!isPlainObject(modeMap)) {
              errors.push(`brand.surfaces.${mode} must be an object.`);
              continue;
            }
            for (const [sKey, sVal] of Object.entries(modeMap)) {
              if (!VALID_BRAND_SURFACE_KEYS.has(sKey)) {
                errors.push(`Unknown brand.surfaces.${mode} token "${sKey}".`);
              } else if (sVal !== undefined && sVal !== '' && !HEX_COLOR_RE.test(String(sVal).trim())) {
                errors.push(`Invalid brand.surfaces.${mode}.${sKey} "${sVal}". Expected 6-digit hex color.`);
              }
            }
          }
        }
      }
      if (cfg.brand.socialCardMode !== undefined && !VALID_SOCIAL_CARD_MODES.has(cfg.brand.socialCardMode)) {
        errors.push(`Invalid brand.socialCardMode "${cfg.brand.socialCardMode}".`);
      }
      for (const fontKey of ['ogFontPath', 'ogRtlFontPath']) {
        const check = validateCustomOgFontPath(cfg.brand[fontKey], rootDir);
        if (check.empty) continue;
        if (!check.ok && check.reason === 'missing') {
          errors.push(`brand.${fontKey} ("${check.cleanFont}") does not exist inside the workspace.`);
        } else if (!check.ok && check.reason === 'format') {
          errors.push(`brand.${fontKey} ("${check.cleanFont}") must use .ttf, .otf, or .woff2.`);
        }
      }
      for (const reqHexKey of ['themeColor', 'backgroundColor']) {
        if (reqHexKey in cfg.brand) {
          const val = String(cfg.brand[reqHexKey] ?? '').trim();
          if (!HEX_COLOR_RE.test(val)) {
            errors.push(`Invalid brand.${reqHexKey} "${val}". Required 6-digit hex color like #4338ca.`);
          }
        }
      }
      for (const hexKey of ['primaryColor', 'accentColor', 'darkThemeColor']) {
        const val = cfg.brand[hexKey];
        if (val !== undefined && val !== '' && !HEX_COLOR_RE.test(String(val).trim())) {
          errors.push(`Invalid brand.${hexKey} "${val}". Expected 6-digit hex color like #4338ca.`);
        }
      }
      if (cfg.brand.logo !== undefined) {
        if (!isPlainObject(cfg.brand.logo)) {
          errors.push('brand.logo must be an object.');
        } else {
          for (const dimKey of ['width', 'height']) {
            if (cfg.brand.logo[dimKey] !== undefined) {
              const n = Number(cfg.brand.logo[dimKey]);
              if (!Number.isInteger(n) || n <= 0) {
                errors.push(`brand.logo.${dimKey} must be a positive integer.`);
              }
            }
          }
          if (cfg.brand.logo.byLocale !== undefined) {
            if (!isPlainObject(cfg.brand.logo.byLocale)) {
              errors.push('brand.logo.byLocale must be an object.');
            } else {
              for (const [loc, locLogo] of Object.entries(cfg.brand.logo.byLocale)) {
                if (!isPlainObject(locLogo)) {
                  errors.push(`brand.logo.byLocale.${loc} must be an object.`);
                  continue;
                }
                for (const strKey of ['light', 'dark', 'alt']) {
                  if (locLogo[strKey] !== undefined && typeof locLogo[strKey] !== 'string') {
                    errors.push(`brand.logo.byLocale.${loc}.${strKey} must be a string.`);
                  }
                }
                for (const dimKey of ['width', 'height']) {
                  if (locLogo[dimKey] !== undefined && locLogo[dimKey] !== '') {
                    const n = Number(locLogo[dimKey]);
                    if (!Number.isInteger(n) || n <= 0) {
                      errors.push(`brand.logo.byLocale.${loc}.${dimKey} must be a positive integer.`);
                    }
                  }
                }
              }
            }
          }
        }
      }
      if (cfg.brand.logo?.adaptiveDarkBacking !== undefined && !VALID_LOGO_DARK_BACKING_MODES.has(cfg.brand.logo.adaptiveDarkBacking)) {
        errors.push(`Invalid brand.logo.adaptiveDarkBacking "${cfg.brand.logo.adaptiveDarkBacking}".`);
      }
      if (cfg.brand.appleTouchIcon !== undefined) {
        if (typeof cfg.brand.appleTouchIcon === 'string') {
          if (!cfg.brand.appleTouchIcon.trim()) {
            errors.push('brand.appleTouchIcon cannot be empty.');
          }
        } else if (!isPlainObject(cfg.brand.appleTouchIcon)) {
          errors.push('brand.appleTouchIcon must be a string path or an object { file, size }.');
        } else {
          if (!String(cfg.brand.appleTouchIcon.file ?? '').trim()) {
            errors.push('brand.appleTouchIcon.file cannot be empty.');
          }
          const size = Number(cfg.brand.appleTouchIcon.size);
          if (!Number.isInteger(size) || size <= 0) {
            errors.push('brand.appleTouchIcon.size must be a positive integer.');
          }
        }
      }
      if (cfg.brand.icons !== undefined) {
        if (!Array.isArray(cfg.brand.icons) || cfg.brand.icons.length === 0) {
          errors.push('brand.icons must be a non-empty array of icon objects.');
        } else {
          cfg.brand.icons.forEach((icon, idx) => {
            if (!isPlainObject(icon)) {
              errors.push(`brand.icons[${idx}] must be an object.`);
              return;
            }
            if (!String(icon.file ?? '').trim()) {
              errors.push(`brand.icons[${idx}].file cannot be empty.`);
            }
            const size = Number(icon.size);
            if (!Number.isInteger(size) || size <= 0) {
              errors.push(`brand.icons[${idx}].size must be a positive integer.`);
            }
            if (icon.purpose !== undefined && typeof icon.purpose !== 'string') {
              errors.push(`brand.icons[${idx}].purpose must be a string.`);
            }
          });
        }
      }
    }
  }

  if (cfg.ui !== undefined && isPlainObject(cfg.ui)) {
    if (cfg.ui.ctaPage !== undefined && !String(cfg.ui.ctaPage).trim()) {
      errors.push('ui.ctaPage cannot be empty.');
    }
    if (cfg.ui.headerVariant !== undefined && cfg.ui.headerVariant !== '' && !VALID_HEADER_VARIANTS.has(cfg.ui.headerVariant)) {
      errors.push(`Invalid ui.headerVariant "${cfg.ui.headerVariant}".`);
    }
    if (cfg.ui.surfaceStyle !== undefined && cfg.ui.surfaceStyle !== '' && !VALID_SURFACE_STYLES.has(cfg.ui.surfaceStyle)) {
      errors.push(`Invalid ui.surfaceStyle "${cfg.ui.surfaceStyle}".`);
    }
    if (cfg.ui.motionPreset !== undefined && cfg.ui.motionPreset !== '' && !VALID_MOTION_PRESETS.has(cfg.ui.motionPreset)) {
      errors.push(`Invalid ui.motionPreset "${cfg.ui.motionPreset}".`);
    }
    if (cfg.ui.languageSwitcherOrder !== undefined) {
      if (!Array.isArray(cfg.ui.languageSwitcherOrder)) {
        errors.push('ui.languageSwitcherOrder must be an array.');
      } else {
        cfg.ui.languageSwitcherOrder.forEach((loc, idx) => {
          if (typeof loc !== 'string' || !loc.trim()) {
            errors.push(`ui.languageSwitcherOrder[${idx}] must be a non-empty locale code.`);
          } else {
            try {
              assertSafeLocale(loc.trim());
            } catch (err) {
              errors.push(`ui.languageSwitcherOrder[${idx}]: ${err.message}`);
            }
          }
        });
      }
    }
    if (isPlainObject(cfg.ui.navbar)) {
      const nb = cfg.ui.navbar;
      for (const [k, bound] of Object.entries(CONFIG_NUMERIC_BOUNDS.navbar)) {
        if (nb[k] !== undefined) {
          collectNumericBoundError(nb[k], `ui.navbar.${k}`, bound, errors);
        }
      }
    }
    if (isPlainObject(cfg.ui.topBanner)) {
      validateTopBannerNode(cfg.ui.topBanner, 'ui.topBanner', errors);
      if (cfg.ui.topBanner.items !== undefined) {
        if (!Array.isArray(cfg.ui.topBanner.items)) {
          errors.push('ui.topBanner.items must be an array.');
        } else {
          cfg.ui.topBanner.items.forEach((item, idx) => {
            validateTopBannerNode(item, `ui.topBanner.items[${idx}]`, errors);
          });
        }
      }
    }
    if (isPlainObject(cfg.ui.quickContact) && cfg.ui.quickContact.channels !== undefined) {
      if (!Array.isArray(cfg.ui.quickContact.channels)) {
        errors.push('ui.quickContact.channels must be an array.');
      } else {
        for (const ch of cfg.ui.quickContact.channels) {
          if (!VALID_QUICK_CONTACT_CHANNELS.has(ch)) {
            errors.push(`Invalid ui.quickContact.channels entry "${ch}".`);
          }
        }
      }
    }
    if (isPlainObject(cfg.ui.motion)) {
      const mt = cfg.ui.motion;
      for (const [k, bound] of Object.entries(CONFIG_NUMERIC_BOUNDS.motion)) {
        if (mt[k] !== undefined) {
          collectNumericBoundError(mt[k], `ui.motion.${k}`, bound, errors);
        }
      }
      if (mt.staggerMode !== undefined && !VALID_STAGGER_MODES.has(mt.staggerMode)) {
        errors.push(`Invalid ui.motion.staggerMode "${mt.staggerMode}".`);
      }
      if (mt.rootMargin !== undefined && !String(mt.rootMargin).trim()) {
        errors.push('ui.motion.rootMargin cannot be empty.');
      }
      if (mt.revealEasing !== undefined && (!String(mt.revealEasing).trim() || !CSS_TIMING_FN_RE.test(String(mt.revealEasing)))) {
        errors.push('ui.motion.revealEasing must be a valid CSS timing function without semicolons or braces.');
      }
      if (mt.mobileBehavior !== undefined && !VALID_MOBILE_BEHAVIORS.has(mt.mobileBehavior)) {
        errors.push(`Invalid ui.motion.mobileBehavior "${mt.mobileBehavior}".`);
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
          errors.push(`ui.motion.${boolKey} must be a boolean.`);
        }
      }
    }
    if (isPlainObject(cfg.ui.navigation)) {
      if (Array.isArray(cfg.ui.navigation.pages)) {
        cfg.ui.navigation.pages.forEach((p, i) => {
          if (!isPlainObject(p) || !String(p.group ?? '').trim()) {
            errors.push(`ui.navigation.pages[${i}].group is required.`);
          }
        });
      }
      if (Array.isArray(cfg.ui.navigation.footerColumns)) {
        cfg.ui.navigation.footerColumns.forEach((col, ci) => {
          if (!isPlainObject(col) || !String(col.key ?? '').trim()) {
            errors.push(`ui.navigation.footerColumns[${ci}].key is required.`);
            return;
          }
          if (Array.isArray(col.items)) {
            col.items.forEach((it, ii) => {
              if (
                !isPlainObject(it) ||
                (!String(it.group ?? '').trim() &&
                  !String(it.contentType ?? '').trim() &&
                  !String(it.href ?? '').trim())
              ) {
                errors.push(`ui.navigation.footerColumns[${ci}].items[${ii}] must specify "group", "contentType", or "href".`);
              } else if (it.href && isUnsafeProtocolHref(it.href)) {
                errors.push(`ui.navigation.footerColumns[${ci}].items[${ii}].href uses a disallowed URL scheme.`);
              }
            });
          }
        });
      }
      if (cfg.ui.navigation.menus !== undefined) {
        if (!Array.isArray(cfg.ui.navigation.menus)) {
          errors.push('ui.navigation.menus must be an array.');
        } else {
          const seenMenuIds = new Set();
          const validateMenuItemsTree = (items, pathPrefix, depth = 0) => {
            if (depth > 10) {
              errors.push(`${pathPrefix}: maximum nesting depth (10) exceeded.`);
              return;
            }
            if (!Array.isArray(items)) {
              errors.push(`${pathPrefix} must be an array.`);
              return;
            }
            items.forEach((item, idx) => {
              const itemPath = `${pathPrefix}[${idx}]`;
              if (!isPlainObject(item)) {
                errors.push(`${itemPath} must be an object.`);
                return;
              }
              const hasTarget = Boolean(
                String(item.group ?? '').trim() ||
                  String(item.contentType ?? '').trim() ||
                  String(item.href ?? '').trim()
              );
              const hasChildren = Array.isArray(item.children) && item.children.length > 0;
              if (!hasTarget && !hasChildren) {
                errors.push(
                  `${itemPath} must specify "group", "contentType", "href", or at least one child item.`
                );
              }
              if (item.href && isUnsafeProtocolHref(item.href)) {
                errors.push(`${itemPath}.href uses a disallowed URL scheme.`);
              }
              if (
                item.childrenDisplay !== undefined &&
                item.childrenDisplay !== '' &&
                !VALID_ITEM_CHILDREN_DISPLAY.has(item.childrenDisplay)
              ) {
                errors.push(
                  `${itemPath}.childrenDisplay must be "inherit", "dropdown", or "list".`
                );
              }
              if (item.children !== undefined) {
                validateMenuItemsTree(item.children, `${itemPath}.children`, depth + 1);
              }
            });
          };

          cfg.ui.navigation.menus.forEach((menu, mi) => {
            if (!isPlainObject(menu)) {
              errors.push(`ui.navigation.menus[${mi}] must be an object.`);
              return;
            }
            const menuId = String(menu.id ?? '').trim();
            if (!menuId) {
              errors.push(`ui.navigation.menus[${mi}].id is required.`);
            } else if (!SAFE_MENU_ID_RE.test(menuId)) {
              errors.push(
                `ui.navigation.menus[${mi}].id "${menuId}" must use ASCII letters, digits, "_" or "-".`
              );
            } else if (seenMenuIds.has(menuId)) {
              errors.push(`Duplicate ui.navigation.menus id "${menuId}".`);
            } else {
              seenMenuIds.add(menuId);
            }
            if (
              menu.displayMode !== undefined &&
              menu.displayMode !== '' &&
              !VALID_MENU_DISPLAY_MODES.has(menu.displayMode)
            ) {
              errors.push(`ui.navigation.menus[${mi}].displayMode must be "dropdown" or "list".`);
            }
            if (menu.items !== undefined) {
              validateMenuItemsTree(menu.items, `ui.navigation.menus[${mi}].items`);
            }
          });
        }
      }
      if (cfg.ui.navigation.slots !== undefined) {
        if (!isPlainObject(cfg.ui.navigation.slots)) {
          errors.push('ui.navigation.slots must be an object.');
        } else {
          const slots = cfg.ui.navigation.slots;
          for (const slotKey of ['header', 'drawer', 'legal']) {
            if (slots[slotKey] !== undefined && typeof slots[slotKey] !== 'string') {
              errors.push(`ui.navigation.slots.${slotKey} must be a string.`);
            }
          }
          for (const dmKey of ['headerDisplayMode', 'drawerDisplayMode', 'footerDisplayMode']) {
            if (
              slots[dmKey] !== undefined &&
              slots[dmKey] !== '' &&
              !VALID_ITEM_CHILDREN_DISPLAY.has(slots[dmKey])
            ) {
              errors.push(
                `ui.navigation.slots.${dmKey} must be "inherit", "dropdown", or "list".`
              );
            }
          }
          if (slots.footer !== undefined) {
            if (!Array.isArray(slots.footer)) {
              errors.push('ui.navigation.slots.footer must be an array of menu IDs or { id, displayMode } objects.');
            } else {
              slots.footer.forEach((entry, fi) => {
                if (typeof entry === 'string') return;
                if (!isPlainObject(entry) || !String(entry.id ?? '').trim()) {
                  errors.push(`ui.navigation.slots.footer[${fi}] must be a menu ID string or { id, displayMode } object.`);
                  return;
                }
                if (
                  entry.displayMode !== undefined &&
                  entry.displayMode !== '' &&
                  !VALID_ITEM_CHILDREN_DISPLAY.has(entry.displayMode)
                ) {
                  errors.push(
                    `ui.navigation.slots.footer[${fi}].displayMode must be "inherit", "dropdown", or "list".`
                  );
                }
              });
            }
          }
          if (
            slots.footerMode !== undefined &&
            slots.footerMode !== '' &&
            !VALID_FOOTER_SLOT_MODES.has(slots.footerMode)
          ) {
            errors.push('ui.navigation.slots.footerMode must be "append" or "replace".');
          }
        }
      }
    }
  }

  if (cfg.blog !== undefined && isPlainObject(cfg.blog)) {
    if (cfg.blog.postsPerPage !== undefined) {
      const ppp = cfg.blog.postsPerPage === '' ? NaN : Number(cfg.blog.postsPerPage);
      if (!Number.isInteger(ppp) || ppp < 1) {
        errors.push('blog.postsPerPage must be a positive integer.');
      }
    }
  }

  if (cfg.business !== undefined) {
    if (!isPlainObject(cfg.business)) {
      errors.push('business must be an object.');
    } else {
      if (cfg.business.type && !VALID_BUSINESS_TYPES.has(cfg.business.type)) {
        errors.push(`Invalid business.type "${cfg.business.type}".`);
      }
      for (const strKey of [
        'legalName',
        'phone',
        'whatsapp',
        'telegram',
        'address',
        'city',
        'country',
        'workingHours',
        'mapEmbedUrl',
      ]) {
        if (cfg.business[strKey] !== undefined && typeof cfg.business[strKey] !== 'string') {
          errors.push(`business.${strKey} must be a plain string (not a nested object).`);
        }
      }
      if (cfg.business.mapEmbedUrl) {
        collectHttpUrlError(cfg.business.mapEmbedUrl, 'business.mapEmbedUrl', errors);
      }
      if (cfg.business.geo !== undefined) {
        const g = cfg.business.geo;
        const { lat: latBound, lng: lngBound } = CONFIG_NUMERIC_BOUNDS.businessGeo;
        const isBlank = (v) =>
          v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
        const lat = !isPlainObject(g) || isBlank(g.lat) || typeof g.lat === 'boolean' ? NaN : Number(g.lat);
        const lng = !isPlainObject(g) || isBlank(g.lng) || typeof g.lng === 'boolean' ? NaN : Number(g.lng);
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat < latBound.min ||
          lat > latBound.max ||
          lng < lngBound.min ||
          lng > lngBound.max
        ) {
          errors.push(
            `business.geo must have valid numeric lat (${latBound.min}..${latBound.max}) and lng (${lngBound.min}..${lngBound.max}).`
          );
        }
      }
    }
  }

  if (cfg.social !== undefined && isPlainObject(cfg.social)) {
    for (const [k, v] of Object.entries(cfg.social)) {
      if (typeof v !== 'string') {
        errors.push(`social.${k} must be a string.`);
      } else if (v.trim() !== '') {
        collectHttpUrlError(v, `social.${k}`, errors);
      }
    }
  }

  if (cfg.analytics !== undefined && isPlainObject(cfg.analytics)) {
    const a = cfg.analytics;
    if (a.ga4Id && !GA4_ID_RE.test(String(a.ga4Id).trim())) {
      errors.push(`Invalid analytics.ga4Id "${a.ga4Id}" (expected G-XXXXXXXXXX).`);
    }
    if (a.gtmId && !GTM_ID_RE.test(String(a.gtmId).trim())) {
      errors.push(`Invalid analytics.gtmId "${a.gtmId}" (expected GTM-XXXXXXX).`);
    }
    if (a.clarityId && !CLARITY_ID_RE.test(String(a.clarityId).trim())) {
      errors.push(`Invalid analytics.clarityId "${a.clarityId}".`);
    }
    if (a.plausibleDomain && !HOSTNAME_RE.test(String(a.plausibleDomain).trim())) {
      errors.push(`Invalid analytics.plausibleDomain "${a.plausibleDomain}" (expected hostname like example.com).`);
    }
    if (a.umamiWebsiteId && !UUID_RE.test(String(a.umamiWebsiteId).trim())) {
      errors.push(`Invalid analytics.umamiWebsiteId "${a.umamiWebsiteId}" (expected UUID).`);
    }
    if (a.umamiWebsiteId && !String(a.umamiSrc ?? '').trim()) {
      errors.push('analytics.umamiSrc is required when analytics.umamiWebsiteId is set.');
    }
    if (a.plausibleSrc && String(a.plausibleSrc).trim() !== '') {
      collectHttpUrlError(a.plausibleSrc, 'analytics.plausibleSrc', errors);
    }
    if (a.umamiSrc && String(a.umamiSrc).trim() !== '') {
      collectHttpUrlError(a.umamiSrc, 'analytics.umamiSrc', errors);
    }
    for (const flag of ['consentMode', 'requireConsent', 'allowCookielessWithoutBanner']) {
      if (a[flag] !== undefined && typeof a[flag] !== 'boolean') {
        errors.push(`analytics.${flag} must be a boolean.`);
      }
    }
  }

  if (cfg.cookies !== undefined && isPlainObject(cfg.cookies)) {
    const ck = cfg.cookies;
    if (ck.expirationDays !== undefined) {
      collectNumericBoundError(
        ck.expirationDays,
        'cookies.expirationDays',
        CONFIG_NUMERIC_BOUNDS.cookies.expirationDays,
        errors
      );
    }
    if (ck.consentVersion !== undefined) {
      collectNumericBoundError(
        ck.consentVersion,
        'cookies.consentVersion',
        CONFIG_NUMERIC_BOUNDS.cookies.consentVersion,
        errors
      );
    }
    if (ck.storageKey !== undefined && !COOKIE_KEY_RE.test(String(ck.storageKey))) {
      errors.push('cookies.storageKey must contain only ASCII letters, digits, hyphens, or underscores.');
    }
  }

  if (cfg.api !== undefined && isPlainObject(cfg.api)) {
    if (cfg.api.provider !== undefined && !VALID_API_PROVIDERS.has(cfg.api.provider)) {
      errors.push(`Invalid api.provider "${cfg.api.provider}".`);
    }
    if (cfg.api.baseUrl !== undefined && String(cfg.api.baseUrl).trim() !== '') {
      collectHttpUrlError(cfg.api.baseUrl, 'api.baseUrl', errors, { allowRelative: true });
    }
    if (cfg.api.timeoutMs !== undefined) {
      collectNumericBoundError(
        cfg.api.timeoutMs,
        'api.timeoutMs',
        CONFIG_NUMERIC_BOUNDS.api.timeoutMs,
        errors
      );
    }
    if (
      cfg.api.requirePrivacyConsent !== undefined &&
      typeof cfg.api.requirePrivacyConsent !== 'boolean'
    ) {
      errors.push('api.requirePrivacyConsent must be a boolean.');
    }
    if (Array.isArray(cfg.api.topics)) {
      cfg.api.topics.forEach((tp, idx) => {
        if (!isPlainObject(tp) || !String(tp.value ?? '').trim()) {
          errors.push(`api.topics[${idx}].value cannot be empty.`);
        }
      });
    }
    if (cfg.api.endpoints !== undefined) {
      if (!isPlainObject(cfg.api.endpoints)) {
        errors.push('api.endpoints must be an object.');
      } else {
        for (const [ek, ev] of Object.entries(cfg.api.endpoints)) {
          if (!SAFE_MENU_ID_RE.test(ek)) {
            errors.push(`Invalid api.endpoints key "${ek}". Use ASCII letters, digits, "_" or "-".`);
          }
          if (ev !== undefined && String(ev).trim() !== '') {
            collectHttpUrlError(ev, `api.endpoints.${ek}`, errors, { allowRelative: true });
          }
        }
      }
    }
    if (cfg.api.redirects !== undefined) {
      if (!isPlainObject(cfg.api.redirects)) {
        errors.push('api.redirects must be an object.');
      } else {
        for (const [rk, rv] of Object.entries(cfg.api.redirects)) {
          if (!SAFE_MENU_ID_RE.test(rk)) {
            errors.push(`Invalid api.redirects key "${rk}". Use ASCII letters, digits, "_" or "-".`);
          }
          if (rv !== undefined && String(rv).trim() !== '') {
            collectHttpUrlError(rv, `api.redirects.${rk}`, errors, { allowRelative: true });
          }
        }
      }
    }
  }

  if (cfg.redirects !== undefined) {
    errors.push(...validateRedirects(cfg.redirects));
  }

  if (cfg.server !== undefined && isPlainObject(cfg.server)) {
    if (cfg.server.host !== undefined && !String(cfg.server.host).trim()) {
      errors.push('server.host cannot be empty.');
    }
    if (cfg.server.port !== undefined) {
      collectNumericBoundError(
        cfg.server.port,
        'server.port',
        CONFIG_NUMERIC_BOUNDS.server.port,
        errors
      );
    }
  }

  return errors;
}

export function stripEmptyMapEntries(obj) {
  if (!isPlainObject(obj)) return {};
  return Object.fromEntries(
    Object.entries(obj)
      .filter(([, v]) => typeof v === 'string' && v.trim() !== '')
      .map(([k, v]) => [k, v.trim()])
  );
}

export function cleanTopBannerNode(node) {
  if (!isPlainObject(node)) return node;
  const out = { ...node };
  if (out.icon === '') delete out.icon;
  if (out.dismissMode === '' || out.dismissMode === 'session') delete out.dismissMode;
  if (out.dismissVersion === 1 || out.dismissVersion === '1') delete out.dismissVersion;
  for (const optKey of ['startsAt', 'endsAt', 'dismissTtlDays', 'heightPx', 'dismissVersion']) {
    if (out[optKey] === '' || out[optKey] === null) {
      delete out[optKey];
    }
  }
  for (const mapKey of ['badgeByLocale', 'messageByLocale', 'ctaLabelByLocale', 'ctaHrefByLocale']) {
    if (isPlainObject(out[mapKey])) {
      out[mapKey] = stripEmptyMapEntries(out[mapKey]);
    }
  }
  return out;
}

export function cleanConfigBeforeWrite(cfg) {
  const next = structuredClone(cfg);

  if (isPlainObject(next.site)) {
    if (next.site.robotsPolicy === '' || next.site.robotsPolicy === 'index') {
      delete next.site.robotsPolicy;
    }
    if (isPlainObject(next.site.localizedNames)) {
      next.site.localizedNames = stripEmptyMapEntries(next.site.localizedNames);
      if (Object.keys(next.site.localizedNames).length === 0) {
        delete next.site.localizedNames;
      }
    }
    if (isPlainObject(next.site.authors)) {
      for (const auth of Object.values(next.site.authors)) {
        if (!isPlainObject(auth)) continue;
        for (const optKey of ['url', 'jobTitle', 'description', 'image']) {
          if (typeof auth[optKey] === 'string') {
            auth[optKey] = auth[optKey].trim();
            if (auth[optKey] === '') delete auth[optKey];
          }
        }
        if (Array.isArray(auth.sameAs)) {
          auth.sameAs = auth.sameAs.map((u) => String(u).trim()).filter(Boolean);
          if (auth.sameAs.length === 0) delete auth.sameAs;
        }
      }
      if (Object.keys(next.site.authors).length === 0) {
        delete next.site.authors;
      }
    }
  }

  if (isPlainObject(next.brand)) {
    if (next.brand.primaryColor === '') delete next.brand.primaryColor;
    if (next.brand.accentColor === '') delete next.brand.accentColor;
    if (next.brand.darkThemeColor === '') delete next.brand.darkThemeColor;
    if (next.brand.radiusPreset === '' || next.brand.radiusPreset === 'pill') {
      delete next.brand.radiusPreset;
    }
    if (next.brand.strictBrandColor === false) {
      delete next.brand.strictBrandColor;
    }
    if (isPlainObject(next.brand.surfaces)) {
      for (const mode of ['light', 'dark']) {
        if (!isPlainObject(next.brand.surfaces[mode])) continue;
        next.brand.surfaces[mode] = stripEmptyMapEntries(next.brand.surfaces[mode]);
        if (Object.keys(next.brand.surfaces[mode]).length === 0) {
          delete next.brand.surfaces[mode];
        }
      }
      if (Object.keys(next.brand.surfaces).length === 0) {
        delete next.brand.surfaces;
      }
    }
    for (const fontKey of ['ogFontPath', 'ogRtlFontPath']) {
      if (typeof next.brand[fontKey] === 'string') {
        next.brand[fontKey] = next.brand[fontKey].trim();
        if (next.brand[fontKey] === '') delete next.brand[fontKey];
      }
    }
    if (isPlainObject(next.brand.logo)) {
      if (next.brand.logo.width === '' || next.brand.logo.width === 0 || next.brand.logo.width === null) {
        delete next.brand.logo.width;
      }
      if (next.brand.logo.height === '' || next.brand.logo.height === 0 || next.brand.logo.height === null) {
        delete next.brand.logo.height;
      }
      if (isPlainObject(next.brand.logo.byLocale)) {
        const cleanedByLocale = {};
        for (const [loc, locLogo] of Object.entries(next.brand.logo.byLocale)) {
          if (!isPlainObject(locLogo)) continue;
          const entry = {};
          for (const strKey of ['light', 'dark', 'alt']) {
            if (typeof locLogo[strKey] === 'string' && locLogo[strKey].trim() !== '') {
              entry[strKey] = locLogo[strKey].trim();
            }
          }
          for (const dimKey of ['width', 'height']) {
            if (locLogo[dimKey] !== undefined && locLogo[dimKey] !== '' && locLogo[dimKey] !== 0 && locLogo[dimKey] !== null) {
              entry[dimKey] = Number(locLogo[dimKey]);
            }
          }
          if (Object.keys(entry).length > 0) {
            cleanedByLocale[loc] = entry;
          }
        }
        if (Object.keys(cleanedByLocale).length > 0) {
          next.brand.logo.byLocale = cleanedByLocale;
        } else {
          delete next.brand.logo.byLocale;
        }
      }
      const hasByLocale =
        isPlainObject(next.brand.logo.byLocale) && Object.keys(next.brand.logo.byLocale).length > 0;
      if (
        !next.brand.logo.light &&
        !next.brand.logo.dark &&
        !next.brand.logo.alt &&
        next.brand.logo.showText !== false &&
        !hasByLocale
      ) {
        delete next.brand.logo;
      }
    }
    if (typeof next.brand.appleTouchIcon === 'string') {
      const cleanFile = next.brand.appleTouchIcon.trim();
      if (cleanFile) {
        next.brand.appleTouchIcon = { file: cleanFile, size: 180 };
      }
    } else if (isPlainObject(next.brand.appleTouchIcon)) {
      if (typeof next.brand.appleTouchIcon.file === 'string') {
        next.brand.appleTouchIcon.file = next.brand.appleTouchIcon.file.trim();
      }
      if (next.brand.appleTouchIcon.size !== undefined && next.brand.appleTouchIcon.size !== '') {
        next.brand.appleTouchIcon.size = Number(next.brand.appleTouchIcon.size);
      }
    }
    if (Array.isArray(next.brand.icons)) {
      next.brand.icons = next.brand.icons
        .filter((ic) => isPlainObject(ic))
        .map((ic) => {
          const file = typeof ic.file === 'string' ? ic.file.trim() : ic.file;
          const size = ic.size !== undefined && ic.size !== '' ? Number(ic.size) : ic.size;
          const rawPurpose = typeof ic.purpose === 'string' ? ic.purpose.trim() : '';
          return {
            file,
            size,
            purpose: rawPurpose || 'any',
          };
        });
    }
  }

  if (isPlainObject(next.analytics)) {
    for (const strKey of [
      'ga4Id',
      'gtmId',
      'clarityId',
      'plausibleDomain',
      'plausibleSrc',
      'umamiWebsiteId',
      'umamiSrc',
    ]) {
      if (typeof next.analytics[strKey] === 'string') {
        next.analytics[strKey] = next.analytics[strKey].trim();
        if (next.analytics[strKey] === '') delete next.analytics[strKey];
      }
    }
    if (next.analytics.plausibleSrc === 'https://plausible.io/js/script.js') {
      delete next.analytics.plausibleSrc;
    }
    if (next.analytics.consentMode === false) delete next.analytics.consentMode;
    if (next.analytics.requireConsent === true) delete next.analytics.requireConsent;
    if (next.analytics.allowCookielessWithoutBanner === false) {
      delete next.analytics.allowCookielessWithoutBanner;
    }
    if (Object.keys(next.analytics).length === 0) delete next.analytics;
  }

  if (isPlainObject(next.business?.geo)) {
    const lat = next.business.geo.lat;
    const lng = next.business.geo.lng;
    const isBlank = (v) =>
      v === '' || v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
    if (isBlank(lat) && isBlank(lng)) {
      delete next.business.geo;
    } else if (
      !isBlank(lat) &&
      !isBlank(lng) &&
      typeof lat !== 'boolean' &&
      typeof lng !== 'boolean' &&
      Number.isFinite(Number(lat)) &&
      Number.isFinite(Number(lng))
    ) {
      next.business.geo = { lat: Number(lat), lng: Number(lng) };
    }
  }

  if (isPlainObject(next.ui)) {
    if (next.ui.headerVariant === '' || next.ui.headerVariant === 'floating') {
      delete next.ui.headerVariant;
    }
    if (next.ui.motionPreset === '' || next.ui.motionPreset === 'editorial') {
      delete next.ui.motionPreset;
    }
    if (Array.isArray(next.ui.languageSwitcherOrder)) {
      const seenLangs = new Set();
      const cleanedLangs = [];
      for (const rawLoc of next.ui.languageSwitcherOrder) {
        const loc = typeof rawLoc === 'string' ? rawLoc.trim() : '';
        if (loc && !seenLangs.has(loc)) {
          seenLangs.add(loc);
          cleanedLangs.push(loc);
        }
      }
      if (cleanedLangs.length === 0) {
        delete next.ui.languageSwitcherOrder;
      } else {
        next.ui.languageSwitcherOrder = cleanedLangs;
      }
    }
    if (isPlainObject(next.ui.navbar)) {
      for (const k of Object.keys(CONFIG_NUMERIC_BOUNDS.navbar)) {
        const rawVal = next.ui.navbar[k];
        if (typeof rawVal === 'string' && rawVal.trim() !== '' && Number.isFinite(Number(rawVal))) {
          next.ui.navbar[k] = Number(rawVal);
        }
      }
    }
    if (isPlainObject(next.ui.navigation)) {
      if (Array.isArray(next.ui.navigation.pages)) {
        next.ui.navigation.pages = next.ui.navigation.pages.map((p) => {
          if (!isPlainObject(p)) return p;
          const np = { ...p };
          if (np.icon === '') delete np.icon;
          if (np.label === '') delete np.label;
          if (isPlainObject(np.labels)) {
            np.labels = stripEmptyMapEntries(np.labels);
            if (Object.keys(np.labels).length === 0) delete np.labels;
          }
          return np;
        });
      }
      if (Array.isArray(next.ui.navigation.footerColumns)) {
        next.ui.navigation.footerColumns = next.ui.navigation.footerColumns.map((col) => {
          if (!isPlainObject(col)) return col;
          const nc = { ...col };
          if (nc.title === '') delete nc.title;
          if (isPlainObject(nc.titles)) {
            nc.titles = stripEmptyMapEntries(nc.titles);
            if (Object.keys(nc.titles).length === 0) delete nc.titles;
          }
          if (Array.isArray(nc.items)) {
            nc.items = nc.items.map((it) => {
              if (!isPlainObject(it)) return it;
              const ni = { ...it };
              if (ni.group === '') delete ni.group;
              if (ni.contentType === '') delete ni.contentType;
              if (ni.href === '') delete ni.href;
              if (ni.icon === '') delete ni.icon;
              if (ni.label === '') delete ni.label;
              if (isPlainObject(ni.labels)) {
                ni.labels = stripEmptyMapEntries(ni.labels);
                if (Object.keys(ni.labels).length === 0) delete ni.labels;
              }
              return ni;
            });
          }
          return nc;
        });
      }
      if (Array.isArray(next.ui.navigation.menus)) {
        const cleanMenuItemsTree = (items) =>
          items
            .filter((it) => isPlainObject(it))
            .map((it) => {
              const ni = { ...it };
              delete ni._targetType;
              for (const strKey of ['id', 'key', 'group', 'contentType', 'href', 'icon', 'label']) {
                if (typeof ni[strKey] === 'string') ni[strKey] = ni[strKey].trim();
                if (ni[strKey] === '') delete ni[strKey];
              }
              if (ni.external === false) delete ni.external;
              if (ni.childrenDisplay === '' || ni.childrenDisplay === 'inherit') {
                delete ni.childrenDisplay;
              }
              if (isPlainObject(ni.labels)) {
                ni.labels = stripEmptyMapEntries(ni.labels);
                if (Object.keys(ni.labels).length === 0) delete ni.labels;
              }
              if (Array.isArray(ni.children)) {
                ni.children = cleanMenuItemsTree(ni.children);
                if (ni.children.length === 0) delete ni.children;
              }
              return ni;
            });

        next.ui.navigation.menus = next.ui.navigation.menus
          .filter((menu) => isPlainObject(menu))
          .map((menu) => {
            const nm = { ...menu };
            if (typeof nm.id === 'string') nm.id = nm.id.trim();
            if (typeof nm.title === 'string') nm.title = nm.title.trim();
            if (nm.title === '') delete nm.title;
            if (isPlainObject(nm.titles)) {
              nm.titles = stripEmptyMapEntries(nm.titles);
              if (Object.keys(nm.titles).length === 0) delete nm.titles;
            }
            if (nm.displayMode === '') delete nm.displayMode;
            nm.items = Array.isArray(nm.items) ? cleanMenuItemsTree(nm.items) : [];
            return nm;
          });
      }
      if (isPlainObject(next.ui.navigation.slots)) {
        const ns = { ...next.ui.navigation.slots };
        for (const slotKey of ['header', 'drawer', 'legal']) {
          if (typeof ns[slotKey] === 'string') ns[slotKey] = ns[slotKey].trim();
          if (ns[slotKey] === '') delete ns[slotKey];
        }
        for (const dmKey of ['headerDisplayMode', 'drawerDisplayMode', 'footerDisplayMode']) {
          if (typeof ns[dmKey] === 'string') ns[dmKey] = ns[dmKey].trim();
          if (ns[dmKey] === '' || ns[dmKey] === 'inherit') delete ns[dmKey];
        }
        if (Array.isArray(ns.footer)) {
          const seenFooterIds = new Set();
          const cleanedFooter = [];
          for (const entry of ns.footer) {
            if (typeof entry === 'string') {
              const id = entry.trim();
              if (!id || seenFooterIds.has(id)) continue;
              seenFooterIds.add(id);
              cleanedFooter.push(id);
            } else if (isPlainObject(entry)) {
              const id = String(entry.id ?? '').trim();
              if (!id || seenFooterIds.has(id)) continue;
              seenFooterIds.add(id);
              const dm = typeof entry.displayMode === 'string' ? entry.displayMode.trim() : '';
              if (dm === 'dropdown' || dm === 'list') {
                cleanedFooter.push({ id, displayMode: dm });
              } else {
                cleanedFooter.push(id);
              }
            }
          }
          ns.footer = cleanedFooter;
          if (ns.footer.length === 0) delete ns.footer;
        }
        if (ns.footerMode === '' || ns.footerMode === 'append') {
          delete ns.footerMode;
        }
        if (Object.keys(ns).length === 0) {
          delete next.ui.navigation.slots;
        } else {
          next.ui.navigation.slots = ns;
        }
      }
      const hasPages = Array.isArray(next.ui.navigation.pages) && next.ui.navigation.pages.length > 0;
      const hasCols =
        Array.isArray(next.ui.navigation.footerColumns) && next.ui.navigation.footerColumns.length > 0;
      const hasMenus = Array.isArray(next.ui.navigation.menus) && next.ui.navigation.menus.length > 0;
      const hasSlots = isPlainObject(next.ui.navigation.slots) && Object.keys(next.ui.navigation.slots).length > 0;
      if (!hasPages && !hasCols && !hasMenus && !hasSlots) {
        delete next.ui.navigation;
      }
    }
    if (Array.isArray(next.ui.homeSections) && next.ui.homeSections.length === 0) {
      delete next.ui.homeSections;
    }
    if (isPlainObject(next.ui.topBanner)) {
      next.ui.topBanner = cleanTopBannerNode(next.ui.topBanner);
      if (Array.isArray(next.ui.topBanner.items)) {
        next.ui.topBanner.items = next.ui.topBanner.items.map((item) => cleanTopBannerNode(item));
      }
    }
    if (isPlainObject(next.ui.quickContact)) {
      const qc = next.ui.quickContact;
      const ch = Array.isArray(qc.channels) ? qc.channels : ['phone', 'whatsapp', 'telegram'];
      const isDefaultQuickContact =
        (qc.enabled === undefined || qc.enabled === true) &&
        (qc.mobileOnly === undefined || qc.mobileOnly === true) &&
        ch.length === 3 &&
        ch[0] === 'phone' &&
        ch[1] === 'whatsapp' &&
        ch[2] === 'telegram';
      if (isDefaultQuickContact) {
        delete next.ui.quickContact;
      }
    }
  }

  if (isPlainObject(next.api)) {
    if (isPlainObject(next.api.endpoints)) {
      for (const ek of Object.keys(next.api.endpoints)) {
        if (typeof next.api.endpoints[ek] === 'string') {
          next.api.endpoints[ek] = next.api.endpoints[ek].trim();
          if (next.api.endpoints[ek] === '') delete next.api.endpoints[ek];
        }
      }
      if (Object.keys(next.api.endpoints).length === 0) {
        delete next.api.endpoints;
      }
    }
    if (isPlainObject(next.api.redirects)) {
      for (const rk of Object.keys(next.api.redirects)) {
        if (typeof next.api.redirects[rk] === 'string') {
          next.api.redirects[rk] = next.api.redirects[rk].trim();
          if (next.api.redirects[rk] === '') delete next.api.redirects[rk];
        }
      }
      if (Object.keys(next.api.redirects).length === 0) {
        delete next.api.redirects;
      }
    }
    if (Array.isArray(next.api.topics)) {
      next.api.topics = next.api.topics.map((tp) => {
        if (!isPlainObject(tp)) return tp;
        const nt = { ...tp };
        if (nt.label === '') delete nt.label;
        if (isPlainObject(nt.labels)) {
          nt.labels = stripEmptyMapEntries(nt.labels);
          if (Object.keys(nt.labels).length === 0) delete nt.labels;
        }
        return nt;
      });
      if (next.api.topics.length === 0) {
        delete next.api.topics;
      }
    }
  }

  if (Array.isArray(next.redirects)) {
    next.redirects = next.redirects.map((r) =>
      isPlainObject(r) ? { ...r, status: Number(r.status) === 302 ? 302 : 301 } : r
    );
    if (next.redirects.length === 0) {
      delete next.redirects;
    }
  }

  return next;
}

export function pruneEmptyCmsObjects(obj) {
  if (!isPlainObject(obj)) return {};
  const walk = (node) => {
    if (Array.isArray(node)) {
      return node.map((x) => (isPlainObject(x) ? walk(x) : x)).filter((x) => x !== undefined);
    }
    if (!isPlainObject(node)) return node;
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (v === undefined || v === null) continue;
      if (isPlainObject(v)) {
        const sub = walk(v);
        if (sub && Object.keys(sub).length > 0) out[k] = sub;
      } else if (Array.isArray(v)) {
        const arr = walk(v);
        if (arr.length > 0) out[k] = arr;
      } else if (typeof v === 'string' && v === '') {
        continue;
      } else {
        out[k] = v;
      }
    }
    return out;
  };
  return walk(obj) || {};
}

export function validateAndNormalizeContentType(payload, existingMergedConfig, rootDir) {
  if (!isPlainObject(payload)) {
    throw new Error('Content type payload must be an object.');
  }
  const key = assertSafeKey(payload.key, 'content type key');
  const localeConfig = readLocaleConfig(rootDir);
  const existingTypes = readContentTypes(existingMergedConfig, rootDir);
  const isPages = key === 'pages';

  let base = '';
  if (!isPages) {
    base = String(payload.base ?? key).trim().replace(/^\/+|\/+$/g, '');
    if (!SAFE_KEY_RE.test(base)) {
      throw new Error(`Invalid base "${base}": expected lowercase letters, digits, or hyphens.`);
    }
    if (RESERVED_BASES.has(base) || localeConfig.locales.includes(base)) {
      throw new Error(`Base "${base}" is reserved by core routes or active locales.`);
    }
    const collision = existingTypes.find((t) => t.key !== key && t.base === base);
    if (collision) {
      throw new Error(`Base "${base}" is already used by content type "${collision.key}".`);
    }
  }

  const next = {
    enabled: isPages ? true : payload.enabled !== false,
    base,
    index: isPages ? false : payload.index !== false,
    paginated: isPages ? false : Boolean(payload.paginated),
    feed: isPages ? false : Boolean(payload.feed),
    nav: isPages ? true : payload.nav !== false,
  };

  const clientCodeKeys = new Set(readClientCollectionKeys(rootDir));
  if (!CORE_TYPES.includes(key) && !clientCodeKeys.has(key)) {
    next.schemaDriven = true;
  } else if (payload.schemaDriven !== undefined) {
    next.schemaDriven = Boolean(payload.schemaDriven);
  }

  if (payload.icon && String(payload.icon).trim()) {
    next.icon = String(payload.icon).trim();
  }
  if (isPlainObject(payload.labels)) {
    const labels = Object.fromEntries(
      Object.entries(payload.labels)
        .filter(([, v]) => typeof v === 'string' && v.trim() !== '')
        .map(([k, v]) => [assertSafeLocale(k), v.trim()])
    );
    if (Object.keys(labels).length > 0) next.labels = labels;
  }
  if (isPlainObject(payload.descriptions)) {
    const descriptions = Object.fromEntries(
      Object.entries(payload.descriptions)
        .filter(([, v]) => typeof v === 'string' && v.trim() !== '')
        .map(([k, v]) => [assertSafeLocale(k), v.trim()])
    );
    if (Object.keys(descriptions).length > 0) next.descriptions = descriptions;
  }
  if (payload.perPage !== undefined && payload.perPage !== '' && payload.perPage !== null) {
    const perPage = Number(payload.perPage);
    if (!Number.isInteger(perPage) || perPage < 1) {
      throw new Error('perPage must be a positive integer.');
    }
    next.perPage = perPage;
  }
  if (payload.sortBy && String(payload.sortBy).trim()) {
    next.sortBy = String(payload.sortBy).trim();
  }
  if (payload.sortOrder !== undefined && payload.sortOrder !== '' && payload.sortOrder !== null) {
    if (!['asc', 'desc'].includes(payload.sortOrder)) {
      throw new Error(`Invalid sortOrder "${payload.sortOrder}": expected "asc" or "desc".`);
    }
    next.sortOrder = payload.sortOrder;
  }

  if (isPlainObject(payload.card)) {
    const card = {};
    if (payload.card.layout && VALID_CARD_LAYOUTS.has(payload.card.layout)) {
      card.layout = payload.card.layout;
    }
    if (payload.card.aspectRatio && VALID_ASPECT_RATIOS.has(payload.card.aspectRatio)) {
      card.aspectRatio = payload.card.aspectRatio;
    }
    if (payload.card.badgeField && String(payload.card.badgeField).trim()) {
      card.badgeField = String(payload.card.badgeField).trim();
    }
    if (payload.card.badgeLimit !== undefined && payload.card.badgeLimit !== '' && payload.card.badgeLimit !== null) {
      const badgeBound = CONFIG_NUMERIC_BOUNDS.contentCard.badgeLimit;
      const bl = Number(payload.card.badgeLimit);
      if (!Number.isInteger(bl) || bl < badgeBound.min || bl > badgeBound.max) {
        throw new Error(`card.badgeLimit must be an integer between ${badgeBound.min} and ${badgeBound.max}.`);
      }
      card.badgeLimit = bl;
    }
    if (Array.isArray(payload.card.metaFields) && payload.card.metaFields.length > 0) {
      card.metaFields = payload.card.metaFields.map((s) => String(s).trim()).filter(Boolean);
    }
    if (Object.keys(card).length > 0) next.card = card;
  }

  if (isPlainObject(payload.search)) {
    const search = { enabled: payload.search.enabled !== false };
    if (Array.isArray(payload.search.fields) && payload.search.fields.length > 0) {
      search.fields = payload.search.fields.map((s) => String(s).trim()).filter(Boolean);
    }
    if (isPlainObject(payload.search.placeholder)) {
      const ph = Object.fromEntries(
        Object.entries(payload.search.placeholder)
          .filter(([, v]) => typeof v === 'string' && v.trim() !== '')
          .map(([k, v]) => [assertSafeLocale(k), v.trim()])
      );
      if (Object.keys(ph).length > 0) search.placeholder = ph;
    }
    next.search = search;
  }

  if (isPlainObject(payload.hero)) {
    const heroCfg = {};
    for (const viewKey of ['index', 'entry']) {
      const rawView = payload.hero[viewKey];
      if (!isPlainObject(rawView)) continue;
      const viewObj = {};
      if (rawView.mode !== undefined && rawView.mode !== '') {
        if (!VALID_COLLECTION_HERO_MODES.has(rawView.mode)) {
          throw new Error(`Invalid hero.${viewKey}.mode "${rawView.mode}".`);
        }
        viewObj.mode = rawView.mode;
      }
      if (rawView.background !== undefined && rawView.background !== '') {
        if (!VALID_HERO_BACKGROUNDS.has(rawView.background)) {
          throw new Error(`Invalid hero.${viewKey}.background "${rawView.background}".`);
        }
        viewObj.background = rawView.background;
      }
      if (rawView.backdrop !== undefined && rawView.backdrop !== '') {
        if (!VALID_BACKDROP_VARIANTS.has(rawView.backdrop)) {
          throw new Error(`Invalid hero.${viewKey}.backdrop "${rawView.backdrop}".`);
        }
        viewObj.backdrop = rawView.backdrop;
      }
      if (rawView.surface !== undefined && rawView.surface !== '') {
        if (!VALID_HERO_SURFACES.has(rawView.surface)) {
          throw new Error(`Invalid hero.${viewKey}.surface "${rawView.surface}".`);
        }
        viewObj.surface = rawView.surface;
      }
      if (rawView.overlay !== undefined && rawView.overlay !== '') {
        if (!VALID_HERO_OVERLAYS.has(rawView.overlay)) {
          throw new Error(`Invalid hero.${viewKey}.overlay "${rawView.overlay}".`);
        }
        viewObj.overlay = rawView.overlay;
      }
      if (rawView.image !== undefined && String(rawView.image).trim() !== '') {
        const img = String(rawView.image).trim();
        if (!isValidSocialImagePath(img) && !/^https?:\/\//i.test(img)) {
          throw new Error(`hero.${viewKey}.image "${img}" must start with "src/assets/", "/", or "http(s)://".`);
        }
        viewObj.image = img;
      }
      if (rawView.icon !== undefined && String(rawView.icon).trim() !== '') {
        viewObj.icon = String(rawView.icon).trim();
      }
      if (Object.keys(viewObj).length > 0) heroCfg[viewKey] = viewObj;
    }
    if (Object.keys(heroCfg).length > 0) next.hero = heroCfg;
  }

  const sanitizeLocalizedMap = (rawMap) => {
    if (!isPlainObject(rawMap)) return undefined;
    const out = Object.fromEntries(
      Object.entries(rawMap)
        .filter(([, v]) => typeof v === 'string' && v.trim() !== '')
        .map(([k, v]) => [assertSafeLocale(k), v.trim()])
    );
    return Object.keys(out).length > 0 ? out : undefined;
  };

  if (Array.isArray(payload.fields)) {
    const seenNames = new Set();
    const seenParams = new Set();
    const cleanedFields = [];

    for (const rawField of payload.fields) {
      if (!isPlainObject(rawField)) continue;
      const name = String(rawField.name ?? '').trim();
      if (!SAFE_FIELD_NAME_RE.test(name)) {
        throw new Error(`Invalid field name "${name}": expected valid identifier.`);
      }
      if (seenNames.has(name)) {
        throw new Error(`Duplicate field name "${name}" in content type "${key}".`);
      }
      seenNames.add(name);

      const type = String(rawField.type ?? 'string');
      if (!VALID_FIELD_TYPES.has(type)) {
        throw new Error(`Invalid field type "${type}" on field "${name}".`);
      }

      const f = {
        name,
        type,
        required: Boolean(rawField.required),
        cms: rawField.cms !== false,
      };
      if (rawField.label && String(rawField.label).trim()) f.label = String(rawField.label).trim();
      const fieldLabels = sanitizeLocalizedMap(rawField.labels);
      if (fieldLabels) f.labels = fieldLabels;

      if (type === 'number') {
        if (rawField.min !== undefined && rawField.min !== '' && rawField.min !== null) {
          const minVal = Number(rawField.min);
          if (!Number.isFinite(minVal)) {
            throw new Error(`Field "${name}" min "${rawField.min}" must be a finite number.`);
          }
          f.min = minVal;
        }
        if (rawField.max !== undefined && rawField.max !== '' && rawField.max !== null) {
          const maxVal = Number(rawField.max);
          if (!Number.isFinite(maxVal)) {
            throw new Error(`Field "${name}" max "${rawField.max}" must be a finite number.`);
          }
          f.max = maxVal;
        }
        if (f.min !== undefined && f.max !== undefined && f.min > f.max) {
          throw new Error(`Field "${name}" min (${f.min}) cannot exceed max (${f.max}).`);
        }
      }

      if (type === 'enum') {
        const opts = Array.isArray(rawField.options)
          ? rawField.options.map((o) => String(o).trim()).filter(Boolean)
          : String(rawField.options ?? '')
              .split(',')
              .map((o) => o.trim())
              .filter(Boolean);
        if (opts.length === 0) {
          throw new Error(`Enum field "${name}" must define at least one option.`);
        }
        f.options = opts;
        if (isPlainObject(rawField.optionLabels)) {
          const cleanedOptLabels = {};
          for (const [optKey, locMap] of Object.entries(rawField.optionLabels)) {
            if (!opts.includes(optKey)) continue;
            const cleanLocMap = sanitizeLocalizedMap(locMap);
            if (cleanLocMap) cleanedOptLabels[optKey] = cleanLocMap;
          }
          if (Object.keys(cleanedOptLabels).length > 0) {
            f.optionLabels = cleanedOptLabels;
          }
        }
      }
      if (rawField.default !== undefined && rawField.default !== '' && rawField.default !== null) {
        if (type === 'number') {
          const n = Number(rawField.default);
          if (!Number.isFinite(n)) {
            throw new Error(`Number field "${name}" default "${rawField.default}" must be finite.`);
          }
          if (f.min !== undefined && n < f.min) {
            throw new Error(`Number field "${name}" default (${n}) is below min (${f.min}).`);
          }
          if (f.max !== undefined && n > f.max) {
            throw new Error(`Number field "${name}" default (${n}) exceeds max (${f.max}).`);
          }
          f.default = n;
        } else if (type === 'boolean') {
          if (typeof rawField.default === 'boolean') {
            f.default = rawField.default;
          } else if (rawField.default === 'true' || rawField.default === 'false') {
            f.default = rawField.default === 'true';
          }
        } else if (type === 'string[]' || type === 'taxonomy[]') {
          f.default = Array.isArray(rawField.default)
            ? rawField.default.map((x) => String(x).trim()).filter(Boolean)
            : String(rawField.default)
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean);
        } else {
          const defStr = String(rawField.default);
          if (type === 'enum' && f.options && !f.options.includes(defStr)) {
            throw new Error(`Enum field "${name}" default "${defStr}" must be one of [${f.options.join(', ')}].`);
          }
          f.default = defStr;
        }
      }
      if (rawField.searchable !== undefined) f.searchable = Boolean(rawField.searchable);
      if (
        rawField.showOnCard === true ||
        rawField.showOnCard === false ||
        ['badge', 'meta', 'subtitle'].includes(rawField.showOnCard)
      ) {
        f.showOnCard = rawField.showOnCard;
      }
      if (rawField.showOnEntry !== undefined) f.showOnEntry = Boolean(rawField.showOnEntry);
      if (rawField.group && String(rawField.group).trim()) {
        f.group = String(rawField.group).trim();
      }
      const groupLabels = sanitizeLocalizedMap(rawField.groupLabels);
      if (groupLabels) f.groupLabels = groupLabels;
      if (rawField.icon && String(rawField.icon).trim()) {
        f.icon = String(rawField.icon).trim();
      }
      if (rawField.highlight !== undefined) f.highlight = Boolean(rawField.highlight);

      if (isPlainObject(rawField.filter) && rawField.filter.enabled !== false && rawField.filter.mode) {
        if (!VALID_FILTER_MODES.has(rawField.filter.mode)) {
          throw new Error(`Invalid filter mode "${rawField.filter.mode}" on field "${name}".`);
        }
        const param = rawField.filter.param
          ? String(rawField.filter.param).trim()
          : name === 'categories'
            ? 'category'
            : name === 'tags'
              ? 'tag'
              : name;
        if (!FILTER_PARAM_RE.test(param)) {
          throw new Error(`Invalid filter param "${param}" on field "${name}".`);
        }
        if (seenParams.has(param)) {
          throw new Error(`Duplicate filter query param "${param}" on field "${name}".`);
        }
        seenParams.add(param);
        const filterLabels = sanitizeLocalizedMap(rawField.filter.labels);
        const filterAllLabel = sanitizeLocalizedMap(rawField.filter.allLabel);
        const filterObj = {
          enabled: true,
          mode: rawField.filter.mode,
          ...(rawField.filter.param ? { param } : {}),
          ...(rawField.filter.label ? { label: String(rawField.filter.label).trim() } : {}),
          ...(filterLabels ? { labels: filterLabels } : {}),
          ...(filterAllLabel ? { allLabel: filterAllLabel } : {}),
          ...(VALID_FILTER_SORTS.has(rawField.filter.sort) ? { sort: rawField.filter.sort } : {}),
        };
        f.filter = filterObj;
      }

      cleanedFields.push(f);
    }
    if (cleanedFields.length > 0) next.fields = cleanedFields;
  }

  return { key, config: next };
}
