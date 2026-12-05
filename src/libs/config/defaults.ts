/**
 * Plain default values and pure merge helpers for `app.config.json` +
 * `client/config.json` + `client/cms.json`.
 *
 * Delegates to pure zero-dependency `scripts/lib/config-merge.mjs` so this
 * module stays safe for browser bundles, Node scripts, and unit tests without
 * dragging Zod or Node built-ins into client JS.
 */
import {
  mergeLayeredConfig as mergeLayeredRaw,
  sanitizeCmsConfig,
} from '../../../scripts/lib/config-merge.mjs';

export { sanitizeCmsConfig };

/**
 * Merges the three configuration layers in strict precedence order:
 * `app.config.json` (core) -> `client/config.json` (developer) -> sanitized `client/cms.json` (client CMS).
 */
export function mergeLayeredConfig<T extends Record<string, unknown>>(
  core: T,
  client: Record<string, unknown> = {},
  cms: Record<string, unknown> = {}
): T {
  return mergeLayeredRaw(core, client, cms);
}

/** TDDDG § 25 / GDPR consent defaults, applied when `cookies` is absent. */
export const COOKIE_CONFIG_DEFAULTS = {
  enabled: true,
  consentVersion: 1,
  storageKey: 'cookie_consent',
  expirationDays: 180,
};

/** Default navbar offset and scroll-to-sticky thresholds (in pixels). */
export const NAVBAR_CONFIG_DEFAULTS = {
  initialTopOffset: 16,
  stickyScrollThreshold: 0,
  stickyTopOffset: 12,
  autoBannerOffset: true,
  manualBannerOffset: 0,
  maxItems: 5,
};

/** Default site-wide top announcement banner configuration. */
export const TOP_BANNER_CONFIG_DEFAULTS = {
  enabled: false,
  showDesktop: true,
  showTablet: true,
  showMobile: true,
  id: 'site-announcement',
  variant: 'primary' as const,
  icon: 'sparkles',
  badge: '',
  badgeByLocale: {} as Record<string, string>,
  message: '',
  messageByLocale: {} as Record<string, string>,
  ctaLabel: '',
  ctaLabelByLocale: {} as Record<string, string>,
  ctaHref: '',
  ctaHrefByLocale: {} as Record<string, string>,
  external: false,
  dismissible: true,
  dismissMode: 'session' as 'session' | 'persistent',
  dismissVersion: 1,
  excludePaths: [] as string[],
  items: [] as Array<{
    id: string;
    enabled: boolean;
    showDesktop: boolean;
    showTablet: boolean;
    showMobile: boolean;
    variant: 'primary' | 'hero' | 'surface' | 'accent' | 'info' | 'warning';
    icon: string;
    badge: string;
    badgeByLocale: Record<string, string>;
    message: string;
    messageByLocale: Record<string, string>;
    ctaLabel: string;
    ctaLabelByLocale: Record<string, string>;
    ctaHref: string;
    ctaHrefByLocale: Record<string, string>;
    external: boolean;
    dismissible: boolean;
    dismissMode: 'session' | 'persistent';
    dismissTtlDays?: number;
    dismissVersion: number;
    startsAt?: string;
    endsAt?: string;
    heightPx?: number;
    excludePaths: string[];
  }>,
};

/** Default collapsible floating quick-contact widget settings. */
export const QUICK_CONTACT_CONFIG_DEFAULTS = {
  enabled: true,
  mobileOnly: true,
  channels: ['phone', 'whatsapp', 'telegram'] as Array<'phone' | 'whatsapp' | 'telegram'>,
};

export type StaggerMode = 'linear' | 'wave' | 'center' | 'reverse';
export type SurfaceStyle = 'glow' | 'editorial-flat';

/** Default ChronoTrig reveal timing, travel, stagger, and Lenis smooth-scroll settings. */
export const MOTION_CONFIG_DEFAULTS = {
  revealDelayMs: 0,
  revealDurationMs: 1600,
  revealDistancePx: 56,
  revealSmallDistancePx: 18,
  revealEasing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  staggerStepMs: 80,
  staggerMode: 'linear' as StaggerMode,
  rootMargin: '0px 0px -8% 0px',
  mobileBehavior: 'lightweight' as 'lightweight' | 'disable' | 'full',
  animationsDesktop: true,
  animationsTablet: true,
  animationsMobile: true,
  smoothScroll: false,
  smoothScrollDesktop: true,
  smoothScrollTablet: true,
  smoothScrollMobile: false,
  smoothScrollLerp: 0.125,
};

export type HeaderVariant = 'floating' | 'bar' | 'minimal';
export type MotionPresetKey = 'editorial' | 'snappy' | 'calm' | 'none';

/** Named ChronoTrig + Lenis motion presets selectable via `ui.motionPreset`. */
export const MOTION_PRESETS: Record<MotionPresetKey, typeof MOTION_CONFIG_DEFAULTS> = {
  editorial: { ...MOTION_CONFIG_DEFAULTS },
  snappy: {
    ...MOTION_CONFIG_DEFAULTS,
    revealDurationMs: 550,
    revealDistancePx: 20,
    revealSmallDistancePx: 12,
    staggerStepMs: 45,
    smoothScrollLerp: 0.18,
  },
  calm: {
    ...MOTION_CONFIG_DEFAULTS,
    revealDurationMs: 900,
    revealDistancePx: 28,
    revealSmallDistancePx: 14,
    staggerStepMs: 60,
    smoothScrollLerp: 0.14,
  },
  none: {
    ...MOTION_CONFIG_DEFAULTS,
    revealDurationMs: 100,
    revealDistancePx: 0,
    revealSmallDistancePx: 0,
    staggerStepMs: 0,
    mobileBehavior: 'disable',
    animationsDesktop: false,
    animationsTablet: false,
    animationsMobile: false,
    smoothScroll: false,
    smoothScrollDesktop: false,
    smoothScrollTablet: false,
    smoothScrollMobile: false,
  },
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Resolves effective motion settings across the 3 config layers while letting
 * a client/CMS `ui.motionPreset` override core `app.config.json` motion defaults,
 * yet preserving explicit client/CMS `ui.motion.*` field overrides.
 */
export function resolveEffectiveMotionFromLayers(
  coreConfig: Record<string, unknown>,
  clientConfig: Record<string, unknown> = {},
  cmsConfig: Record<string, unknown> = {}
): typeof MOTION_CONFIG_DEFAULTS {
  const sanitizedCms = sanitizeCmsConfig(cmsConfig);
  const coreUi = isPlainRecord(coreConfig.ui) ? coreConfig.ui : {};
  const clientUi = isPlainRecord(clientConfig.ui) ? clientConfig.ui : {};
  const cmsUi = isPlainRecord(sanitizedCms.ui) ? sanitizedCms.ui : {};

  const rawPreset = cmsUi.motionPreset ?? clientUi.motionPreset ?? coreUi.motionPreset ?? 'editorial';
  const presetKey: MotionPresetKey =
    typeof rawPreset === 'string' && rawPreset in MOTION_PRESETS
      ? (rawPreset as MotionPresetKey)
      : 'editorial';

  const coreMotion = isPlainRecord(coreUi.motion) ? coreUi.motion : {};
  const clientMotion = isPlainRecord(clientUi.motion) ? clientUi.motion : {};
  const cmsMotion = isPlainRecord(cmsUi.motion) ? cmsUi.motion : {};

  if (presetKey === 'editorial') {
    return {
      ...MOTION_CONFIG_DEFAULTS,
      ...coreMotion,
      ...clientMotion,
      ...cmsMotion,
    } as typeof MOTION_CONFIG_DEFAULTS;
  }

  return {
    ...MOTION_PRESETS[presetKey],
    ...clientMotion,
    ...cmsMotion,
  } as typeof MOTION_CONFIG_DEFAULTS;
}

export const UI_CONFIG_DEFAULTS = {
  ctaPage: 'pricing',
  headerVariant: 'floating' as HeaderVariant,
  surfaceStyle: 'glow' as SurfaceStyle,
  motionPreset: 'editorial' as MotionPresetKey,
  showSearch: true,
  showThemeToggle: true,
  showLanguageSwitcher: true,
  languageSwitcherOrder: [] as string[],
  showTopLoadingBar: true,
  stickyHeader: true,
  navbar: NAVBAR_CONFIG_DEFAULTS,
  topBanner: TOP_BANNER_CONFIG_DEFAULTS,
  quickContact: QUICK_CONTACT_CONFIG_DEFAULTS,
  motion: MOTION_CONFIG_DEFAULTS,
};

/** Default analytics integrations (strictly consent-gated unless explicitly configured otherwise). */
export const ANALYTICS_CONFIG_DEFAULTS = {
  ga4Id: '',
  gtmId: '',
  plausibleDomain: '',
  plausibleSrc: 'https://plausible.io/js/script.js',
  umamiWebsiteId: '',
  umamiSrc: '',
  clarityId: '',
  consentMode: false,
  requireConsent: true,
  allowCookielessWithoutBanner: false,
};

/** Default external social profile URLs. */
export const SOCIAL_CONFIG_DEFAULTS = {
  github: '',
  twitter: '',
  linkedin: '',
  instagram: '',
  telegram: '',
};

/** Default corporate/business metadata & contact details. */
export const BUSINESS_CONFIG_DEFAULTS = {
  type: 'Organization' as const,
  legalName: '',
  phone: '',
  whatsapp: '',
  telegram: '',
  address: '',
  city: '',
  country: '',
  workingHours: '',
  mapEmbedUrl: '',
};

/** Default request timeout (ms) for pure-SSG external API form submissions. */
export const DEFAULT_API_TIMEOUT_MS = 10000;

export type ApiEndpointsMap = {
  contact: string;
  [formKey: string]: string;
};

export type ApiRedirectsMap = {
  contact: string;
  newsletter: string;
  [formKey: string]: string;
};

/** Default external API form submission configuration. */
export const API_CONFIG_DEFAULTS = {
  provider: 'custom' as const,
  baseUrl: '',
  accessKey: '',
  turnstileSiteKey: '',
  timeoutMs: DEFAULT_API_TIMEOUT_MS,
  endpoints: {
    contact: '/contact',
  } as ApiEndpointsMap,
  redirects: {
    contact: '',
    newsletter: '',
  } as ApiRedirectsMap,
  requirePrivacyConsent: false,
};

/**
 * Applies `PUBLIC_*` build-time/client environment overrides over merged `api` config
 * in one place so `siteConfig.api` (build/SSR) and `CLIENT_API_CONFIG` (browser) stay identical.
 */
export function applyPublicApiEnvOverrides<
  TApi extends {
    provider: string;
    baseUrl: string;
    accessKey?: string;
    turnstileSiteKey?: string;
    timeoutMs: number;
    endpoints: Record<string, string>;
    redirects?: Record<string, string>;
    requirePrivacyConsent?: boolean;
    topics?: unknown[];
  },
>(
  api: TApi,
  env: Record<string, unknown> | undefined,
  validProviders: readonly string[]
): TApi {
  const readEnv = (key: string): string => {
    const val = env?.[key];
    return typeof val === 'string' ? val.trim() : '';
  };

  const envProvider = readEnv('PUBLIC_API_PROVIDER');
  const envBaseUrl = readEnv('PUBLIC_API_BASE_URL');
  const envContactUrl = readEnv('PUBLIC_CONTACT_API_URL');
  const envNewsletterUrl = readEnv('PUBLIC_NEWSLETTER_API_URL');
  const envWeb3FormsKey = readEnv('PUBLIC_WEB3FORMS_KEY');
  const envTurnstileKey = readEnv('PUBLIC_TURNSTILE_SITE_KEY');

  const resolvedProvider =
    envProvider && validProviders.includes(envProvider) ? envProvider : api.provider;

  const baseEndpoints: Record<string, string> = { ...api.endpoints };
  if (envContactUrl) baseEndpoints.contact = envContactUrl;
  if (envNewsletterUrl) baseEndpoints.newsletter = envNewsletterUrl;

  return {
    ...api,
    provider: resolvedProvider,
    baseUrl: envBaseUrl || api.baseUrl,
    accessKey: envWeb3FormsKey || api.accessKey || '',
    turnstileSiteKey: envTurnstileKey || api.turnstileSiteKey || '',
    endpoints: baseEndpoints,
    redirects: api.redirects ? { ...api.redirects } : undefined,
  };
}

/** Default URL redirects emitted to `dist/_redirects` and `deploy/nginx-redirects.conf`. */
export const REDIRECTS_CONFIG_DEFAULTS: Array<{
  from: string;
  to: string;
  status: 301 | 302;
}> = [];
