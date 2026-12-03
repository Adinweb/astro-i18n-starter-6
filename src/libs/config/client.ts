/**
 * Browser-safe access to merged `app.config.json` + `client/config.json` + `client/cms.json`.
 *
 * `app.ts` validates with Zod at build time; client scripts read through this
 * zero-Zod module so the ~106 kB Zod runtime never enters browser bundles.
 */

import rawConfig from '../../../app.config.json';
import clientConfig from '../../../client/config.json';
import cmsConfig from '../../../client/cms.json';
import {
  API_CONFIG_DEFAULTS,
  COOKIE_CONFIG_DEFAULTS,
  NAVBAR_CONFIG_DEFAULTS,
  QUICK_CONTACT_CONFIG_DEFAULTS,
  UI_CONFIG_DEFAULTS,
  applyPublicApiEnvOverrides,
  mergeLayeredConfig,
  resolveEffectiveMotionFromLayers,
  type SurfaceStyle,
} from './defaults';
import { API_PROVIDERS } from '../../../scripts/lib/schema-rules.mjs';
import type {
  ApiConfig,
  CookieConfig,
  MotionConfig,
  NavbarConfig,
  QuickContactConfig,
} from './app';

const mergedConfig = mergeLayeredConfig(
  rawConfig as Record<string, unknown>,
  clientConfig as Record<string, unknown>,
  cmsConfig as Record<string, unknown>
);

const cookieOverrides = (mergedConfig as { cookies?: Partial<CookieConfig> }).cookies;
const uiOverrides = (mergedConfig as { ui?: { surfaceStyle?: SurfaceStyle } }).ui;
const navbarOverrides = (mergedConfig as { ui?: { navbar?: Partial<NavbarConfig> } }).ui?.navbar;
const quickContactOverrides = (
  mergedConfig as { ui?: { quickContact?: Partial<QuickContactConfig> } }
).ui?.quickContact;
const apiOverrides = (mergedConfig as { api?: Partial<ApiConfig> }).api;

/** Consent configuration for the runtime gatekeeper (`src/libs/cookies/`). */
export const CLIENT_COOKIE_CONFIG: CookieConfig = {
  ...COOKIE_CONFIG_DEFAULTS,
  ...cookieOverrides,
};

/** Global surface styling mode (`glow` | `editorial-flat`) for browser scripts. */
export const CLIENT_UI_CONFIG = {
  surfaceStyle: uiOverrides?.surfaceStyle ?? UI_CONFIG_DEFAULTS.surfaceStyle,
};

/** Navbar offset and scroll-to-sticky thresholds for browser scripts. */
export const CLIENT_NAVBAR_CONFIG: NavbarConfig = {
  ...NAVBAR_CONFIG_DEFAULTS,
  ...navbarOverrides,
};

/** Reveal entrance timing, travel, stagger, and smooth-scroll settings for browser scripts. */
export const CLIENT_MOTION_CONFIG: MotionConfig = resolveEffectiveMotionFromLayers(
  rawConfig as Record<string, unknown>,
  clientConfig as Record<string, unknown>,
  cmsConfig as Record<string, unknown>
);

/** Quick-contact FAB settings for browser scripts. */
export const CLIENT_QUICK_CONTACT_CONFIG: QuickContactConfig = {
  ...QUICK_CONTACT_CONFIG_DEFAULTS,
  ...quickContactOverrides,
};

const mergedEndpoints: ApiConfig['endpoints'] = {
  ...API_CONFIG_DEFAULTS.endpoints,
  ...Object.fromEntries(
    Object.entries(apiOverrides?.endpoints ?? {}).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  ),
};

const mergedRedirects: ApiConfig['redirects'] = {
  ...API_CONFIG_DEFAULTS.redirects,
  ...Object.fromEntries(
    Object.entries(apiOverrides?.redirects ?? {}).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  ),
};

/** Pure-SSG external API configuration for browser scripts (zero Zod runtime). */
export const CLIENT_API_CONFIG: ApiConfig = applyPublicApiEnvOverrides(
  {
    ...API_CONFIG_DEFAULTS,
    ...apiOverrides,
    endpoints: mergedEndpoints,
    redirects: mergedRedirects,
    ...(apiOverrides?.topics ? { topics: apiOverrides.topics } : {}),
  },
  import.meta.env as Record<string, unknown>,
  API_PROVIDERS
);
