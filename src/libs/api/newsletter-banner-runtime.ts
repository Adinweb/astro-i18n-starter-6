import {
  submitNewsletterSubscription,
  type NewsletterSubscriptionPayload,
} from '@/libs/api/client';
import {
  createTurnstileController,
  finalizeFormSuccess,
  readFormErrorMessages,
  readFormRuntimeConfig,
  renderFormFeedback,
  setFormSubmitting,
  type FeedbackElements,
} from '@/libs/api/form-dom';

export function initNewsletterForms(): void {
  const forms = document.querySelectorAll<HTMLFormElement>('[data-newsletter-form-el]');

  forms.forEach((form) => {
    if (form.dataset.bound === 'true') return;
    form.dataset.bound = 'true';

    const emailInput = form.querySelector<HTMLInputElement>('input[name="email"]');
    const submitBtn = form.querySelector<HTMLButtonElement>('[data-newsletter-submit]');
    const submitLabel = form.querySelector<HTMLElement>('[data-newsletter-submit-label]');
    const feedback: FeedbackElements = {
      box: form.querySelector<HTMLElement>('[data-newsletter-feedback]'),
      title: form.querySelector<HTMLElement>('[data-newsletter-feedback-title]'),
      body: form.querySelector<HTMLElement>('[data-newsletter-feedback-body]'),
    };
    const turnstile = createTurnstileController(form);
    const errorMessages = readFormErrorMessages(form.dataset);

    emailInput?.addEventListener('input', () => {
      emailInput.removeAttribute('aria-invalid');
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!submitBtn || submitBtn.disabled) return;

      const formData = new FormData(form);
      const honeypot = String(formData.get('company_website') ?? '');
      const resolvedToken = turnstile.getToken(formData);

      const payload: NewsletterSubscriptionPayload = {
        email: String(formData.get('email') ?? ''),
        locale: form.dataset.locale ?? 'en',
        source: form.dataset.source,
        honeypot,
        ...(resolvedToken ? { turnstileToken: resolvedToken } : {}),
      };

      setFormSubmitting(
        submitBtn,
        submitLabel,
        true,
        form.dataset.labelSubmit,
        form.dataset.labelSubmitting
      );

      const runtime = readFormRuntimeConfig(form.dataset);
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
        finalizeFormSuccess({
          form,
          kind: 'newsletter',
          locale: payload.locale,
          provider: runtime.provider,
          source: payload.source,
          honeypot,
          feedback,
          feedbackPadding: 'p-3.5',
          onReset: () => {
            emailInput?.removeAttribute('aria-invalid');
            turnstile.reset();
          },
        });
        return;
      }

      if (result.errorCode === 'validation') {
        emailInput?.setAttribute('aria-invalid', 'true');
        emailInput?.focus();
      } else if (result.errorCode === 'turnstile' && !turnstile.isReady()) {
        turnstile.retry();
      }

      renderFormFeedback(feedback, 'error', errorMessages[result.errorCode] ?? '', '', 'p-3.5');
    });
  });
}
