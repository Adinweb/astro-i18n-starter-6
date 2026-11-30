/**
 * Pure client-side HTTP adapter for external APIs configured via `app.config.json`,
 * `client/config.json`, or `PUBLIC_*` environment variables.
 *
 * Supports custom REST endpoints as well as zero-backend providers (`web3forms`,
 * `formspree`, `basin`, and generic `webhook` payloads such as n8n/Make), plus
 * optional Cloudflare Turnstile verification alongside the built-in honeypot.
 */
import { CLIENT_API_CONFIG } from '@/libs/config/client';
import { DEFAULT_API_TIMEOUT_MS } from '@/libs/config/defaults';

export type FormProvider = 'custom' | 'web3forms' | 'formspree' | 'basin' | 'webhook';

export interface ContactInquiryPayload {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  budget?: string;
  topic: string;
  message: string;
  locale: string;
  source?: string;
  privacyConsent?: boolean;
  honeypot?: string;
  turnstileToken?: string;
}

export type ContactInvalidField =
  | 'name'
  | 'email'
  | 'phone'
  | 'topic'
  | 'message'
  | 'privacyConsent';

export type ContactSubmissionErrorCode =
  | 'validation'
  | 'turnstile'
  | 'unconfigured'
  | 'timeout'
  | 'http'
  | 'network';

export type ContactSubmissionResult =
  | { ok: true; status: number }
  | { ok: false; errorCode: ContactSubmissionErrorCode; status?: number };

export interface SubmitContactOptions {
  provider?: FormProvider;
  baseUrl?: string;
  endpoint?: string;
  accessKey?: string;
  formKey?: string;
  eventName?: string;
  requireTurnstile?: boolean;
  requirePrivacyConsent?: boolean;
  requireTopic?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WEB3FORMS_DEFAULT_URL = 'https://api.web3forms.com/submit';

function isAbsoluteHttpUrl(value: string): boolean {
  return /^https?:\/\/.+/i.test(value);
}

function isSafeRootRelativePath(value: string): boolean {
  if (!value.startsWith('/')) return false;
  if (value.startsWith('//') || value.startsWith('/\\')) return false;
  if (/[\u0000-\u001F\u007F]/.test(value)) return false;
  return true;
}

function joinBaseAndEndpoint(cleanBase: string, cleanEndpoint: string): string {
  if (!cleanEndpoint) return cleanBase;
  const baseWithoutTrailing = cleanBase.replace(/\/+$/, '');
  const endpointWithoutLeading = cleanEndpoint.replace(/^\/+/, '');
  if (!endpointWithoutLeading) return baseWithoutTrailing || '/';
  return baseWithoutTrailing
    ? `${baseWithoutTrailing}/${endpointWithoutLeading}`
    : `/${endpointWithoutLeading}`;
}

/**
 * Resolves an endpoint path or absolute URL against `baseUrl`.
 * Returns `null` when neither an absolute `endpoint` nor a valid `baseUrl` is configured,
 * allowing static previews to surface a clear configuration notice instead of posting
 * to a non-existent local route.
 */
export function resolveApiEndpoint(endpoint: string, baseUrl = ''): string | null {
  const cleanEndpoint = endpoint.trim();
  const cleanBase = baseUrl.trim();

  if (isAbsoluteHttpUrl(cleanEndpoint)) {
    return cleanEndpoint;
  }

  if (!cleanBase || !isAbsoluteHttpUrl(cleanBase)) {
    return null;
  }

  return joinBaseAndEndpoint(cleanBase, cleanEndpoint);
}

function hasNonRootUrlPath(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.pathname.length > 1;
  } catch {
    return false;
  }
}

/**
 * Resolves the target submission URL taking serverless form providers and safe
 * same-origin reverse-proxy paths (`baseUrl` starting with `/`, such as `/api`)
 * into account.
 * For `web3forms`, automatically defaults to `https://api.web3forms.com/submit` when an
 * `accessKey` is present and no custom endpoint overrides it.
 * For `formspree`, `basin`, and `webhook`, if `baseUrl` already carries a concrete form/webhook
 * path (for example `https://formspree.io/f/xyz123` or `https://usebasin.com/f/abc`) and
 * `endpoint` is empty or the untouched `/contact` default, `baseUrl` is returned directly.
 */
export function resolveFormEndpoint(
  provider: FormProvider = 'custom',
  endpoint = '',
  baseUrl = '',
  accessKey = ''
): string | null {
  const cleanEndpoint = endpoint.trim();
  const cleanBase = baseUrl.trim();

  if (provider === 'web3forms') {
    if (isAbsoluteHttpUrl(cleanEndpoint)) return cleanEndpoint;
    if (isAbsoluteHttpUrl(cleanBase)) return resolveApiEndpoint(cleanEndpoint, cleanBase);
    if (isSafeRootRelativePath(cleanBase)) return joinBaseAndEndpoint(cleanBase, cleanEndpoint);
    return accessKey.trim() ? WEB3FORMS_DEFAULT_URL : null;
  }

  if (provider === 'formspree' || provider === 'basin' || provider === 'webhook') {
    if (isAbsoluteHttpUrl(cleanEndpoint)) return cleanEndpoint;
    if (isAbsoluteHttpUrl(cleanBase)) {
      if ((!cleanEndpoint || cleanEndpoint === '/contact') && hasNonRootUrlPath(cleanBase)) {
        return cleanBase;
      }
      return resolveApiEndpoint(cleanEndpoint, cleanBase);
    }
    if (provider === 'webhook' && isSafeRootRelativePath(cleanBase)) {
      if ((!cleanEndpoint || cleanEndpoint === '/contact') && cleanBase !== '/') {
        return cleanBase;
      }
      return joinBaseAndEndpoint(cleanBase, cleanEndpoint);
    }
    return null;
  }

  if (isAbsoluteHttpUrl(cleanEndpoint)) {
    return cleanEndpoint;
  }

  if (isSafeRootRelativePath(cleanBase)) {
    return joinBaseAndEndpoint(cleanBase, cleanEndpoint);
  }

  return resolveApiEndpoint(cleanEndpoint, cleanBase);
}

export interface ApiEndpointConfigLike {
  provider?: FormProvider;
  baseUrl?: string;
  accessKey?: string;
  endpoints?: Record<string, string | undefined>;
}

/**
 * Resolves the external submission URL for any configured form key (`contact`,
 * `newsletter`, `quote`, `booking`, `auth`, etc.) from a centralized `API_CONFIG`
 * or `CLIENT_API_CONFIG` object, optionally overridden per component instance.
 *
 * When `provider === 'custom'` (unless `allowEmptyCustomEndpoint` is true or
 * `formKey === 'contact'`), requires an explicit non-empty `endpoint` so forms
 * never accidentally post to a bare `baseUrl` root when left unconfigured.
 */
export function resolveConfiguredFormEndpoint(
  apiConfig: ApiEndpointConfigLike | null | undefined,
  formKey = 'contact',
  overrides: {
    provider?: FormProvider;
    baseUrl?: string;
    endpoint?: string;
    accessKey?: string;
    allowEmptyCustomEndpoint?: boolean;
  } = {}
): string | null {
  const provider = overrides.provider ?? apiConfig?.provider ?? 'custom';
  const baseUrl = overrides.baseUrl ?? apiConfig?.baseUrl ?? '';
  const accessKey = overrides.accessKey ?? apiConfig?.accessKey ?? '';
  const defaultEndpoint = formKey === 'contact' ? '/contact' : '';
  const endpoint = (
    overrides.endpoint ??
    apiConfig?.endpoints?.[formKey] ??
    defaultEndpoint
  ).trim();

  if (
    provider === 'custom' &&
    !endpoint &&
    !overrides.allowEmptyCustomEndpoint
  ) {
    return null;
  }

  return resolveFormEndpoint(provider, endpoint, baseUrl, accessKey);
}

export function getInvalidContactFields(
  payload: ContactInquiryPayload,
  options: { requirePrivacyConsent?: boolean; requireTopic?: boolean } = {}
): ContactInvalidField[] {
  const invalid: ContactInvalidField[] = [];
  if (payload.name.trim().length < 2) invalid.push('name');
  if (!EMAIL_PATTERN.test(payload.email.trim())) invalid.push('email');
  const rawPhone = payload.phone?.trim() ?? '';
  if (rawPhone) {
    const digits = rawPhone.replace(/\D/g, '');
    if (!/^[+\d\s().-]{6,25}$/.test(rawPhone) || digits.length < 6) {
      invalid.push('phone');
    }
  }
  if (options.requireTopic !== false && payload.topic.trim().length < 1) invalid.push('topic');
  if (payload.message.trim().length < 10) invalid.push('message');
  if (options.requirePrivacyConsent && payload.privacyConsent !== true) {
    invalid.push('privacyConsent');
  }
  return invalid;
}

export function validateContactPayload(
  payload: ContactInquiryPayload,
  options: { requirePrivacyConsent?: boolean; requireTopic?: boolean } = {}
): boolean {
  return getInvalidContactFields(payload, options).length === 0;
}

function formatContactRequestBody(
  payload: ContactInquiryPayload,
  options: {
    provider?: FormProvider;
    accessKey?: string;
    requirePrivacyConsent?: boolean;
    formKey?: string;
    eventName?: string;
  } = {}
): Record<string, unknown> {
  const provider = options.provider ?? 'custom';
  const name = payload.name.trim();
  const email = payload.email.trim();
  const phone = payload.phone?.trim();
  const company = payload.company?.trim();
  const budget = payload.budget?.trim();
  const source = payload.source?.trim();
  const topic = payload.topic.trim();
  const message = payload.message.trim();
  const turnstileToken = payload.turnstileToken?.trim();
  const formKey = options.formKey?.trim();
  const extraFields = {
    ...(phone ? { phone } : {}),
    ...(company ? { company } : {}),
    ...(budget ? { budget } : {}),
    ...(source ? { source } : {}),
    ...(formKey && formKey !== 'contact' ? { form: formKey } : {}),
  };
  const consentField = options.requirePrivacyConsent
    ? { privacyConsent: Boolean(payload.privacyConsent) }
    : {};

  switch (provider) {
    case 'web3forms':
      return {
        access_key: options.accessKey?.trim() ?? '',
        name,
        email,
        subject: topic || (formKey ? `${formKey} inquiry` : 'Contact inquiry'),
        message,
        locale: payload.locale,
        botcheck: false,
        ...extraFields,
        ...consentField,
        ...(turnstileToken ? { 'cf-turnstile-response': turnstileToken } : {}),
      };
    case 'formspree':
    case 'basin':
      return {
        name,
        email,
        topic,
        _subject: topic || (formKey ? `${formKey} inquiry` : 'Contact inquiry'),
        message,
        locale: payload.locale,
        ...extraFields,
        ...consentField,
        ...(turnstileToken ? { 'cf-turnstile-response': turnstileToken } : {}),
      };
    case 'webhook':
      return {
        event:
          options.eventName?.trim() ||
          (formKey && formKey !== 'contact' ? `${formKey}_inquiry` : 'contact_inquiry'),
        submittedAt: new Date().toISOString(),
        data: {
          name,
          email,
          topic,
          message,
          locale: payload.locale,
          ...extraFields,
          ...consentField,
          ...(turnstileToken ? { turnstileToken } : {}),
        },
      };
    case 'custom':
    default:
      return {
        name,
        email,
        topic,
        message,
        locale: payload.locale,
        ...extraFields,
        ...consentField,
        ...(turnstileToken ? { cfTurnstileToken: turnstileToken } : {}),
      };
  }
}

async function postJsonWithTimeout(
  targetUrl: string,
  body: Record<string, unknown>,
  locale: string,
  options: Pick<SubmitContactOptions, 'timeoutMs' | 'fetchImpl'> & {
    headers?: Record<string, string>;
  } = {}
): Promise<ContactSubmissionResult> {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = Math.max(1000, options.timeoutMs ?? DEFAULT_API_TIMEOUT_MS);
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(targetUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Client-Locale': locale,
        ...options.headers,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      return { ok: false, errorCode: 'http', status: response.status };
    }

    return { ok: true, status: response.status };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { ok: false, errorCode: 'timeout' };
    }
    if (error instanceof Error && error.name === 'AbortError') {
      return { ok: false, errorCode: 'timeout' };
    }
    return { ok: false, errorCode: 'network' };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function submitContactInquiry(
  payload: ContactInquiryPayload,
  options: SubmitContactOptions = {}
): Promise<ContactSubmissionResult> {
  if (payload.honeypot && payload.honeypot.trim().length > 0) {
    return { ok: true, status: 200 };
  }

  if (
    !validateContactPayload(payload, {
      requirePrivacyConsent: options.requirePrivacyConsent,
      requireTopic: options.requireTopic,
    })
  ) {
    return { ok: false, errorCode: 'validation' };
  }

  if (options.requireTurnstile && !payload.turnstileToken?.trim()) {
    return { ok: false, errorCode: 'turnstile' };
  }

  const provider = options.provider ?? 'custom';
  const formKey = options.formKey?.trim() || 'contact';
  const defaultEndpoint = formKey === 'contact' ? '/contact' : '';
  const targetUrl = resolveConfiguredFormEndpoint(
    {
      provider,
      baseUrl: options.baseUrl ?? '',
      accessKey: options.accessKey ?? '',
    },
    formKey,
    { endpoint: options.endpoint ?? defaultEndpoint }
  );
  if (!targetUrl) {
    return { ok: false, errorCode: 'unconfigured' };
  }

  if (provider === 'web3forms' && !options.accessKey?.trim()) {
    return { ok: false, errorCode: 'unconfigured' };
  }

  return postJsonWithTimeout(
    targetUrl,
    formatContactRequestBody(payload, {
      provider,
      accessKey: options.accessKey,
      requirePrivacyConsent: options.requirePrivacyConsent,
      formKey: options.formKey,
      eventName: options.eventName,
    }),
    payload.locale,
    options
  );
}

export interface NewsletterSubscriptionPayload {
  email: string;
  locale: string;
  source?: string;
  honeypot?: string;
  turnstileToken?: string;
}

export function validateNewsletterPayload(payload: NewsletterSubscriptionPayload): boolean {
  return EMAIL_PATTERN.test(payload.email.trim());
}

function formatNewsletterRequestBody(
  payload: NewsletterSubscriptionPayload,
  options: { provider?: FormProvider; accessKey?: string } = {}
): Record<string, unknown> {
  const provider = options.provider ?? 'custom';
  const email = payload.email.trim();
  const source = payload.source?.trim();
  const turnstileToken = payload.turnstileToken?.trim();

  switch (provider) {
    case 'web3forms':
      return {
        access_key: options.accessKey?.trim() ?? '',
        email,
        subject: source ? `Newsletter signup (${source})` : 'Newsletter signup',
        locale: payload.locale,
        botcheck: false,
        ...(source ? { source } : {}),
        ...(turnstileToken ? { 'cf-turnstile-response': turnstileToken } : {}),
      };
    case 'formspree':
    case 'basin':
      return {
        email,
        locale: payload.locale,
        ...(source ? { source } : {}),
        ...(turnstileToken ? { 'cf-turnstile-response': turnstileToken } : {}),
      };
    case 'webhook':
      return {
        event: 'newsletter_subscription',
        submittedAt: new Date().toISOString(),
        data: {
          email,
          locale: payload.locale,
          ...(source ? { source } : {}),
          ...(turnstileToken ? { turnstileToken } : {}),
        },
      };
    case 'custom':
    default:
      return {
        email,
        locale: payload.locale,
        ...(source ? { source } : {}),
        ...(turnstileToken ? { cfTurnstileToken: turnstileToken } : {}),
      };
  }
}

export async function submitNewsletterSubscription(
  payload: NewsletterSubscriptionPayload,
  options: SubmitContactOptions = {}
): Promise<ContactSubmissionResult> {
  if (payload.honeypot && payload.honeypot.trim().length > 0) {
    return { ok: true, status: 200 };
  }

  if (!validateNewsletterPayload(payload)) {
    return { ok: false, errorCode: 'validation' };
  }

  if (options.requireTurnstile && !payload.turnstileToken?.trim()) {
    return { ok: false, errorCode: 'turnstile' };
  }

  const provider = options.provider ?? 'custom';
  const endpoint = options.endpoint?.trim() ?? '';
  const targetUrl =
    provider === 'web3forms' ||
    provider === 'formspree' ||
    provider === 'basin' ||
    provider === 'webhook'
      ? resolveFormEndpoint(provider, endpoint, options.baseUrl ?? '', options.accessKey ?? '')
      : endpoint
        ? resolveFormEndpoint(provider, endpoint, options.baseUrl ?? '', options.accessKey ?? '')
        : null;
  if (!targetUrl) {
    return { ok: false, errorCode: 'unconfigured' };
  }

  if (provider === 'web3forms' && !options.accessKey?.trim()) {
    return { ok: false, errorCode: 'unconfigured' };
  }

  return postJsonWithTimeout(
    targetUrl,
    formatNewsletterRequestBody(payload, {
      provider,
      accessKey: options.accessKey,
    }),
    payload.locale,
    options
  );
}

export interface ExternalFormSubmissionInput {
  locale: string;
  fields: Record<string, unknown>;
  source?: string;
  subject?: string;
  honeypot?: string;
  turnstileToken?: string;
}

export interface SubmitExternalFormOptions extends SubmitContactOptions {
  /** Optional endpoints map forwarded to `resolveConfiguredFormEndpoint()` for `<formKey>` lookup. */
  endpoints?: Record<string, string | undefined>;
  /** Form key resolved against `api.endpoints.<formKey>` and conversion/webhook metadata. */
  formKey?: string;
  /** Event identifier emitted in `webhook` payloads (defaults to `<formKey>_submission`). */
  eventName?: string;
  /** Default subject forwarded to `web3forms` / `formspree` / `basin` when not in `fields`. */
  subject?: string;
  /** Optional custom headers merged over the JSON submission defaults. */
  headers?: Record<string, string>;
  /** Optional custom validation gate run before Turnstile and network calls. */
  validate?: (fields: Record<string, unknown>) => boolean;
}

function normalizeExternalFormFields(fields: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (typeof value === 'string') {
      clean[key] = /password/i.test(key) ? value : value.trim();
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

function formatExternalFormBody(
  input: ExternalFormSubmissionInput,
  cleanFields: Record<string, unknown>,
  options: Pick<
    SubmitExternalFormOptions,
    'provider' | 'accessKey' | 'formKey' | 'eventName' | 'subject'
  > = {}
): Record<string, unknown> {
  const provider = options.provider ?? 'custom';
  const source = input.source?.trim();
  const turnstileToken = input.turnstileToken?.trim();
  const resolvedSubject =
    input.subject?.trim() ||
    (typeof cleanFields.subject === 'string' && cleanFields.subject.trim()) ||
    (typeof cleanFields.topic === 'string' && cleanFields.topic.trim()) ||
    options.subject?.trim() ||
    (options.formKey ? `${options.formKey} submission` : 'Form submission');

  switch (provider) {
    case 'web3forms':
      return {
        access_key: options.accessKey?.trim() ?? '',
        ...cleanFields,
        subject: resolvedSubject,
        locale: input.locale,
        botcheck: false,
        ...(source ? { source } : {}),
        ...(turnstileToken ? { 'cf-turnstile-response': turnstileToken } : {}),
      };
    case 'formspree':
    case 'basin':
      return {
        ...cleanFields,
        _subject: resolvedSubject,
        locale: input.locale,
        ...(source ? { source } : {}),
        ...(turnstileToken ? { 'cf-turnstile-response': turnstileToken } : {}),
      };
    case 'webhook':
      return {
        event:
          options.eventName?.trim() ||
          (options.formKey?.trim() ? `${options.formKey.trim()}_submission` : 'form_submission'),
        ...(options.formKey?.trim() ? { form: options.formKey.trim() } : {}),
        submittedAt: new Date().toISOString(),
        data: {
          ...cleanFields,
          locale: input.locale,
          ...(source ? { source } : {}),
          ...(turnstileToken ? { turnstileToken } : {}),
        },
      };
    case 'custom':
    default:
      return {
        ...cleanFields,
        locale: input.locale,
        ...(source ? { source } : {}),
        ...(turnstileToken ? { cfTurnstileToken: turnstileToken } : {}),
      };
  }
}

/**
 * Generic Pure-SSG external API adapter for any custom form added to the site
 * (quote request, booking, callback, auth, feedback, etc.). Reuses the template's
 * centralized provider formatting, honeypot, Turnstile, `timeoutMs`, and error mapping.
 */
export async function submitExternalForm(
  input: ExternalFormSubmissionInput,
  options: SubmitExternalFormOptions = {}
): Promise<ContactSubmissionResult> {
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return { ok: true, status: 200 };
  }

  const cleanFields = normalizeExternalFormFields(input.fields);
  if (options.validate && !options.validate(cleanFields)) {
    return { ok: false, errorCode: 'validation' };
  }

  if (options.requireTurnstile && !input.turnstileToken?.trim()) {
    return { ok: false, errorCode: 'turnstile' };
  }

  const provider = options.provider ?? 'custom';
  const targetUrl = resolveConfiguredFormEndpoint(
    {
      provider,
      baseUrl: options.baseUrl ?? '',
      accessKey: options.accessKey ?? '',
      ...(options.endpoints ? { endpoints: options.endpoints } : {}),
    },
    options.formKey ?? 'custom',
    {
      endpoint: options.endpoint,
    }
  );
  if (!targetUrl) {
    return { ok: false, errorCode: 'unconfigured' };
  }

  if (provider === 'web3forms' && !options.accessKey?.trim()) {
    return { ok: false, errorCode: 'unconfigured' };
  }

  return postJsonWithTimeout(
    targetUrl,
    formatExternalFormBody(input, cleanFields, {
      provider,
      accessKey: options.accessKey,
      formKey: options.formKey,
      eventName: options.eventName,
      subject: options.subject,
    }),
    input.locale,
    options
  );
}

/**
 * Convenience SSOT wrapper around `submitExternalForm()` that automatically reads
 * `CLIENT_API_CONFIG` (`provider`, `baseUrl`, `accessKey`, `endpoints.<formKey>`,
 * and `timeoutMs`), allowing bespoke client forms in `client/` to submit with
 * zero manual config plumbing.
 */
export async function submitConfiguredForm(
  formKey: string,
  input: ExternalFormSubmissionInput,
  options: Omit<SubmitExternalFormOptions, 'formKey'> = {}
): Promise<ContactSubmissionResult> {
  return submitExternalForm(input, {
    ...options,
    provider: options.provider ?? CLIENT_API_CONFIG.provider,
    baseUrl: options.baseUrl ?? CLIENT_API_CONFIG.baseUrl,
    accessKey: options.accessKey ?? CLIENT_API_CONFIG.accessKey,
    endpoints: options.endpoints ?? CLIENT_API_CONFIG.endpoints,
    timeoutMs: options.timeoutMs ?? CLIENT_API_CONFIG.timeoutMs,
    formKey,
  });
}

export type FormConversionKind = 'contact' | 'newsletter' | (string & {});

export interface FormConversionDetail {
  locale: string;
  provider?: FormProvider;
  source?: string;
  redirectTo?: string;
}

type ConversionAnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  plausible?: (eventName: string, opts?: Record<string, unknown>) => void;
  umami?: { track?: (eventName: string, data?: Record<string, unknown>) => void };
};

/**
 * Validates an optional post-submission redirect URL so forms only navigate to
 * safe root-relative paths (`/thank-you/`) or explicit `http(s)://` origins.
 * Rejects protocol-relative URLs (`//evil.example`) and `javascript:` / `data:`.
 */
export function resolvePostSubmitRedirect(rawTarget: string | undefined): string | null {
  const trimmed = rawTarget?.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      Boolean(parsed.hostname) &&
      !parsed.username &&
      !parsed.password
    ) {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Fires a DOM `CustomEvent` (`astro-starter:<kind>-success`, e.g.
 * `astro-starter:contact-success` / `astro-starter:newsletter-success`) on genuine
 * non-honeypot submissions, and forwards conversion events to GA4 / GTM / Plausible / Umami
 * only when active consent (`data-consent-analytics="true"`), direct mode
 * (`data-require-consent="false"`), or explicit cookieless mode permits tracking.
 */
export function dispatchFormConversion(
  kind: FormConversionKind,
  detail: FormConversionDetail
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  window.dispatchEvent(
    new CustomEvent(`astro-starter:${kind}-success`, {
      detail,
    })
  );

  const rootData = document.documentElement.dataset;
  const gatekeeper = document.querySelector<HTMLElement>('[data-analytics-gatekeeper]');
  const directOpen = gatekeeper?.dataset.requireConsent === 'false';
  const analyticsAllowed = directOpen || rootData.consentAnalytics === 'true';
  const cookielessOpen = directOpen || gatekeeper?.dataset.cookielessOpen === 'true';
  const win = window as ConversionAnalyticsWindow;

  const gaEventName =
    kind === 'newsletter' ? 'sign_up' : 'generate_lead';
  const cookielessEventName =
    kind === 'contact'
      ? 'ContactInquiry'
      : kind === 'newsletter'
        ? 'NewsletterSignup'
        : 'FormSubmission';
  const isCustomKind = kind !== 'contact' && kind !== 'newsletter';
  const eventPayload = {
    locale: detail.locale,
    form_provider: detail.provider ?? 'custom',
    ...(isCustomKind ? { form_kind: kind } : {}),
    ...(detail.source ? { form_source: detail.source } : {}),
  };

  if (analyticsAllowed) {
    if (typeof win.gtag === 'function') {
      win.gtag('event', gaEventName, eventPayload);
    } else if (Array.isArray(win.dataLayer)) {
      win.dataLayer.push({ event: gaEventName, ...eventPayload });
    }
  }

  if (analyticsAllowed || cookielessOpen) {
    if (typeof win.plausible === 'function') {
      win.plausible(cookielessEventName, {
        props: {
          locale: detail.locale,
          ...(isCustomKind ? { kind } : {}),
          ...(detail.source ? { source: detail.source } : {}),
        },
      });
    }
    if (win.umami && typeof win.umami.track === 'function') {
      win.umami.track(cookielessEventName, {
        locale: detail.locale,
        ...(isCustomKind ? { kind } : {}),
        ...(detail.source ? { source: detail.source } : {}),
      });
    }
  }
}

