import type { Locale } from '@/i18n/locales';
import { localizeHref } from '@/i18n/paths';
import { resolveConfiguredFormEndpoint, resolvePostSubmitRedirect } from '@/libs/api/client';
import { API_CONFIG, siteConfig } from '@/libs/config/app';
import * as m from '@/paraglide/messages';

/**
 * SSR-only helpers for `.astro` form/hero frontmatter.
 * Never import this file from client `<script>` blocks (it pulls `API_CONFIG` & Paraglide).
 */
export function resolveLocalizedPostSubmitRedirect(
  rawTarget: string | undefined,
  locale: Locale
): string {
  const safe = resolvePostSubmitRedirect(rawTarget);
  if (!safe) return '';
  return safe.startsWith('/') ? localizeHref(safe, locale) : safe;
}

export interface NewsletterFormRuntime {
  effectiveEndpoint: string;
  isConfigured: boolean;
  turnstileSiteKey: string;
  resolvedRedirectTo: string;
  emailHref: string | null;
  copy: {
    emailLabel: string;
    emailPlaceholder: string;
    submit: string;
    submitting: string;
    successTitle: string;
    successDesc: string;
    previewSuccessDesc: string;
    errValidation: string;
    errTurnstile: string;
    errTimeout: string;
    errHttp: string;
    errNetwork: string;
    errUnconfigured: string;
    fallbackDesc: string;
    fallbackCta: string;
    unavailableDesc: string;
    devNotice: string;
  };
}

export function resolveNewsletterFormRuntime(options: {
  locale: Locale;
  variant?: 'banner' | 'hero';
  baseUrl?: string;
  endpoint?: string;
  redirectTo?: string;
  placeholder?: string;
  submitLabel?: string;
}): NewsletterFormRuntime {
  const { locale, variant = 'banner', baseUrl, endpoint, redirectTo, placeholder, submitLabel } = options;
  const rawEndpoint = endpoint?.trim() ?? '';
  const effectiveEndpoint = rawEndpoint || API_CONFIG.endpoints.newsletter || '';
  const resolvedEndpoint = resolveConfiguredFormEndpoint(API_CONFIG, 'newsletter', {
    ...(baseUrl !== undefined ? { baseUrl } : {}),
    ...(rawEndpoint ? { endpoint: rawEndpoint } : {}),
  });
  const isConfigured = resolvedEndpoint !== null;
  const isHero = variant === 'hero';

  return {
    effectiveEndpoint,
    isConfigured,
    turnstileSiteKey: isConfigured ? API_CONFIG.turnstileSiteKey.trim() : '',
    resolvedRedirectTo: resolveLocalizedPostSubmitRedirect(
      redirectTo ?? API_CONFIG.redirects?.newsletter,
      locale
    ),
    emailHref: siteConfig.contactEmail ? `mailto:${siteConfig.contactEmail}` : null,
    copy: {
      emailLabel: isHero
        ? m.block_hero_sub_email_label({}, { locale })
        : m.newsletter_email_label({}, { locale }),
      emailPlaceholder:
        placeholder ??
        (isHero
          ? m.block_hero_sub_email_placeholder({}, { locale })
          : m.newsletter_email_placeholder({}, { locale })),
      submit:
        submitLabel ??
        (isHero
          ? m.block_hero_sub_submit({}, { locale })
          : m.newsletter_submit({}, { locale })),
      submitting: m.newsletter_submitting({}, { locale }),
      successTitle: m.newsletter_success_title({}, { locale }),
      successDesc: m.newsletter_success_desc({}, { locale }),
      previewSuccessDesc: m.block_hero_sub_preview_ok({}, { locale }),
      errValidation: isHero
        ? m.block_hero_sub_invalid({}, { locale })
        : m.newsletter_error_email({}, { locale }),
      errTurnstile: m.contact_error_turnstile({}, { locale }),
      errTimeout: m.newsletter_error_timeout({}, { locale }),
      errHttp: m.newsletter_error_http({}, { locale }),
      errNetwork: m.newsletter_error_network({}, { locale }),
      errUnconfigured: m.newsletter_error_unconfigured({}, { locale }),
      fallbackDesc: m.newsletter_fallback_desc({}, { locale }),
      fallbackCta: m.newsletter_fallback_cta({}, { locale }),
      unavailableDesc: m.newsletter_unavailable_desc({}, { locale }),
      devNotice: m.newsletter_unconfigured_notice({}, { locale }),
    },
  };
}
