import {
  dispatchFormConversion,
  resolvePostSubmitRedirect,
  submitNewsletterSubscription,
  validateNewsletterPayload,
  type ContactSubmissionErrorCode,
  type FormConversionKind,
  type FormProvider,
} from '@/libs/api/client';
import { DEFAULT_API_TIMEOUT_MS } from '@/libs/config/defaults';

interface TurnstileApi {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  reset: (widgetId?: string) => void;
  getResponse: (widgetId?: string) => string | undefined;
  remove?: (widgetId?: string) => void;
}

export interface TurnstileController {
  readonly enabled: boolean;
  readonly isReady: () => boolean;
  getToken: (formData: FormData) => string;
  reset: () => void;
  retry: () => void;
}

export interface FeedbackElements {
  box: HTMLElement | null;
  title: HTMLElement | null;
  body: HTMLElement | null;
}

function getActiveDocumentTheme(): 'light' | 'dark' {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function ensureTurnstileLoaded(): Promise<TurnstileApi | null> {
  const win = window as unknown as {
    turnstile?: TurnstileApi;
    __turnstilePromise?: Promise<TurnstileApi | null>;
  };
  if (win.turnstile) return Promise.resolve(win.turnstile);
  if (win.__turnstilePromise) return win.__turnstilePromise;

  win.__turnstilePromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile-script]');
    if (existing && existing.dataset.turnstileFailed === 'true') {
      existing.remove();
    } else if (existing) {
      existing.addEventListener(
        'load',
        () => {
          if (!win.turnstile) {
            existing.dataset.turnstileFailed = 'true';
            win.__turnstilePromise = undefined;
          }
          resolve(win.turnstile ?? null);
        },
        { once: true }
      );
      existing.addEventListener(
        'error',
        () => {
          existing.dataset.turnstileFailed = 'true';
          win.__turnstilePromise = undefined;
          resolve(null);
        },
        { once: true }
      );
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.dataset.turnstileScript = 'true';
    script.onload = () => {
      if (!win.turnstile) {
        script.dataset.turnstileFailed = 'true';
        win.__turnstilePromise = undefined;
      }
      resolve(win.turnstile ?? null);
    };
    script.onerror = () => {
      script.dataset.turnstileFailed = 'true';
      win.__turnstilePromise = undefined;
      resolve(null);
    };
    document.head.appendChild(script);
  });
  return win.__turnstilePromise;
}

export function createTurnstileController(form: HTMLFormElement): TurnstileController {
  const container = form.querySelector<HTMLElement>('[data-turnstile-container]');
  const siteKey = form.dataset.turnstileSiteKey?.trim() ?? '';
  let widgetId: string | null = null;
  let callbackToken = '';
  let activeTheme: 'light' | 'dark' = getActiveDocumentTheme();
  let apiRef: TurnstileApi | null = null;
  let themeObserver: MutationObserver | null = null;
  let loadFailed = false;
  let mountAttempt = 0;

  const cleanupObserver = () => {
    themeObserver?.disconnect();
    themeObserver = null;
  };

  const renderWidget = (api: TurnstileApi, theme: 'light' | 'dark') => {
    if (!container || !container.isConnected) return;
    activeTheme = theme;
    container.classList.add('min-h-[65px]');
    widgetId = api.render(container, {
      sitekey: siteKey,
      theme,
      language: form.dataset.locale ?? 'auto',
      callback: (token: string) => {
        callbackToken = token;
      },
      'expired-callback': () => {
        callbackToken = '';
      },
      'error-callback': () => {
        callbackToken = '';
      },
    });
  };

  const mountWidget = () => {
    if (!siteKey || !container || !container.isConnected || widgetId !== null) return;
    loadFailed = false;
    const currentAttempt = ++mountAttempt;
    void ensureTurnstileLoaded().then((api) => {
      if (currentAttempt !== mountAttempt || !container.isConnected || widgetId !== null) return;
      if (!api) {
        loadFailed = true;
        container.classList.remove('min-h-[65px]');
        return;
      }
      apiRef = api;
      renderWidget(api, getActiveDocumentTheme());

      if (!themeObserver && typeof MutationObserver === 'function' && typeof api.remove === 'function') {
        themeObserver = new MutationObserver(() => {
          if (!form.isConnected || !container.isConnected) {
            cleanupObserver();
            return;
          }
          const nextTheme = getActiveDocumentTheme();
          if (nextTheme === activeTheme || widgetId === null || !apiRef) return;
          const existingToken = callbackToken || apiRef.getResponse(widgetId) || '';
          if (existingToken) return;
          const prevId = widgetId;
          widgetId = null;
          callbackToken = '';
          apiRef.remove?.(prevId);
          renderWidget(apiRef, nextTheme);
        });
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-theme'],
        });
        document.addEventListener('astro:before-swap', cleanupObserver, { once: true });
      }
    });
  };

  if (siteKey && container) {
    mountWidget();
  }

  return {
    enabled: Boolean(siteKey),
    isReady: () => widgetId !== null && !loadFailed,
    getToken: (formData: FormData) => {
      const winTurnstile = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      return (
        callbackToken ||
        (widgetId !== null ? (winTurnstile?.getResponse(widgetId) ?? '') : '') ||
        String(formData.get('cf-turnstile-response') ?? '')
      );
    },
    reset: () => {
      callbackToken = '';
      const winTurnstile = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      if (widgetId !== null) {
        winTurnstile?.reset(widgetId);
      } else if (loadFailed) {
        mountWidget();
      }
    },
    retry: () => {
      if (widgetId === null) {
        mountWidget();
      }
    },
  };
}

export interface FormRuntimeConfig {
  locale: string;
  provider: FormProvider;
  baseUrl: string;
  endpoint: string;
  accessKey: string;
  timeoutMs: number;
  source?: string;
}

function parseFormTimeoutMs(raw?: string): number {
  const parsed = Number.parseInt(raw ?? String(DEFAULT_API_TIMEOUT_MS), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_API_TIMEOUT_MS;
}

export function readFormRuntimeConfig(
  dataset: DOMStringMap,
  defaultEndpoint = ''
): FormRuntimeConfig {
  return {
    locale: dataset.locale ?? 'en',
    provider: (dataset.provider as FormProvider | undefined) ?? 'custom',
    baseUrl: dataset.baseUrl ?? '',
    endpoint: dataset.endpoint ?? defaultEndpoint,
    accessKey: dataset.accessKey ?? '',
    timeoutMs: parseFormTimeoutMs(dataset.timeoutMs),
    ...(dataset.source ? { source: dataset.source } : {}),
  };
}

export function readFormErrorMessages(
  dataset: DOMStringMap
): Record<ContactSubmissionErrorCode, string> {
  return {
    validation: dataset.errValidation ?? '',
    turnstile: dataset.errTurnstile ?? dataset.errValidation ?? '',
    unconfigured: dataset.errUnconfigured ?? '',
    timeout: dataset.errTimeout ?? '',
    http: dataset.errHttp ?? '',
    network: dataset.errNetwork ?? '',
  };
}

export function setFormSubmitting(
  submitBtn: HTMLButtonElement | null,
  submitLabel: HTMLElement | null,
  submitting: boolean,
  submitText?: string,
  submittingText?: string
): void {
  if (submitBtn) submitBtn.disabled = submitting;
  const nextLabel = submitting ? submittingText : submitText;
  if (submitLabel && nextLabel) {
    submitLabel.textContent = nextLabel;
  }
}

export function renderFormFeedback(
  elements: FeedbackElements,
  kind: 'success' | 'error',
  title: string,
  body: string,
  paddingClass = 'p-4'
): void {
  const { box, title: titleEl, body: bodyEl } = elements;
  if (!box || !titleEl || !bodyEl) return;
  box.hidden = false;
  box.className =
    kind === 'success'
      ? `rounded-xl border border-success/30 bg-success/10 ${paddingClass} text-sm text-fg`
      : `rounded-xl border border-error/30 bg-error/10 ${paddingClass} text-sm text-fg`;
  titleEl.textContent = title;
  bodyEl.textContent = body;
}

export function finalizeFormSuccess(options: {
  form: HTMLFormElement;
  kind: FormConversionKind;
  locale: string;
  provider: FormProvider;
  source?: string;
  honeypot: string;
  feedback: FeedbackElements;
  feedbackPadding?: string;
  onReset?: () => void;
}): void {
  const {
    form,
    kind,
    locale,
    provider,
    source,
    honeypot,
    feedback,
    feedbackPadding = 'p-4',
    onReset,
  } = options;

  form.reset();
  onReset?.();
  renderFormFeedback(
    feedback,
    'success',
    form.dataset.msgSuccessTitle ?? '',
    form.dataset.msgSuccessDesc ?? '',
    feedbackPadding
  );

  if (!honeypot.trim()) {
    const redirectTarget = resolvePostSubmitRedirect(form.dataset.redirectTo);
    dispatchFormConversion(kind, {
      locale,
      provider,
      ...(source ? { source } : {}),
      ...(redirectTarget ? { redirectTo: redirectTarget } : {}),
    });
    if (redirectTarget) {
      window.location.assign(redirectTarget);
    }
  }
}

export interface InlineNewsletterOptions {
  rootSelector: string;
  formSelector: string;
  labelSelector: string;
  feedbackSelector: string;
  defaultSource: string;
  feedbackSpacingClass?: string;
}

export function bindInlineNewsletterForms(options: InlineNewsletterOptions): void {
  const {
    rootSelector,
    formSelector,
    labelSelector,
    feedbackSelector,
    defaultSource,
    feedbackSpacingClass = 'text-safe mt-2.5 rounded-xl border px-3.5 py-2 text-xs font-medium leading-relaxed text-fg',
  } = options;

  document.querySelectorAll<HTMLElement>(rootSelector).forEach((root) => {
    if (root.dataset.bound === 'true') return;
    root.dataset.bound = 'true';

    const form = root.querySelector<HTMLFormElement>(formSelector);
    const input = root.querySelector<HTMLInputElement>('input[name="email"]');
    const submitBtn = root.querySelector<HTMLButtonElement>('button[type="submit"]');
    const submitLabel = root.querySelector<HTMLElement>(labelSelector);
    const feedback = root.querySelector<HTMLElement>(feedbackSelector);
    if (!form || !input || !feedback) return;

    const turnstile = createTurnstileController(form);
    const errorMessages = readFormErrorMessages(form.dataset);

    const setStatus = (kind: 'error' | 'success', msg: string) => {
      feedback.hidden = false;
      feedback.className = `${feedbackSpacingClass} ${
        kind === 'error' ? 'border-error/35 bg-error/10' : 'border-success/35 bg-success/10'
      }`;
      feedback.textContent = msg;
    };

    input.addEventListener('input', () => {
      input.removeAttribute('aria-invalid');
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (submitBtn?.disabled) return;

      const formData = new FormData(form);
      const honeypot = String(formData.get('company_website') ?? '');
      const runtime = readFormRuntimeConfig(form.dataset);
      const resolvedToken = turnstile.getToken(formData);
      const payload = {
        email: String(formData.get('email') ?? ''),
        locale: runtime.locale,
        source: runtime.source ?? defaultSource,
        honeypot,
        ...(resolvedToken ? { turnstileToken: resolvedToken } : {}),
      };

      if (form.dataset.preview === 'true') {
        if (!honeypot.trim() && !validateNewsletterPayload(payload)) {
          input.setAttribute('aria-invalid', 'true');
          input.focus();
          setStatus('error', errorMessages.validation);
          return;
        }
        form.reset();
        input.removeAttribute('aria-invalid');
        setStatus('success', form.dataset.msgOk ?? '');
        return;
      }

      setFormSubmitting(
        submitBtn,
        submitLabel,
        true,
        form.dataset.labelSubmit,
        form.dataset.labelSubmitting
      );

      const result = await submitNewsletterSubscription(payload, {
        provider: runtime.provider,
        baseUrl: runtime.baseUrl,
        endpoint: runtime.endpoint,
        accessKey: runtime.accessKey,
        requireTurnstile: turnstile.enabled,
        timeoutMs: runtime.timeoutMs,
      });

      setFormSubmitting(
        submitBtn,
        submitLabel,
        false,
        form.dataset.labelSubmit,
        form.dataset.labelSubmitting
      );

      if (result.ok) {
        form.reset();
        input.removeAttribute('aria-invalid');
        turnstile.reset();
        setStatus('success', form.dataset.msgLiveOk ?? form.dataset.msgOk ?? '');
        if (!honeypot.trim()) {
          const redirectTarget = resolvePostSubmitRedirect(form.dataset.redirectTo);
          dispatchFormConversion('newsletter', {
            locale: runtime.locale,
            provider: runtime.provider,
            source: payload.source,
            ...(redirectTarget ? { redirectTo: redirectTarget } : {}),
          });
          if (redirectTarget) {
            window.location.assign(redirectTarget);
          }
        }
        return;
      }

      if (result.errorCode === 'validation') {
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      } else if (result.errorCode === 'turnstile' && !turnstile.isReady()) {
        turnstile.retry();
      }
      setStatus('error', errorMessages[result.errorCode] ?? '');
    });
  });
}
