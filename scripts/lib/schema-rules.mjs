// @ts-check
/**
 * Zero-dependency validation constants, regexes, enum tuples, and pure guards
 * shared across runtime schemas (`src/libs/config/*`), CLI scripts (`scripts/*`),
 * and Studio API modules (`scripts/lib/studio/*`).
 */

// ------------------------------------------------------------------ regexes ---

export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SAFE_KEY_RE = /^[a-z0-9-]+$/;
export const COLLECTION_KEY_RE = /^[a-z][a-z0-9-]*$/;
export const COLLECTION_BASE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SAFE_GROUP_RE = /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u;
export const SAFE_FIELD_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
export const SAFE_I18N_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const SAFE_LOCALE_RE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
export const SAFE_PKG_NAME_RE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
export const TAXONOMY_KEY_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_PART_RE = /^[\p{L}\p{N}\p{M}]+$/u;
export const SAFE_MENU_ID_RE = /^[a-zA-Z0-9_-]+$/;
export const FILTER_PARAM_RE = /^[a-zA-Z0-9_-]+$/;

export const GA4_ID_RE = /^G-[A-Z0-9]{4,20}$/i;
export const GTM_ID_RE = /^GTM-[A-Z0-9]{4,16}$/i;
export const CLARITY_ID_RE = /^[a-z0-9]{6,20}$/i;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const COOKIE_KEY_RE = /^[a-zA-Z0-9_-]+$/;
export const CSS_TIMING_FN_RE = /^[^;\n{}]+$/;
export const HOSTNAME_RE = /^[^\s/]+$/;

export const PLACEHOLDER_SOCIAL_URL_PATTERN =
  /(?:example\.com|(?:github|twitter|x|instagram|linkedin|youtube|facebook)\.com(?:\/in)?\/?$|t\.me\/?$|your[-_]?handle|username)/i;

export const PLACEHOLDER_SITE_URL_PATTERN =
  /(?:^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)|(?:^|[./])example\.(?:com|org|net)(?:[:/?#]|$)|\.example(?:[:/?#]|$))/i;

// --------------------------------------------------------------- enum tuples ---

export const BRAND_PRESET_KEYS = /** @type {const} */ ([
  'indigo',
  'cobalt',
  'emerald',
  'amber',
  'slate',
  'rose',
]);

export const TYPOGRAPHY_PRESET_KEYS = /** @type {const} */ ([
  'system',
  'jakarta',
  'manrope',
  'outfit',
  'editorial',
  'vazirmatn',
  'noto-arabic',
  'iransans',
  'yekan-bakh',
  'peyda',
]);

export const TYPOGRAPHY_LETTER_SPACING_MODES = /** @type {const} */ (['zero', 'natural']);

export const SOCIAL_CARD_MODES = /** @type {const} */ (['branded', 'artwork', 'default']);
export const THEME_MODES = /** @type {const} */ (['system', 'light', 'dark']);
export const RADIUS_PRESET_KEYS = /** @type {const} */ (['pill', 'soft', 'sharp']);
export const HEADER_VARIANTS = /** @type {const} */ (['floating', 'bar', 'minimal']);
export const SURFACE_STYLES = /** @type {const} */ (['glow', 'editorial-flat']);
export const MOTION_PRESET_KEYS = /** @type {const} */ (['editorial', 'snappy', 'calm', 'none']);
export const STAGGER_MODES = /** @type {const} */ (['linear', 'wave', 'center', 'reverse']);
export const LOGO_DARK_BACKING_MODES = /** @type {const} */ (['none', 'auto']);
export const BRAND_SURFACE_KEYS = /** @type {const} */ ([
  'bg',
  'surface',
  'surfaceHover',
  'fg',
  'muted',
  'border',
  'heroBase',
]);
export const VALID_ROBOTS_POLICIES = /** @type {const} */ (['index', 'staging-noindex']);

export const FIELD_TYPES = /** @type {const} */ ([
  'string',
  'text',
  'number',
  'boolean',
  'date',
  'url',
  'image',
  'enum',
  'string[]',
  'taxonomy[]',
]);

export const FILTER_MODES = /** @type {const} */ (['single', 'multi', 'select', 'toggle', 'range']);
export const FILTER_SORTS = /** @type {const} */ (['alpha', 'count', 'config']);
export const CARD_LAYOUTS = /** @type {const} */ (['grid', 'gallery', 'compact']);
export const ASPECT_RATIOS = /** @type {const} */ (['video', 'square', 'portrait', 'auto']);
export const TOP_BANNER_VARIANTS = /** @type {const} */ ([
  'primary',
  'hero',
  'surface',
  'accent',
  'info',
  'warning',
]);
export const TOP_BANNER_DISMISS_MODES = /** @type {const} */ (['session', 'persistent']);
export const QUICK_CONTACT_CHANNELS = /** @type {const} */ (['phone', 'whatsapp', 'telegram']);
export const MOTION_MOBILE_BEHAVIORS = /** @type {const} */ (['lightweight', 'disable', 'full']);
export const BUSINESS_TYPES = /** @type {const} */ ([
  'Organization',
  'LocalBusiness',
  'ProfessionalService',
  'MedicalBusiness',
  'Store',
]);
export const API_PROVIDERS = /** @type {const} */ ([
  'custom',
  'web3forms',
  'formspree',
  'basin',
  'webhook',
]);
export const MENU_DISPLAY_MODES = /** @type {const} */ (['dropdown', 'list']);
export const ITEM_CHILDREN_DISPLAY_MODES = /** @type {const} */ (['inherit', 'dropdown', 'list']);
export const FOOTER_SLOT_MODES = /** @type {const} */ (['append', 'replace']);
export const LOCALE_CALENDARS = /** @type {const} */ ([
  'persian',
  'gregorian',
  'islamic',
  'islamic-umalqura',
]);

export const ENV_ALLOWED_KEYS = /** @type {const} */ ([
  'SITE_URL',
  'STAGING_NOINDEX',
  'PUBLIC_API_PROVIDER',
  'PUBLIC_API_BASE_URL',
  'PUBLIC_CONTACT_API_URL',
  'PUBLIC_NEWSLETTER_API_URL',
  'PUBLIC_TURNSTILE_SITE_KEY',
  'PUBLIC_WEB3FORMS_KEY',
]);

// ----------------------------------------------------------------- Sets/Maps ---

export const VALID_FIELD_TYPES = new Set(FIELD_TYPES);
export const VALID_FILTER_MODES = new Set(FILTER_MODES);
export const VALID_FILTER_SORTS = new Set(FILTER_SORTS);
export const VALID_CARD_LAYOUTS = new Set(CARD_LAYOUTS);
export const VALID_ASPECT_RATIOS = new Set(ASPECT_RATIOS);
export const VALID_THEME_MODES = new Set(THEME_MODES);
export const VALID_RADIUS_PRESETS = new Set(RADIUS_PRESET_KEYS);
export const VALID_HEADER_VARIANTS = new Set(HEADER_VARIANTS);
export const VALID_SURFACE_STYLES = new Set(SURFACE_STYLES);
export const VALID_MOTION_PRESETS = new Set(MOTION_PRESET_KEYS);
export const VALID_STAGGER_MODES = new Set(STAGGER_MODES);
export const VALID_LOGO_DARK_BACKING_MODES = new Set(LOGO_DARK_BACKING_MODES);
export const VALID_BRAND_SURFACE_KEYS = new Set(BRAND_SURFACE_KEYS);
export const VALID_SOCIAL_CARD_MODES = new Set(SOCIAL_CARD_MODES);
export const VALID_BANNER_VARIANTS = new Set(TOP_BANNER_VARIANTS);
export const VALID_BANNER_DISMISS_MODES = new Set(TOP_BANNER_DISMISS_MODES);
export const VALID_QUICK_CONTACT_CHANNELS = new Set(QUICK_CONTACT_CHANNELS);
export const VALID_MOBILE_BEHAVIORS = new Set(MOTION_MOBILE_BEHAVIORS);
export const VALID_BUSINESS_TYPES = new Set(BUSINESS_TYPES);
export const VALID_API_PROVIDERS = new Set(API_PROVIDERS);
export const VALID_MENU_DISPLAY_MODES = new Set(MENU_DISPLAY_MODES);
export const VALID_ITEM_CHILDREN_DISPLAY = new Set(ITEM_CHILDREN_DISPLAY_MODES);
export const VALID_FOOTER_SLOT_MODES = new Set(FOOTER_SLOT_MODES);
export const VALID_LOCALE_CALENDARS = new Set(LOCALE_CALENDARS);
export const BACKDROP_VARIANTS = /** @type {const} */ ([
  'glow',
  'grid',
  'dots',
  'orbital',
  'wash',
  'noise',
  'net',
  'aurora',
  'stripes',
  'spotlight',
  'none',
]);
export const HERO_BACKGROUNDS = /** @type {const} */ ([
  'image-blur',
  'image',
  'backdrop',
  'geometric',
  'none',
]);
export const HERO_SURFACES = /** @type {const} */ (['hero', 'default', 'surface', 'subtle']);
export const HERO_LAYOUTS = /** @type {const} */ (['band', 'split']);
export const HERO_OVERLAYS = /** @type {const} */ (['hero', 'gradient', 'dark', 'subtle']);
export const HERO_SECTION_NAMES = /** @type {const} */ ([
  'LandingHeroSplit',
  'HeroCenteredEditorial',
  'HeroDashboardShowcase',
  'HeroCommandCli',
  'HeroInteractivePrompt',
  'HeroProofMarquee',
  'HeroFloatingOrbSplit',
  'HomeHero',
]);

export const STRUCTURAL_SECTION_NAMES = /** @type {const} */ ([
  'BentoCapabilities',
  'BentoGrid',
  'ProofStatsRow',
  'FaqAccordion',
  'CtaBanner',
  'PricingSection',
  'TestimonialGrid',
  'TestimonialMarquee',
  'TeamSection',
  'PartnerLogos',
  'NewsletterBanner',
  'PromoBanner',
  'AboutSplitSection',
  'ProcessSteps',
  'FeatureTabsSection',
  'SwipeableTabs',
  'ComparisonTable',
  'FeatureCardGrid',
  'ImageGallerySection',
  'LatestPostsSection',
  'LatestPostsCarousel',
  'ContactSplitSection',
  'CarouselSection',
  'ProductShowcaseGrid',
  'AuthFormCard',
  'ParallaxSection',
]);

export const ALL_SECTION_BLOCK_NAMES = /** @type {const} */ ([
  ...HERO_SECTION_NAMES,
  ...STRUCTURAL_SECTION_NAMES,
]);

export const PAGE_HERO_MODES = /** @type {const} */ (['none', 'minimal', 'default', 'split']);
export const COLLECTION_HERO_MODES = /** @type {const} */ (['default', 'minimal', 'split', 'none']);

export const VALID_BACKDROP_VARIANTS = new Set(BACKDROP_VARIANTS);
export const VALID_HERO_BACKGROUNDS = new Set(HERO_BACKGROUNDS);
export const VALID_HERO_SURFACES = new Set(HERO_SURFACES);
export const VALID_HERO_LAYOUTS = new Set(HERO_LAYOUTS);
export const VALID_HERO_OVERLAYS = new Set(HERO_OVERLAYS);
export const VALID_COLLECTION_HERO_MODES = new Set(COLLECTION_HERO_MODES);
export const VALID_HERO_VALUES = new Set([...PAGE_HERO_MODES, true, false]);
export const VALID_CONTAINER_VALUES = new Set(['canvas', 'contained', 'prose']);

/** Consolidated enum map injected into Dev Studio UI so UI dropdowns never duplicate backend tuples. */
export const STUDIO_ENUMS = {
  FIELD_TYPES,
  FILTER_MODES,
  CARD_LAYOUTS,
  CARD_RATIOS: ASPECT_RATIOS,
  BACKDROP_VARIANTS,
  HERO_MODES: PAGE_HERO_MODES,
  COLLECTION_HERO_MODES,
  HERO_BACKGROUNDS,
  HERO_SURFACES,
  HERO_OVERLAYS,
  BANNER_VARIANTS: TOP_BANNER_VARIANTS,
  BUSINESS_TYPES,
  API_PROVIDERS,
  LOCALE_CALENDARS,
  RADIUS_PRESETS: RADIUS_PRESET_KEYS,
  HEADER_VARIANTS,
  SURFACE_STYLES,
  MOTION_PRESETS: MOTION_PRESET_KEYS,
  STAGGER_MODES,
  LOGO_DARK_BACKING_MODES,
  BRAND_SURFACE_KEYS,
  TYPOGRAPHY_PRESETS: TYPOGRAPHY_PRESET_KEYS,
  TYPOGRAPHY_LETTER_SPACING_MODES,
};
export const VALID_LOGO_EXTS = new Set(['.svg', '.png', '.webp', '.jpg', '.jpeg']);
export const CUSTOM_OG_FONT_EXTS = new Set(['.ttf', '.otf', '.woff2']);

export const ALLOWED_LOGO_MIMES = new Map([
  ['image/svg+xml', '.svg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/jpeg', '.jpg'],
]);

export const ALLOWED_ASSET_EXTS = new Map([
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.avif', 'image/avif'],
  ['.ico', 'image/x-icon'],
]);

export const ALLOWED_UPLOAD_ASSET_MIMES = new Map([
  ['image/svg+xml', '.svg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/jpeg', '.jpg'],
  ['image/avif', '.avif'],
]);

// -------------------------------------------------------------- pure helpers ---

/**
 * @param {unknown} value
 * @returns {value is Record<string, any>}
 */
export function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * @param {unknown} raw
 * @returns {boolean}
 */
export function isUnsafeProtocolHref(raw) {
  const normalized = String(raw ?? '')
    .trim()
    .replace(/[\u0000-\u0020]+/g, '')
    .toLowerCase();
  return (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('data:')
  );
}

/**
 * @param {unknown} raw
 * @returns {boolean}
 */
export function isLocalAssetsImagePath(raw) {
  const s = String(raw ?? '').trim();
  return /^\/?src\/assets\/(?!.*\.\.)[^\s]+$/i.test(s);
}

/**
 * Accepts root-relative `public/` paths (`/og-default.png`, not `//...`) or
 * Vite-bundled `src/assets/...` paths for build-time WebP/PNG optimization.
 *
 * @param {unknown} raw
 * @returns {boolean}
 */
export function isValidSocialImagePath(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return false;
  if (isLocalAssetsImagePath(s)) return true;
  return s.startsWith('/') && !s.startsWith('//') && !/\s/.test(s);
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidSlug(value) {
  if (value === '') return true;
  return String(value)
    .split(/[\u200C\u200D-]/u)
    .every((part) => SLUG_PART_RE.test(part));
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidPageSlug(value) {
  if (value === '') return true;
  return String(value)
    .split('/')
    .every((segment) => segment.length > 0 && isValidSlug(segment));
}

/**
 * @param {unknown} value
 * @param {string} label
 * @returns {string}
 */
export function assertSafeKey(value, label) {
  if (typeof value !== 'string' || !SAFE_KEY_RE.test(value.trim())) {
    throw new Error(`Invalid ${label}: expected lowercase letters, digits, or hyphens.`);
  }
  return value.trim();
}

/**
 * @param {unknown} value
 * @param {string} [label]
 * @returns {string}
 */
export function assertSafeGroupKey(value, label = 'entry group') {
  if (typeof value !== 'string' || !SAFE_GROUP_RE.test(value.trim())) {
    throw new Error(`Invalid ${label}: expected letters, digits, hyphens, or underscores.`);
  }
  return value.trim();
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function assertSafeLocale(value) {
  if (typeof value !== 'string' || !SAFE_LOCALE_RE.test(value.trim())) {
    throw new Error('Invalid locale code (expected e.g. "en", "fa", "ar", "en-US").');
  }
  return value.trim();
}

/**
 * @param {unknown} raw
 * @param {string} label
 * @returns {string}
 */
export function assertValidHttpUrl(raw, label) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid ${label} "${trimmed}": expected an http:// or https:// URL.`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`Invalid ${label} "${trimmed}": only http:// and https:// schemes are allowed.`);
  }
  return trimmed;
}

/**
 * @param {unknown} raw
 * @param {string} label
 * @param {string[]} errors
 * @param {{ allowRelative?: boolean }} [opts]
 */
export function collectHttpUrlError(raw, label, errors, { allowRelative = false } = {}) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return;
  if (allowRelative && trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) {
      errors.push(`Invalid ${label} "${trimmed}": protocol-relative URLs are not allowed.`);
    }
    return;
  }
  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      errors.push(`Invalid ${label} "${trimmed}": only http:// and https:// schemes are allowed.`);
    }
  } catch {
    errors.push(
      `Invalid ${label} "${trimmed}": expected an http:// or https:// URL${allowRelative ? ' or /path' : ''}.`
    );
  }
}

// ------------------------------------------------------------ numeric bounds ---

export const CONFIG_NUMERIC_BOUNDS = /** @type {const} */ ({
  navbar: {
    initialTopOffset: { min: 0, max: 400 },
    stickyScrollThreshold: { min: 0, max: 2000 },
    stickyTopOffset: { min: 0, max: 400 },
    manualBannerOffset: { min: 0, max: 600 },
    maxItems: { min: 2, max: 20, int: true },
  },
  topBanner: {
    heightPx: { min: 24, max: 160, int: true },
    dismissTtlDays: { min: 1, max: 365, int: true },
    dismissVersion: { min: 1, int: true },
  },
  motion: {
    revealDelayMs: { min: 0, max: 5000 },
    revealDurationMs: { min: 100, max: 5000 },
    revealDistancePx: { min: 0, max: 240 },
    revealSmallDistancePx: { min: 0, max: 120 },
    staggerStepMs: { min: 0, max: 1000 },
    smoothScrollLerp: { min: 0.02, max: 1 },
  },
  cookies: {
    expirationDays: { min: 1, max: 400, int: true },
    consentVersion: { min: 1, int: true },
  },
  api: {
    timeoutMs: { min: 1000, max: 60000, int: true },
  },
  server: {
    port: { min: 1, max: 65535, int: true },
  },
  businessGeo: {
    lat: { min: -90, max: 90 },
    lng: { min: -180, max: 180 },
  },
  contentCard: {
    badgeLimit: { min: 0, max: 10, int: true },
  },
});

/**
 * Validates an optional numeric config value against `{ min, max?, int? }`.
 * Returns `true` when valid; otherwise pushes a descriptive message and returns `false`.
 *
 * @param {unknown} rawValue
 * @param {string} label
 * @param {{ min: number; max?: number; int?: boolean }} bound
 * @param {string[]} errors
 * @returns {boolean}
 */
export function collectNumericBoundError(rawValue, label, bound, errors) {
  if (rawValue === '' || rawValue === null || typeof rawValue === 'boolean') {
    errors.push(`${label} must be a valid number.`);
    return false;
  }
  const num = Number(rawValue);
  if (!Number.isFinite(num)) {
    errors.push(`${label} must be a finite number.`);
    return false;
  }
  if (bound.int && !Number.isInteger(num)) {
    errors.push(
      bound.max !== undefined
        ? `${label} must be an integer between ${bound.min} and ${bound.max}.`
        : `${label} must be an integer >= ${bound.min}.`
    );
    return false;
  }
  if (bound.max !== undefined) {
    if (num < bound.min || num > bound.max) {
      errors.push(
        `${label} must be ${bound.int ? 'an integer ' : ''}between ${bound.min} and ${bound.max}.`
      );
      return false;
    }
  } else if (num < bound.min) {
    errors.push(`${label} must be ${bound.int ? 'an integer ' : ''}>= ${bound.min}.`);
    return false;
  }
  return true;
}

