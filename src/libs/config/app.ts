import heroPhoto from '@/assets/hero/hero-0.jpg';
import { z } from 'astro/zod';
import rawConfig from '../../../app.config.json';
import clientConfig from '../../../client/config.json';
import cmsConfig from '../../../client/cms.json';
import { validateRedirects } from '../content/redirects';
import {
  ANALYTICS_CONFIG_DEFAULTS,
  API_CONFIG_DEFAULTS,
  BUSINESS_CONFIG_DEFAULTS,
  COOKIE_CONFIG_DEFAULTS,
  MOTION_CONFIG_DEFAULTS,
  NAVBAR_CONFIG_DEFAULTS,
  QUICK_CONTACT_CONFIG_DEFAULTS,
  REDIRECTS_CONFIG_DEFAULTS,
  SOCIAL_CONFIG_DEFAULTS,
  TOP_BANNER_CONFIG_DEFAULTS,
  UI_CONFIG_DEFAULTS,
  applyPublicApiEnvOverrides,
  mergeLayeredConfig,
  resolveEffectiveMotionFromLayers,
} from './defaults';
import {
  BRAND_PRESET_KEYS,
  FONT_PRESET_KEYS,
  RADIUS_PRESET_KEYS,
  RTL_FONT_PRESET_KEYS,
  SOCIAL_CARD_MODES,
} from './theme';
import { isValidScheduleString, parseScheduleBound } from './schedule';
import { pageSectionItemSchema } from '../ui/sections';
import {
  API_PROVIDERS,
  BACKDROP_VARIANTS,
  BUSINESS_TYPES,
  CLARITY_ID_RE,
  COLLECTION_HERO_MODES,
  CONFIG_NUMERIC_BOUNDS,
  COOKIE_KEY_RE,
  CSS_TIMING_FN_RE,
  FILTER_PARAM_RE,
  GA4_ID_RE,
  GTM_ID_RE,
  HEADER_VARIANTS,
  HERO_BACKGROUNDS,
  HERO_OVERLAYS,
  HERO_SURFACES,
  HEX_COLOR_RE,
  HOSTNAME_RE,
  isValidSocialImagePath,
  LOGO_DARK_BACKING_MODES,
  MOTION_PRESET_KEYS,
  SAFE_FIELD_NAME_RE,
  SAFE_MENU_ID_RE,
  STAGGER_MODES,
  SURFACE_STYLES,
  THEME_MODES,
  TOP_BANNER_DISMISS_MODES,
  TOP_BANNER_VARIANTS,
  VALID_ROBOTS_POLICIES,
} from '../../../scripts/lib/schema-rules.mjs';

/**
 * Typed access to the application's three-tier merged configuration
 * (`app.config.json` -> `client/config.json` -> `client/cms.json`).
 *
 * Upstream defaults live in `app.config.json`; developer overrides live in
 * `client/config.json`; non-technical client/CMS overrides live in `client/cms.json`.
 * This module validates the merged result once and exposes the typed config the app consumes.
 *
 * Framework-only settings stay in `astro.config.mjs`; locale configuration stays
 * in `client/locales.json` (exposed via `src/i18n/locales.ts`).
 */

const hexColor = z
  .string()
  .regex(HEX_COLOR_RE, 'Use a six-digit hex colour, for example "#4338ca".');

const brandSurfaceModeSchema = z.object({
  bg: hexColor.optional(),
  surface: hexColor.optional(),
  surfaceHover: hexColor.optional(),
  fg: hexColor.optional(),
  muted: hexColor.optional(),
  border: hexColor.optional(),
  heroBase: hexColor.optional(),
});

const brandSurfacesSchema = z.object({
  light: brandSurfaceModeSchema.optional(),
  dark: brandSurfaceModeSchema.optional(),
});

const scheduleDateSchema = z
  .string()
  .trim()
  .refine(isValidScheduleString, 'Use a valid ISO date ("YYYY-MM-DD") or ISO datetime ("YYYY-MM-DDTHH:mm:ssZ").');

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

const httpUrlSchema = z
  .string()
  .trim()
  .refine(isValidHttpUrl, 'Use a valid http:// or https:// URL.');

const optionalHttpUrlSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || isValidHttpUrl(val), 'Use a valid http:// or https:// URL.');

export const brandIconSchema = z.object({
  file: z.string().min(1),
  size: z.number().int().positive(),
  purpose: z.string().min(1).default('any'),
});

const brandLogoOverrideSchema = z.object({
  light: z.string().optional().default(''),
  dark: z.string().optional().default(''),
  alt: z.string().optional().default(''),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

export const brandLogoSchema = z.object({
  light: z.string().optional().default(''),
  dark: z.string().optional().default(''),
  alt: z.string().optional().default(''),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  showText: z.boolean().default(true),
  adaptiveDarkBacking: z.enum(LOGO_DARK_BACKING_MODES).optional().default('none'),
  byLocale: z.record(z.string(), brandLogoOverrideSchema).optional().default({}),
});
export type BrandLogoConfig = z.infer<typeof brandLogoSchema>;

export function resolveBrandLogoForLocale(
  logo: BrandLogoConfig | undefined,
  locale: string
) {
  const override = logo?.byLocale?.[locale];
  const hasLocaleLight = Boolean(override?.light?.trim());
  const hasLocaleDark = Boolean(override?.dark?.trim());
  const light = hasLocaleLight ? override!.light!.trim() : (logo?.light?.trim() || '');
  const dark = hasLocaleDark
    ? override!.dark!.trim()
    : hasLocaleLight
      ? ''
      : (logo?.dark?.trim() || '');
  const alt = override?.alt?.trim() || logo?.alt?.trim() || '';
  const width = override?.width ?? logo?.width;
  const height = override?.height ?? logo?.height;
  return {
    light,
    dark,
    alt,
    width,
    height,
    showText: logo?.showText ?? true,
    adaptiveDarkBacking: logo?.adaptiveDarkBacking ?? 'none',
  };
}

export const themeModeSchema = z.enum(THEME_MODES);
export type ThemeMode = z.infer<typeof themeModeSchema>;

export const navbarConfigSchema = z.object({
  /** Initial distance (px) from the top of the page (or below the top banner region when autoBannerOffset is true). */
  initialTopOffset: z
    .number()
    .min(CONFIG_NUMERIC_BOUNDS.navbar.initialTopOffset.min)
    .max(CONFIG_NUMERIC_BOUNDS.navbar.initialTopOffset.max)
    .default(NAVBAR_CONFIG_DEFAULTS.initialTopOffset),
  /** Scroll distance (px) after which the navbar switches to sticky (fixed) positioning. */
  stickyScrollThreshold: z
    .number()
    .min(CONFIG_NUMERIC_BOUNDS.navbar.stickyScrollThreshold.min)
    .max(CONFIG_NUMERIC_BOUNDS.navbar.stickyScrollThreshold.max)
    .default(NAVBAR_CONFIG_DEFAULTS.stickyScrollThreshold),
  /** Distance (px) from the top of the viewport when the navbar is in sticky state. */
  stickyTopOffset: z
    .number()
    .min(CONFIG_NUMERIC_BOUNDS.navbar.stickyTopOffset.min)
    .max(CONFIG_NUMERIC_BOUNDS.navbar.stickyTopOffset.max)
    .default(NAVBAR_CONFIG_DEFAULTS.stickyTopOffset),
  /** Automatically measure top banner(s) height via ResizeObserver so the navbar never overlaps them. */
  autoBannerOffset: z.boolean().default(NAVBAR_CONFIG_DEFAULTS.autoBannerOffset),
  /** Manual top banner height offset (px) applied when autoBannerOffset is false. */
  manualBannerOffset: z
    .number()
    .min(CONFIG_NUMERIC_BOUNDS.navbar.manualBannerOffset.min)
    .max(CONFIG_NUMERIC_BOUNDS.navbar.manualBannerOffset.max)
    .default(NAVBAR_CONFIG_DEFAULTS.manualBannerOffset),
  /** Maximum top-level items rendered directly on the desktop header bar before collapsing extras into "More". */
  maxItems: z
    .number()
    .int()
    .min(CONFIG_NUMERIC_BOUNDS.navbar.maxItems.min)
    .max(CONFIG_NUMERIC_BOUNDS.navbar.maxItems.max)
    .default(NAVBAR_CONFIG_DEFAULTS.maxItems),
});
export type NavbarConfig = z.infer<typeof navbarConfigSchema>;

const topBannerVariantSchema = z.enum(TOP_BANNER_VARIANTS);
export type TopBannerVariant = z.infer<typeof topBannerVariantSchema>;

const topBannerDismissModeSchema = z.enum(TOP_BANNER_DISMISS_MODES);

const localizedStringMapSchema = z.record(z.string(), z.string());

const topBannerScheduleRefinement = (
  val: { startsAt?: string; endsAt?: string },
  ctx: z.RefinementCtx
) => {
  if (val.startsAt && val.endsAt) {
    const startMs = parseScheduleBound(val.startsAt, 'start');
    const endMs = parseScheduleBound(val.endsAt, 'end');
    if (startMs !== null && endMs !== null && endMs < startMs) {
      ctx.addIssue({
        code: 'custom',
        path: ['endsAt'],
        message: 'Banner "endsAt" must not be earlier than "startsAt".',
      });
    }
  }
};

const topBannerItemSchema = z
  .object({
    id: z.string().min(1).default('site-announcement'),
    enabled: z.boolean().default(true),
    showDesktop: z.boolean().default(true),
    showTablet: z.boolean().default(true),
    showMobile: z.boolean().default(true),
    variant: topBannerVariantSchema.default('primary'),
    icon: z.string().optional().default('sparkles'),
    badge: z.string().optional().default(''),
    badgeByLocale: localizedStringMapSchema.optional().default({}),
    message: z.string().optional().default(''),
    messageByLocale: localizedStringMapSchema.optional().default({}),
    ctaLabel: z.string().optional().default(''),
    ctaLabelByLocale: localizedStringMapSchema.optional().default({}),
    ctaHref: z.string().optional().default(''),
    ctaHrefByLocale: localizedStringMapSchema.optional().default({}),
    external: z.boolean().default(false),
    dismissible: z.boolean().default(true),
    dismissMode: topBannerDismissModeSchema.default('session'),
    dismissTtlDays: z
      .number()
      .int()
      .min(CONFIG_NUMERIC_BOUNDS.topBanner.dismissTtlDays.min)
      .max(CONFIG_NUMERIC_BOUNDS.topBanner.dismissTtlDays.max)
      .optional(),
    dismissVersion: z
      .number()
      .int()
      .min(CONFIG_NUMERIC_BOUNDS.topBanner.dismissVersion.min)
      .default(1),
    startsAt: scheduleDateSchema.optional(),
    endsAt: scheduleDateSchema.optional(),
    heightPx: z
      .number()
      .int()
      .min(CONFIG_NUMERIC_BOUNDS.topBanner.heightPx.min)
      .max(CONFIG_NUMERIC_BOUNDS.topBanner.heightPx.max)
      .optional(),
    excludePaths: z.array(z.string()).optional().default([]),
  })
  .superRefine(topBannerScheduleRefinement);
export type TopBannerItemConfig = z.infer<typeof topBannerItemSchema>;

export const topBannerConfigSchema = z
  .object({
    enabled: z.boolean().default(TOP_BANNER_CONFIG_DEFAULTS.enabled),
    showDesktop: z.boolean().default(TOP_BANNER_CONFIG_DEFAULTS.showDesktop),
    showTablet: z.boolean().default(TOP_BANNER_CONFIG_DEFAULTS.showTablet),
    showMobile: z.boolean().default(TOP_BANNER_CONFIG_DEFAULTS.showMobile),
    id: z.string().min(1).default(TOP_BANNER_CONFIG_DEFAULTS.id),
    variant: topBannerVariantSchema.default(TOP_BANNER_CONFIG_DEFAULTS.variant),
    icon: z.string().optional().default(TOP_BANNER_CONFIG_DEFAULTS.icon),
    badge: z.string().optional().default(''),
    badgeByLocale: localizedStringMapSchema.optional().default({}),
    message: z.string().optional().default(''),
    messageByLocale: localizedStringMapSchema.optional().default({}),
    ctaLabel: z.string().optional().default(''),
    ctaLabelByLocale: localizedStringMapSchema.optional().default({}),
    ctaHref: z.string().optional().default(''),
    ctaHrefByLocale: localizedStringMapSchema.optional().default({}),
    external: z.boolean().default(false),
    dismissible: z.boolean().default(true),
    dismissMode: topBannerDismissModeSchema.default(TOP_BANNER_CONFIG_DEFAULTS.dismissMode),
    dismissTtlDays: z
      .number()
      .int()
      .min(CONFIG_NUMERIC_BOUNDS.topBanner.dismissTtlDays.min)
      .max(CONFIG_NUMERIC_BOUNDS.topBanner.dismissTtlDays.max)
      .optional(),
    dismissVersion: z
      .number()
      .int()
      .min(CONFIG_NUMERIC_BOUNDS.topBanner.dismissVersion.min)
      .default(TOP_BANNER_CONFIG_DEFAULTS.dismissVersion),
    startsAt: scheduleDateSchema.optional(),
    endsAt: scheduleDateSchema.optional(),
    heightPx: z
      .number()
      .int()
      .min(CONFIG_NUMERIC_BOUNDS.topBanner.heightPx.min)
      .max(CONFIG_NUMERIC_BOUNDS.topBanner.heightPx.max)
      .optional(),
    excludePaths: z.array(z.string()).optional().default([]),
    items: z.array(topBannerItemSchema).optional().default([]),
  })
  .superRefine(topBannerScheduleRefinement);
export type TopBannerConfig = z.infer<typeof topBannerConfigSchema>;

const quickContactChannelSchema = z.enum(['phone', 'whatsapp', 'telegram']);

export const quickContactConfigSchema = z.object({
  enabled: z.boolean().default(QUICK_CONTACT_CONFIG_DEFAULTS.enabled),
  mobileOnly: z.boolean().default(QUICK_CONTACT_CONFIG_DEFAULTS.mobileOnly),
  channels: z
    .array(quickContactChannelSchema)
    .default(QUICK_CONTACT_CONFIG_DEFAULTS.channels),
});
export type QuickContactConfig = z.infer<typeof quickContactConfigSchema>;

export const motionConfigSchema = z.object({
  /** Global pre-reveal delay (ms) before ChronoTrig reveal animations begin. */
  revealDelayMs: z
    .number()
    .min(CONFIG_NUMERIC_BOUNDS.motion.revealDelayMs.min)
    .max(CONFIG_NUMERIC_BOUNDS.motion.revealDelayMs.max)
    .default(MOTION_CONFIG_DEFAULTS.revealDelayMs),
  /** Duration (ms) of standard ChronoTrig reveal entrance animations. */
  revealDurationMs: z
    .number()
    .min(CONFIG_NUMERIC_BOUNDS.motion.revealDurationMs.min)
    .max(CONFIG_NUMERIC_BOUNDS.motion.revealDurationMs.max)
    .default(MOTION_CONFIG_DEFAULTS.revealDurationMs),
  /** Slide travel distance (px) for standard vertical and directional reveals. */
  revealDistancePx: z
    .number()
    .min(CONFIG_NUMERIC_BOUNDS.motion.revealDistancePx.min)
    .max(CONFIG_NUMERIC_BOUNDS.motion.revealDistancePx.max)
    .default(MOTION_CONFIG_DEFAULTS.revealDistancePx),
  /** Subtle slide travel distance (px) for `.fadeInUpSm` and `.blurIn` reveals. */
  revealSmallDistancePx: z
    .number()
    .min(CONFIG_NUMERIC_BOUNDS.motion.revealSmallDistancePx.min)
    .max(CONFIG_NUMERIC_BOUNDS.motion.revealSmallDistancePx.max)
    .default(MOTION_CONFIG_DEFAULTS.revealSmallDistancePx),
  /** CSS easing curve used by ChronoTrig entrance animations (`--trig-ease`). */
  revealEasing: z
    .string()
    .trim()
    .min(1)
    .regex(CSS_TIMING_FN_RE, 'Use a valid CSS timing function without semicolons or braces.')
    .default(MOTION_CONFIG_DEFAULTS.revealEasing),
  /** Default delay step (ms) between `[data-trig-stagger]` children when not overridden per container. */
  staggerStepMs: z
    .number()
    .min(CONFIG_NUMERIC_BOUNDS.motion.staggerStepMs.min)
    .max(CONFIG_NUMERIC_BOUNDS.motion.staggerStepMs.max)
    .default(MOTION_CONFIG_DEFAULTS.staggerStepMs),
  /** Default stagger mode (`linear` | `wave` | `center` | `reverse`) applied when not overridden per container. */
  staggerMode: z.enum(STAGGER_MODES).default(MOTION_CONFIG_DEFAULTS.staggerMode),
  /** Default IntersectionObserver rootMargin applied to ChronoTrig triggers. */
  rootMargin: z.string().trim().min(1).default(MOTION_CONFIG_DEFAULTS.rootMargin),
  /** ChronoTrig behavior on mobile/tablet viewports. */
  mobileBehavior: z
    .enum(['lightweight', 'disable', 'full'])
    .default(MOTION_CONFIG_DEFAULTS.mobileBehavior),
  /** Enables animations and viewport reveals on desktop viewports (>= 1024px). */
  animationsDesktop: z.boolean().default(MOTION_CONFIG_DEFAULTS.animationsDesktop),
  /** Enables animations and viewport reveals on tablet viewports (768px–1023px). */
  animationsTablet: z.boolean().default(MOTION_CONFIG_DEFAULTS.animationsTablet),
  /** Enables animations and viewport reveals on mobile viewports (< 768px). */
  animationsMobile: z.boolean().default(MOTION_CONFIG_DEFAULTS.animationsMobile),
  /** Enables Lenis smooth scrolling (when false, native scroll is preserved). */
  smoothScroll: z.boolean().default(MOTION_CONFIG_DEFAULTS.smoothScroll),
  /** Enables Lenis smooth scrolling on desktop viewports (>= 1024px) when smoothScroll is enabled. */
  smoothScrollDesktop: z.boolean().default(MOTION_CONFIG_DEFAULTS.smoothScrollDesktop),
  /** Enables Lenis smooth scrolling on tablet viewports (768px–1023px) when smoothScroll is enabled. */
  smoothScrollTablet: z.boolean().default(MOTION_CONFIG_DEFAULTS.smoothScrollTablet),
  /** Enables Lenis smooth scrolling on mobile viewports (< 768px) when smoothScroll is enabled. */
  smoothScrollMobile: z.boolean().default(MOTION_CONFIG_DEFAULTS.smoothScrollMobile),
  /** Lenis wheel interpolation factor (`0.02`–`1`). */
  smoothScrollLerp: z
    .number()
    .min(CONFIG_NUMERIC_BOUNDS.motion.smoothScrollLerp.min)
    .max(CONFIG_NUMERIC_BOUNDS.motion.smoothScrollLerp.max)
    .default(MOTION_CONFIG_DEFAULTS.smoothScrollLerp),
});
export type MotionConfig = z.infer<typeof motionConfigSchema>;

const uiNavigationPageSchema = z.object({
  group: z.string().min(1),
  icon: z.string().min(1).optional(),
  label: z.string().optional(),
  labels: localizedStringMapSchema.optional(),
});

const uiNavigationFooterItemSchema = z
  .object({
    label: z.string().optional(),
    labels: localizedStringMapSchema.optional(),
    group: z.string().min(1).optional(),
    contentType: z.string().min(1).optional(),
    href: z.string().min(1).optional(),
    external: z.boolean().optional().default(false),
    icon: z.string().min(1).optional(),
  })
  .superRefine((item, ctx) => {
    if (!item.group && !item.contentType && !item.href) {
      ctx.addIssue({
        code: 'custom',
        message: 'Footer navigation item must specify "group", "contentType", or "href".',
      });
    }
  });

const uiNavigationFooterColumnSchema = z.object({
  key: z.string().min(1),
  title: z.string().optional(),
  titles: localizedStringMapSchema.optional(),
  items: z.array(uiNavigationFooterItemSchema).optional(),
});

const navDisplayModeSchema = z.enum(['dropdown', 'list']);
export type NavDisplayMode = z.infer<typeof navDisplayModeSchema>;

const navItemChildrenDisplaySchema = z.enum(['inherit', 'dropdown', 'list']);
export type NavItemChildrenDisplay = z.infer<typeof navItemChildrenDisplaySchema>;

export interface UiNavigationMenuItem {
  id?: string;
  key?: string;
  group?: string;
  contentType?: string;
  href?: string;
  external?: boolean;
  icon?: string;
  label?: string;
  labels?: Record<string, string>;
  childrenDisplay?: NavItemChildrenDisplay;
  children?: UiNavigationMenuItem[];
}

function isUnsafeNavigationHref(raw: string): boolean {
  const normalized = raw.trim().replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  return (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('data:')
  );
}

const uiNavigationMenuItemSchema: z.ZodType<UiNavigationMenuItem> = z.lazy(() =>
  z
    .object({
      id: z.string().trim().min(1).optional(),
      key: z.string().trim().min(1).optional(),
      group: z.string().trim().min(1).optional(),
      contentType: z.string().trim().min(1).optional(),
      href: z.string().trim().min(1).optional(),
      external: z.boolean().optional().default(false),
      icon: z.string().trim().min(1).optional(),
      label: z.string().optional(),
      labels: localizedStringMapSchema.optional(),
      childrenDisplay: navItemChildrenDisplaySchema.optional().default('inherit'),
      children: z.array(uiNavigationMenuItemSchema).optional(),
    })
    .superRefine((item, ctx) => {
      const hasChildren = Array.isArray(item.children) && item.children.length > 0;
      if (!item.group && !item.contentType && !item.href && !hasChildren) {
        ctx.addIssue({
          code: 'custom',
          message:
            'Menu item must specify "group", "contentType", "href", or at least one child item.',
        });
      }
      if (item.href && isUnsafeNavigationHref(item.href)) {
        ctx.addIssue({
          code: 'custom',
          path: ['href'],
          message: 'Menu item href uses a disallowed URL scheme.',
        });
      }
    })
);

const uiNavigationMenuSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .regex(SAFE_MENU_ID_RE, 'Menu ID must use ASCII letters, digits, "_" or "-".'),
  title: z.string().optional(),
  titles: localizedStringMapSchema.optional(),
  displayMode: navDisplayModeSchema.optional().default('dropdown'),
  items: z.array(uiNavigationMenuItemSchema).default([]),
});
export type UiNavigationMenu = z.infer<typeof uiNavigationMenuSchema>;

const uiNavigationFooterSlotEntrySchema = z.union([
  z.string().trim().min(1),
  z.object({
    id: z.string().trim().min(1),
    displayMode: navItemChildrenDisplaySchema.optional().default('inherit'),
  }),
]);

const uiNavigationSlotsSchema = z.object({
  header: z.string().trim().min(1).optional(),
  headerDisplayMode: navItemChildrenDisplaySchema.optional(),
  drawer: z.string().trim().min(1).optional(),
  drawerDisplayMode: navItemChildrenDisplaySchema.optional(),
  footer: z.array(uiNavigationFooterSlotEntrySchema).optional(),
  footerMode: z.enum(['append', 'replace']).optional().default('append'),
  footerDisplayMode: navItemChildrenDisplaySchema.optional(),
  legal: z.string().trim().min(1).optional(),
});

export const uiNavigationSchema = z
  .object({
    pages: z.array(uiNavigationPageSchema).optional(),
    footerColumns: z.array(uiNavigationFooterColumnSchema).optional(),
    menus: z.array(uiNavigationMenuSchema).optional(),
    slots: uiNavigationSlotsSchema.optional(),
  })
  .superRefine((nav, ctx) => {
    if (!nav.menus) return;
    const seen = new Set<string>();
    nav.menus.forEach((menu, index) => {
      if (seen.has(menu.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['menus', index, 'id'],
          message: `Duplicate navigation menu id "${menu.id}".`,
        });
      }
      seen.add(menu.id);
    });
  });
export type UiNavigationConfig = z.infer<typeof uiNavigationSchema>;

export const uiConfigSchema = z.object({
  /**
   * Content group the header and drawer CTA (the "Get Started" button) links
   * to. It is a page group name, so the CTA hides itself automatically when
   * that page is unpublished, and any published page can become its target.
   */
  ctaPage: z.string().min(1).default('pricing'),
  headerVariant: z.enum(HEADER_VARIANTS).default(UI_CONFIG_DEFAULTS.headerVariant),
  surfaceStyle: z.enum(SURFACE_STYLES).default(UI_CONFIG_DEFAULTS.surfaceStyle),
  motionPreset: z.enum(MOTION_PRESET_KEYS).default(UI_CONFIG_DEFAULTS.motionPreset),
  showSearch: z.boolean().default(true),
  showThemeToggle: z.boolean().default(true),
  showLanguageSwitcher: z.boolean().default(true),
  languageSwitcherOrder: z.array(z.string().trim().min(1)).optional().default([]),
  showTopLoadingBar: z.boolean().default(true),
  stickyHeader: z.boolean().default(true),
  navbar: navbarConfigSchema.default(NAVBAR_CONFIG_DEFAULTS),
  topBanner: topBannerConfigSchema.default(TOP_BANNER_CONFIG_DEFAULTS),
  quickContact: quickContactConfigSchema.default(QUICK_CONTACT_CONFIG_DEFAULTS),
  motion: motionConfigSchema.default(MOTION_CONFIG_DEFAULTS),
  navigation: uiNavigationSchema.optional(),
  homeSections: z.array(pageSectionItemSchema).optional(),
});
export type UiConfig = z.infer<typeof uiConfigSchema>;

export const blogConfigSchema = z.object({
  postsPerPage: z.number().int().positive(),
  showReadingTime: z.boolean().default(true),
  showTableOfContents: z.boolean().default(true),
  showRelatedPosts: z.boolean().default(true),
});
export type BlogConfig = z.infer<typeof blogConfigSchema>;

const collectionFieldTypeSchema = z.enum([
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

const collectionFilterModeSchema = z.enum(['single', 'multi', 'select', 'toggle', 'range']);

const collectionFilterSchema = z.object({
  enabled: z.boolean().default(true),
  mode: collectionFilterModeSchema,
  param: z
    .string()
    .trim()
    .min(1)
    .regex(FILTER_PARAM_RE, 'Filter query param must use ASCII letters, digits, "_" or "-".')
    .optional(),
  label: z.string().optional(),
  labels: localizedStringMapSchema.optional(),
  allLabel: localizedStringMapSchema.optional(),
  sort: z.enum(['alpha', 'count', 'config']).default('alpha'),
});

export const collectionFieldSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .regex(SAFE_FIELD_NAME_RE, 'Field name must be a valid frontmatter identifier.'),
    type: collectionFieldTypeSchema,
    required: z.boolean().default(false),
    default: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional(),
    options: z.array(z.string().min(1)).optional(),
    optionLabels: z.record(z.string(), localizedStringMapSchema).optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    label: z.string().optional(),
    labels: localizedStringMapSchema.optional(),
    searchable: z.boolean().optional(),
    showOnCard: z.union([z.boolean(), z.enum(['badge', 'meta', 'subtitle'])]).optional(),
    showOnEntry: z.boolean().optional(),
    group: z.string().trim().min(1).optional(),
    groupLabels: localizedStringMapSchema.optional(),
    icon: z.string().trim().min(1).optional(),
    highlight: z.boolean().optional(),
    cms: z.boolean().default(true),
    filter: collectionFilterSchema.optional(),
  })
  .superRefine((field, ctx) => {
    if (field.type === 'enum' && (!field.options || field.options.length === 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: `Enum field "${field.name}" must define at least one option.`,
      });
    }
  });

const collectionSearchSchema = z.object({
  enabled: z.boolean().default(true),
  placeholder: localizedStringMapSchema.optional(),
  fields: z.array(z.string().min(1)).optional(),
});

const collectionCardSchema = z.object({
  layout: z.enum(['grid', 'gallery', 'compact']).default('grid'),
  aspectRatio: z.enum(['video', 'square', 'portrait', 'auto']).default('video'),
  badgeField: z.string().min(1).optional(),
  badgeLimit: z
    .number()
    .int()
    .min(CONFIG_NUMERIC_BOUNDS.contentCard.badgeLimit.min)
    .max(CONFIG_NUMERIC_BOUNDS.contentCard.badgeLimit.max)
    .default(3),
  metaFields: z.array(z.string().min(1)).optional(),
});

const heroImagePathSchema = z
  .string()
  .trim()
  .min(1)
  .refine(
    (val) => isValidSocialImagePath(val) || /^https?:\/\//i.test(val),
    'Hero image must start with "src/assets/", "/", or "http(s)://".'
  );

const heroViewConfigSchema = z.object({
  mode: z.enum(COLLECTION_HERO_MODES).optional(),
  background: z.enum(HERO_BACKGROUNDS).optional(),
  backdrop: z.enum(BACKDROP_VARIANTS).optional(),
  surface: z.enum(HERO_SURFACES).optional(),
  overlay: z.enum(HERO_OVERLAYS).optional(),
  image: heroImagePathSchema.optional(),
  icon: z.string().trim().min(1).optional(),
});

const collectionHeroConfigSchema = z.object({
  index: heroViewConfigSchema.optional(),
  entry: heroViewConfigSchema.optional(),
});

/**
 * One content type (a content collection plus the routes it owns).
 *
 * `base` is the route segment the type lives under and doubles as the URL of
 * its index. `pages` is the page system itself and always owns the root, so its
 * base stays empty.
 */
export const contentTypeSchema = z
  .object({
    enabled: z.boolean().default(true),
    base: z.string().default(''),
    index: z.boolean().default(true),
    paginated: z.boolean().default(false),
    feed: z.boolean().default(false),
    nav: z.boolean().default(true),
    schemaDriven: z.boolean().optional(),
    icon: z.string().min(1).optional(),
    labels: localizedStringMapSchema.optional(),
    descriptions: localizedStringMapSchema.optional(),
    hero: collectionHeroConfigSchema.optional(),
    sortBy: z.string().min(1).optional(),
    sortOrder: z.enum(['asc', 'desc']).optional(),
    perPage: z.number().int().positive().optional(),
    search: collectionSearchSchema.optional(),
    card: collectionCardSchema.optional(),
    fields: z.array(collectionFieldSchema).optional(),
  })
  .superRefine((cfg, ctx) => {
    if (!cfg.fields) return;
    const seenParams = new Set<string>();
    cfg.fields.forEach((field, index) => {
      if (!field.filter || field.filter.enabled === false) return;
      const param =
        field.filter.param?.trim() ||
        (field.name === 'categories' ? 'category' : field.name === 'tags' ? 'tag' : field.name);
      if (seenParams.has(param)) {
        ctx.addIssue({
          code: 'custom',
          path: ['fields', index, 'filter', 'param'],
          message: `Duplicate filter query param "${param}" in collection fields.`,
        });
      }
      seenParams.add(param);
    });
  });

const contentConfigSchema = z.object({
  types: z.record(z.string(), contentTypeSchema).default({}),
});

export const cookieConfigSchema = z.object({
  enabled: z.boolean().default(true),
  consentVersion: z
    .number()
    .int()
    .min(CONFIG_NUMERIC_BOUNDS.cookies.consentVersion.min)
    .default(1),
  storageKey: z
    .string()
    .min(1)
    .regex(
      COOKIE_KEY_RE,
      'Storage key must contain only ASCII letters, digits, hyphens, or underscores.'
    )
    .default('cookie_consent'),
  expirationDays: z
    .number()
    .int()
    .min(CONFIG_NUMERIC_BOUNDS.cookies.expirationDays.min)
    .max(CONFIG_NUMERIC_BOUNDS.cookies.expirationDays.max)
    .default(180),
});
export type CookieConfig = z.infer<typeof cookieConfigSchema>;

export const socialConfigSchema = z.object({
  github: z.string().optional().default(''),
  twitter: z.string().optional().default(''),
  linkedin: z.string().optional().default(''),
  instagram: z.string().optional().default(''),
  telegram: z.string().optional().default(''),
});
export type SocialConfig = z.infer<typeof socialConfigSchema>;

export const businessConfigSchema = z.object({
  type: z.enum(BUSINESS_TYPES).default('Organization'),
  legalName: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  whatsapp: z.string().optional().default(''),
  telegram: z.string().optional().default(''),
  address: z.string().optional().default(''),
  city: z.string().optional().default(''),
  country: z.string().optional().default(''),
  workingHours: z.string().optional().default(''),
  mapEmbedUrl: optionalHttpUrlSchema.optional().default(''),
  geo: z
    .object({
      lat: z
        .number()
        .min(CONFIG_NUMERIC_BOUNDS.businessGeo.lat.min)
        .max(CONFIG_NUMERIC_BOUNDS.businessGeo.lat.max),
      lng: z
        .number()
        .min(CONFIG_NUMERIC_BOUNDS.businessGeo.lng.min)
        .max(CONFIG_NUMERIC_BOUNDS.businessGeo.lng.max),
    })
    .optional(),
});
export type BusinessConfig = z.infer<typeof businessConfigSchema>;

export const analyticsConfigSchema = z
  .object({
    ga4Id: z
      .union([
        z.literal(''),
        z
          .string()
          .trim()
          .regex(GA4_ID_RE, 'Use a valid GA4 Measurement ID such as "G-XXXXXXXXXX".'),
      ])
      .optional()
      .default(ANALYTICS_CONFIG_DEFAULTS.ga4Id),
    gtmId: z
      .union([
        z.literal(''),
        z
          .string()
          .trim()
          .regex(GTM_ID_RE, 'Use a valid Google Tag Manager ID such as "GTM-XXXXXXX".'),
      ])
      .optional()
      .default(ANALYTICS_CONFIG_DEFAULTS.gtmId),
    plausibleDomain: z
      .union([
        z.literal(''),
        z
          .string()
          .trim()
          .min(1)
          .regex(HOSTNAME_RE, 'Use a hostname such as "example.com".'),
      ])
      .optional()
      .default(ANALYTICS_CONFIG_DEFAULTS.plausibleDomain),
    plausibleSrc: httpUrlSchema.optional().default(ANALYTICS_CONFIG_DEFAULTS.plausibleSrc),
    umamiWebsiteId: z
      .union([z.literal(''), z.uuid('Use a valid Umami website UUID.')])
      .optional()
      .default(ANALYTICS_CONFIG_DEFAULTS.umamiWebsiteId),
    umamiSrc: optionalHttpUrlSchema.optional().default(ANALYTICS_CONFIG_DEFAULTS.umamiSrc),
    clarityId: z
      .union([
        z.literal(''),
        z
          .string()
          .trim()
          .regex(CLARITY_ID_RE, 'Use a valid Microsoft Clarity project ID.'),
      ])
      .optional()
      .default(ANALYTICS_CONFIG_DEFAULTS.clarityId),
    consentMode: z.boolean().optional().default(ANALYTICS_CONFIG_DEFAULTS.consentMode),
    requireConsent: z.boolean().optional().default(ANALYTICS_CONFIG_DEFAULTS.requireConsent),
    allowCookielessWithoutBanner: z
      .boolean()
      .optional()
      .default(ANALYTICS_CONFIG_DEFAULTS.allowCookielessWithoutBanner),
  })
  .superRefine((val, ctx) => {
    if (val.umamiWebsiteId && !val.umamiSrc) {
      ctx.addIssue({
        code: 'custom',
        path: ['umamiSrc'],
        message: 'Provide "analytics.umamiSrc" when "analytics.umamiWebsiteId" is configured.',
      });
    }
  });
export type AnalyticsConfig = z.infer<typeof analyticsConfigSchema>;

const redirectRuleSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  status: z.union([z.literal(301), z.literal(302)]).default(301),
});

export const redirectsConfigSchema = z.array(redirectRuleSchema).superRefine((rules, ctx) => {
  const errors = validateRedirects(rules);
  for (const msg of errors) {
    ctx.addIssue({
      code: 'custom',
      message: msg,
    });
  }
});

const formProviderSchema = z.enum(API_PROVIDERS);

export const apiEndpointsSchema = z
  .object({
    contact: z.string().default(API_CONFIG_DEFAULTS.endpoints.contact),
    newsletter: z.string().optional(),
  })
  .catchall(z.string());

export const apiRedirectsSchema = z
  .object({
    contact: z.string().optional().default(API_CONFIG_DEFAULTS.redirects.contact),
    newsletter: z.string().optional().default(API_CONFIG_DEFAULTS.redirects.newsletter),
  })
  .catchall(z.string());

const contactTopicSchema = z.object({
  value: z.string().min(1),
  label: z.string().optional(),
  labels: z.record(z.string(), z.string()).optional(),
});

export const apiConfigSchema = z.object({
  provider: formProviderSchema.default(API_CONFIG_DEFAULTS.provider),
  baseUrl: z.string().default(API_CONFIG_DEFAULTS.baseUrl),
  accessKey: z.string().optional().default(API_CONFIG_DEFAULTS.accessKey),
  turnstileSiteKey: z.string().optional().default(API_CONFIG_DEFAULTS.turnstileSiteKey),
  timeoutMs: z
    .number()
    .int()
    .min(CONFIG_NUMERIC_BOUNDS.api.timeoutMs.min)
    .max(CONFIG_NUMERIC_BOUNDS.api.timeoutMs.max)
    .default(API_CONFIG_DEFAULTS.timeoutMs),
  endpoints: apiEndpointsSchema.default(API_CONFIG_DEFAULTS.endpoints),
  redirects: apiRedirectsSchema.optional().default(API_CONFIG_DEFAULTS.redirects),
  requirePrivacyConsent: z
    .boolean()
    .optional()
    .default(API_CONFIG_DEFAULTS.requirePrivacyConsent),
  topics: z.array(contactTopicSchema).optional(),
});
export type ApiConfig = z.infer<typeof apiConfigSchema>;

export const defaultUiConfig: UiConfig = UI_CONFIG_DEFAULTS;

export const defaultSocialConfig: SocialConfig = SOCIAL_CONFIG_DEFAULTS;

export const defaultBusinessConfig: BusinessConfig = BUSINESS_CONFIG_DEFAULTS;

export const defaultAnalyticsConfig: AnalyticsConfig = ANALYTICS_CONFIG_DEFAULTS;

export const defaultApiConfig: ApiConfig = API_CONFIG_DEFAULTS;

export const authorProfileSchema = z.object({
  name: z.string().min(1),
  url: z.string().optional().default(''),
  jobTitle: z.string().optional().default(''),
  description: z.string().optional().default(''),
  image: z.string().optional().default(''),
  sameAs: z.array(z.string()).optional().default([]),
});
export type AuthorProfile = z.infer<typeof authorProfileSchema>;

export const appConfigSchema = z.object({
  site: z.object({
    name: z.string().min(1),
    localizedNames: localizedStringMapSchema.optional().default({}),
    shortName: z.string().min(1),
    description: z.string().min(1),
    author: z.string().optional().default('Astro Starter Team'),
    authors: z.record(z.string(), authorProfileSchema).optional().default({}),
    /**
     * Public contact address. It is the destination of the contact form's
     * mailto fallback when `api.baseUrl` (or `PUBLIC_CONTACT_API_URL`) is not
     * configured, so a visitor never reads a developer instruction. Empty means
     * "no address yet": the form then states that inquiries are unavailable.
     */
    contactEmail: z.union([z.literal(''), z.email()]).optional().default(''),
    robotsPolicy: z.enum(VALID_ROBOTS_POLICIES).optional().default('index'),
    socialImage: z.object({
      path: z
        .string()
        .trim()
        .refine(
          isValidSocialImagePath,
          'socialImage.path must start with "/" or "src/assets/".'
        ),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    }),
  }),
  brand: z.object({
    defaultTheme: themeModeSchema.default('system'),
    preset: z.enum(BRAND_PRESET_KEYS).optional(),
    primaryColor: hexColor.optional(),
    accentColor: hexColor.optional(),
    strictBrandColor: z.boolean().default(false),
    radiusPreset: z.enum(RADIUS_PRESET_KEYS).default('pill'),
    surfaces: brandSurfacesSchema.optional(),
    fontPreset: z.enum(FONT_PRESET_KEYS).default('system'),
    rtlFontPreset: z.enum(RTL_FONT_PRESET_KEYS).default('vazirmatn'),
    ogFontPath: z.string().trim().optional(),
    ogRtlFontPath: z.string().trim().optional(),
    socialCardMode: z.enum(SOCIAL_CARD_MODES).default('branded'),
    logo: brandLogoSchema.optional(),
    themeColor: hexColor,
    darkThemeColor: hexColor.optional(),
    backgroundColor: hexColor,
    appleTouchIcon: z
      .union([
        z.string().trim().min(1),
        z.object({
          file: z.string().min(1),
          size: z.number().int().positive(),
        }),
      ])
      .transform((val) => (typeof val === 'string' ? { file: val.trim(), size: 180 } : val)),
    icons: z.array(brandIconSchema).min(1),
  }),
  ui: uiConfigSchema.default(defaultUiConfig),
  blog: blogConfigSchema,
  content: contentConfigSchema.default({ types: {} }),
  cookies: cookieConfigSchema.default(COOKIE_CONFIG_DEFAULTS),
  social: socialConfigSchema.default(defaultSocialConfig),
  business: businessConfigSchema.default(defaultBusinessConfig),
  analytics: analyticsConfigSchema.default(defaultAnalyticsConfig),
  redirects: redirectsConfigSchema.default(REDIRECTS_CONFIG_DEFAULTS),
  api: apiConfigSchema.default(defaultApiConfig),
  server: z.object({
    host: z.string().min(1),
    port: z
      .number()
      .int()
      .min(CONFIG_NUMERIC_BOUNDS.server.port.min)
      .max(CONFIG_NUMERIC_BOUNDS.server.port.max),
  }),
});

const mergedRawBase = mergeLayeredConfig(
  rawConfig as Record<string, unknown>,
  clientConfig as Record<string, unknown>,
  cmsConfig as Record<string, unknown>
);
const mergedRawConfig = {
  ...mergedRawBase,
  ui: {
    ...(typeof mergedRawBase.ui === 'object' && mergedRawBase.ui ? mergedRawBase.ui : {}),
    motion: resolveEffectiveMotionFromLayers(
      rawConfig as Record<string, unknown>,
      clientConfig as Record<string, unknown>,
      cmsConfig as Record<string, unknown>
    ),
  },
};

export const appConfig = appConfigSchema.parse(mergedRawConfig);

const siteConfigSchema = z.object({
  url: z.url(),
  name: z.string().min(1),
  localizedNames: localizedStringMapSchema.optional().default({}),
  shortName: z.string().min(1),
  description: z.string().min(1),
  author: z.string(),
  authors: z.record(z.string(), authorProfileSchema),
  contactEmail: z.string(),
  robotsPolicy: z.enum(VALID_ROBOTS_POLICIES).default('index'),
  defaultTheme: themeModeSchema,
  preset: z.enum(BRAND_PRESET_KEYS).optional(),
  primaryColor: hexColor.optional(),
  accentColor: hexColor.optional(),
  strictBrandColor: z.boolean().default(false),
  radiusPreset: z.enum(RADIUS_PRESET_KEYS).default('pill'),
  surfaces: brandSurfacesSchema.optional(),
  fontPreset: z.enum(FONT_PRESET_KEYS),
  rtlFontPreset: z.enum(RTL_FONT_PRESET_KEYS),
  ogFontPath: z.string().optional(),
  ogRtlFontPath: z.string().optional(),
  socialCardMode: z.enum(SOCIAL_CARD_MODES),
  logo: brandLogoSchema.optional(),
  themeColor: hexColor,
  darkThemeColor: hexColor,
  backgroundColor: hexColor,
  ogImage: z
    .string()
    .trim()
    .refine(
      isValidSocialImagePath,
      'ogImage must start with "/" or "src/assets/".'
    ),
  ogImageWidth: z.number().int().positive(),
  ogImageHeight: z.number().int().positive(),
  appleTouchIcon: z.string().min(1),
  icons: z.array(brandIconSchema).min(1),
  ui: uiConfigSchema,
  blog: blogConfigSchema,
  cookies: cookieConfigSchema,
  social: socialConfigSchema,
  business: businessConfigSchema,
  analytics: analyticsConfigSchema,
  redirects: redirectsConfigSchema,
  api: apiConfigSchema,
});

export const siteConfig = siteConfigSchema.parse({
  // Astro injects `site` from astro.config.mjs into import.meta.env.SITE.
  // The fallback uses the same dev server port as astro.config.mjs, because
  // both read it from app.config.json.
  url: import.meta.env.SITE || `http://localhost:${appConfig.server.port}`,
  name: appConfig.site.name,
  localizedNames: appConfig.site.localizedNames,
  shortName: appConfig.site.shortName,
  description: appConfig.site.description,
  author: appConfig.site.author,
  authors: appConfig.site.authors,
  contactEmail: appConfig.site.contactEmail,
  robotsPolicy: appConfig.site.robotsPolicy,
  defaultTheme: appConfig.brand.defaultTheme,
  preset: appConfig.brand.preset,
  primaryColor: appConfig.brand.primaryColor,
  accentColor: appConfig.brand.accentColor,
  strictBrandColor: appConfig.brand.strictBrandColor,
  radiusPreset: appConfig.brand.radiusPreset,
  ...(appConfig.brand.surfaces ? { surfaces: appConfig.brand.surfaces } : {}),
  fontPreset: appConfig.brand.fontPreset,
  rtlFontPreset: appConfig.brand.rtlFontPreset,
  ...(appConfig.brand.ogFontPath ? { ogFontPath: appConfig.brand.ogFontPath } : {}),
  ...(appConfig.brand.ogRtlFontPath ? { ogRtlFontPath: appConfig.brand.ogRtlFontPath } : {}),
  socialCardMode: appConfig.brand.socialCardMode,
  ...(appConfig.brand.logo ? { logo: appConfig.brand.logo } : {}),
  /** Browser chrome colour; mirrors `--color-primary` in `src/styles/global.css`. */
  themeColor: appConfig.brand.themeColor,
  /** Browser chrome colour in dark mode; mirrors dark `--color-bg`. */
  darkThemeColor: appConfig.brand.darkThemeColor ?? '#0f172a',
  /** Splash/background colour of an installed app; mirrors `--color-bg`. */
  backgroundColor: appConfig.brand.backgroundColor,
  ogImage: appConfig.site.socialImage.path,
  ogImageWidth: appConfig.site.socialImage.width,
  ogImageHeight: appConfig.site.socialImage.height,
  appleTouchIcon: appConfig.brand.appleTouchIcon.file,
  icons: appConfig.brand.icons,
  ui: appConfig.ui,
  blog: appConfig.blog,
  cookies: appConfig.cookies,
  social: appConfig.social,
  business: appConfig.business,
  analytics: appConfig.analytics,
  redirects: appConfig.redirects,
  api: applyPublicApiEnvOverrides(
    appConfig.api,
    import.meta.env as Record<string, unknown>,
    API_PROVIDERS
  ),
});

/** How many posts one blog index page holds. */
export const POSTS_PER_PAGE = appConfig.blog.postsPerPage;

/** Direct export for UI feature toggles. */
export const UI_CONFIG = siteConfig.ui;

/** Direct export for blog presentation toggles. */
export const BLOG_CONFIG = siteConfig.blog;

/**
 * Declared content types, keyed by collection name.
 *
 * `src/libs/content/types.ts` turns this into the typed registry the router,
 * navigation, sitemap and CLI share.
 */
export const CONTENT_CONFIG = appConfig.content;

/** Direct export for TDDDG § 25 / DSGVO cookie consent configuration. */
export const COOKIE_CONFIG = siteConfig.cookies;

/** Direct export for external social links. */
export const SOCIAL_CONFIG = siteConfig.social;

/** Direct export for corporate/business metadata & contact details. */
export const BUSINESS_CONFIG = siteConfig.business;

/** Direct export for consent-gated analytics providers. */
export const ANALYTICS_CONFIG = siteConfig.analytics;

/** Direct export for config-driven URL redirects. */
export const REDIRECTS_CONFIG = siteConfig.redirects;

/** Direct export for external headless/microservice API endpoints. */
export const API_CONFIG = siteConfig.api;

/** Id of the hero's `<h1>`, used by `aria-labelledby` on the hero region. */
export const HERO_TITLE_ID = 'page-hero-title';

/**
 * Background used by the hero when a page has no featured image of its own.
 *
 * The photograph is imported straight from `src/assets/`, so Astro hands it
 * over as image metadata: its real dimensions, a hashed URL and the renditions
 * it can optimize. Nothing has to be looked up by path, and no size table has
 * to be kept in sync with the file on disk.
 */
export const DEFAULT_HERO_IMAGE = heroPhoto;

/**
 * Turns a site-relative path into the absolute URL crawlers and feeds need.
 *
 * Canonical links, hreflang, Open Graph images, the sitemap, the feed and the
 * robots file all resolve against `siteConfig.url`, so none of them can drift to
 * a different origin.
 */
export function absoluteUrl(pathname: string): string {
  return new URL(pathname, siteConfig.url).href;
}
