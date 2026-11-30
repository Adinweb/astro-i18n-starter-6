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
};

/** Default site-wide top announcement banner configuration. */
export const TOP_BANNER_CONFIG_DEFAULTS = {
  enabled: false,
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

/** Default ChronoTrig reveal timing, travel, stagger, and Lenis smooth-scroll settings. */
export const MOTION_CONFIG_DEFAULTS = {
  revealDelayMs: 0,
  revealDurationMs: 1600,
  revealDistancePx: 56,
  revealSmallDistancePx: 18,
  revealEasing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  staggerStepMs: 80,
  rootMargin: '0px 0px -8% 0px',
  mobileBehavior: 'lightweight' as const,
  smoothScroll: true,
  smoothScrollLerp: 0.125,
};

export const UI_CONFIG_DEFAULTS = {
  ctaPage: 'pricing',
  showSearch: true,
  showThemeToggle: true,
  showLanguageSwitcher: true,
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
