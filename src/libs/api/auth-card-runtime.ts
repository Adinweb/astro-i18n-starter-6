import {
  dispatchFormConversion,
  resolvePostSubmitRedirect,
  submitExternalForm,
} from '@/libs/api/client';
import {
  createTurnstileController,
  readFormErrorMessages,
  readFormRuntimeConfig,
  setFormSubmitting,
} from '@/libs/api/form-dom';

export function initAuthCards(): void {
  const cards = document.querySelectorAll<HTMLElement>('[data-auth-card]');

  cards.forEach((card) => {
    if (card.dataset.bound === 'true') return;
    card.dataset.bound = 'true';

    const form = card.querySelector<HTMLFormElement>('[data-auth-form]');
    if (!form) return;
    form.dataset.bound = 'true';

    const tabs = Array.from(card.querySelectorAll<HTMLButtonElement>('[data-auth-tab]'));
    const loginOnly = Array.from(card.querySelectorAll<HTMLElement>('[data-auth-login-only]'));
    const signupOnly = Array.from(card.querySelectorAll<HTMLElement>('[data-auth-signup-only]'));
    const submitBtn = form.querySelector<HTMLButtonElement>('[data-auth-submit]');
    const submitLabel = form.querySelector<HTMLElement>('[data-auth-submit-label]');
    const feedback = form.querySelector<HTMLElement>('[data-auth-feedback]');
    const passwordInput = form.querySelector<HTMLInputElement>('input[name="password"]');
    const turnstile = createTurnstileController(form);

    const setFeedback = (kind: 'success' | 'error', text: string) => {
      if (!feedback) return;
      feedback.hidden = false;
      feedback.className =
        kind === 'success'
          ? 'rounded-xl border border-success/30 bg-success/10 p-3.5 text-xs leading-relaxed text-fg'
          : 'rounded-xl border border-error/30 bg-error/10 p-3.5 text-xs leading-relaxed text-fg';
      feedback.textContent = text;
    };

    const switchMode = (nextMode: 'login' | 'signup') => {
      card.dataset.mode = nextMode;
      tabs.forEach((tab) => {
        const active = tab.dataset.authTab === nextMode;
        tab.setAttribute('aria-selected', String(active));
        tab.classList.toggle('bg-primary', active);
        tab.classList.toggle('text-primary-fg', active);
        tab.classList.toggle('shadow-xs', active);
        tab.classList.toggle('text-muted', !active);
        tab.classList.toggle('hover:text-fg', !active);
      });
      loginOnly.forEach((el) => {
        el.hidden = nextMode !== 'login';
      });
      signupOnly.forEach((el) => {
        el.hidden = nextMode !== 'signup';
      });
      if (submitLabel) {
        submitLabel.textContent =
          nextMode === 'signup'
            ? (form.dataset.labelSignup ?? '')
            : (form.dataset.labelLogin ?? '');
      }
      if (passwordInput) {
        passwordInput.autocomplete = nextMode === 'signup' ? 'new-password' : 'current-password';
      }
      if (feedback) feedback.hidden = true;
    };

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const next = tab.dataset.authTab === 'signup' ? 'signup' : 'login';
        switchMode(next);
      });
    });

    card.querySelectorAll<HTMLButtonElement>('[data-auth-social]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const socialUrl = btn.dataset.authSocialUrl?.trim() ?? '';
        if (socialUrl) {
          window.location.assign(socialUrl);
          return;
        }
        const endpoint = form.dataset.endpoint ?? '';
        const isPreview = form.dataset.preview === 'true';
        if (isPreview && !endpoint) {
          setFeedback('success', form.dataset.msgSuccess ?? '');
        } else {
          setFeedback('error', form.dataset.errUnconfigured ?? '');
        }
      });
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!submitBtn || submitBtn.disabled) return;

      const formData = new FormData(form);
      const activeMode = card.dataset.mode === 'signup' ? 'signup' : 'login';
      const honeypot = String(formData.get('company_website') ?? '');
      const resolvedToken = turnstile.getToken(formData);
      const name = String(formData.get('name') ?? '').trim();
      const email = String(formData.get('email') ?? '').trim();
      const password = String(formData.get('password') ?? '');
      const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

      if (!honeypot.trim()) {
        if (activeMode === 'signup' && name.length < 2) {
          setFeedback('error', form.dataset.errName ?? form.dataset.errValidation ?? '');
          return;
        }
        if (!emailValid) {
          setFeedback('error', form.dataset.errValidation ?? '');
          return;
        }
        if (password.length < 8) {
          setFeedback('error', form.dataset.errPassword ?? '');
          return;
        }
        if (activeMode === 'signup' && formData.get('terms') !== 'on') {
          setFeedback('error', form.dataset.errTerms ?? form.dataset.errValidation ?? '');
          return;
        }
      }

      const runtime = readFormRuntimeConfig(form.dataset);
      const isPreview = form.dataset.preview === 'true';
      const hasLive =
        form.dataset.hasEndpoint === 'true' &&
        (Boolean(runtime.endpoint) || (runtime.provider === 'web3forms' && Boolean(runtime.accessKey.trim())));

      if (isPreview && !hasLive) {
        form.reset();
        setFeedback('success', form.dataset.msgSuccess ?? '');
        return;
      }

      if (!hasLive) {
        setFeedback('error', form.dataset.errUnconfigured ?? '');
        return;
      }

      const idleLabel =
        card.dataset.mode === 'signup'
          ? (form.dataset.labelSignup ?? '')
          : (form.dataset.labelLogin ?? '');
      setFormSubmitting(
        submitBtn,
        submitLabel,
        true,
        idleLabel,
        form.dataset.labelSubmitting
      );

      const requestFields =
        activeMode === 'signup'
          ? {
              mode: 'signup',
              name,
              email,
              password,
              termsAccepted: true,
            }
          : {
              mode: 'login',
              email,
              password,
              remember: formData.get('remember') === 'on',
            };

      const errorMessages = readFormErrorMessages(form.dataset);
      const result = await submitExternalForm(
        {
          locale: runtime.locale,
          fields: requestFields,
          honeypot,
          ...(resolvedToken ? { turnstileToken: resolvedToken } : {}),
        },
        {
          provider: runtime.provider,
          baseUrl: runtime.baseUrl,
          endpoint: runtime.endpoint,
          accessKey: runtime.accessKey,
          requireTurnstile: turnstile.enabled,
          timeoutMs: runtime.timeoutMs,
          formKey: 'auth',
        }
      );

      setFormSubmitting(
        submitBtn,
        submitLabel,
        false,
        idleLabel,
        form.dataset.labelSubmitting
      );

      if (result.ok) {
        setFeedback('success', form.dataset.msgSuccess ?? '');
        form.reset();
        turnstile.reset();
        if (!honeypot.trim()) {
          const redirectTarget = resolvePostSubmitRedirect(form.dataset.redirectTo);
          dispatchFormConversion('auth', {
            locale: runtime.locale,
            provider: runtime.provider,
            source: activeMode,
            ...(redirectTarget ? { redirectTo: redirectTarget } : {}),
          });
          if (redirectTarget) {
            window.location.assign(redirectTarget);
          }
        }
        return;
      }

      if (result.errorCode === 'turnstile' && !turnstile.isReady()) {
        turnstile.retry();
      }
      setFeedback('error', errorMessages[result.errorCode] ?? form.dataset.errNetwork ?? '');
    });
  });
}
