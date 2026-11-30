import {
  dispatchFormConversion,
  resolvePostSubmitRedirect,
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
