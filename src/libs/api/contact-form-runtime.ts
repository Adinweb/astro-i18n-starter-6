import {
  getInvalidContactFields,
  submitContactInquiry,
  type ContactInquiryPayload,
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

export function initContactForms(): void {
  const forms = document.querySelectorAll<HTMLFormElement>('[data-contact-form-el]');

  forms.forEach((form) => {
    if (form.dataset.bound === 'true') return;
    form.dataset.bound = 'true';

    const submitBtn = form.querySelector<HTMLButtonElement>('[data-contact-submit]');
    const submitLabel = form.querySelector<HTMLElement>('[data-contact-submit-label]');
    const feedback: FeedbackElements = {
      box: form.querySelector<HTMLElement>('[data-contact-feedback]'),
      title: form.querySelector<HTMLElement>('[data-contact-feedback-title]'),
      body: form.querySelector<HTMLElement>('[data-contact-feedback-body]'),
    };
    const turnstile = createTurnstileController(form);

    const fieldNames = [
      'name',
      'email',
      'phone',
      'topic',
      'message',
      'privacyConsent',
    ] as const;
    const errorMessages = readFormErrorMessages(form.dataset);

    const fieldErrorMessages: Record<(typeof fieldNames)[number], string> = {
      name: form.dataset.errName ?? '',
      email: form.dataset.errEmail ?? '',
      phone: form.dataset.errPhone ?? '',
      topic: form.dataset.errTopic ?? '',
      message: form.dataset.errMessage ?? '',
      privacyConsent: form.dataset.errPrivacy ?? '',
    };

    const clearFieldError = (name: string) => {
      const el = form.querySelector<HTMLElement>(`[name="${name}"]`);
      el?.removeAttribute('aria-invalid');
      el?.removeAttribute('aria-describedby');
      const errEl = form.querySelector<HTMLElement>(`[data-field-error="${name}"]`);
      if (errEl) {
        errEl.hidden = true;
        errEl.textContent = '';
      }
    };

    const clearInvalidState = () => {
      for (const name of fieldNames) {
        clearFieldError(name);
      }
    };

    const handleFieldEdit = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const fieldName = target?.getAttribute('name');
      if (fieldName && target?.hasAttribute('aria-invalid')) {
        clearFieldError(fieldName);
      }
    };

    form.addEventListener('input', handleFieldEdit);
    form.addEventListener('change', handleFieldEdit);

    const previewFillBtn = form.querySelector<HTMLButtonElement>('[data-contact-preview-fill]');
    previewFillBtn?.addEventListener('click', () => {
      const fillField = (name: string, fallback: string) => {
        const el = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`);
        if (!el) return;
        el.value = el.getAttribute('placeholder')?.trim() || fallback;
      };
      fillField('name', 'Alex Morgan');
      fillField('email', 'you@example.com');
      fillField('phone', '+1 555 234 5678');
      fillField('company', 'Acme Studio');
      fillField('budget', '$3k – $8k');
      fillField('message', 'Sample inquiry message generated for interactive UI preview.');
      const privacyInput = form.querySelector<HTMLInputElement>('input[name="privacyConsent"]');
      if (privacyInput) privacyInput.checked = true;
      clearInvalidState();
      if (feedback.box) feedback.box.hidden = true;
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!submitBtn || submitBtn.disabled) return;

      const formData = new FormData(form);
      const honeypot = String(formData.get('company_website') ?? '');
      const resolvedToken = turnstile.getToken(formData);
      const requirePrivacyConsent = form.dataset.requirePrivacy === 'true';
      const requireTopic = form.dataset.requireTopic !== 'false';
      const formKey = form.dataset.formKey?.trim() || 'contact';
      const source = form.dataset.source?.trim();
      const phone = String(formData.get('phone') ?? '').trim();
      const company = String(formData.get('company') ?? '').trim();
      const budget = String(formData.get('budget') ?? '').trim();

      const payload: ContactInquiryPayload = {
        name: String(formData.get('name') ?? ''),
        email: String(formData.get('email') ?? ''),
        ...(phone ? { phone } : {}),
        ...(company ? { company } : {}),
        ...(budget ? { budget } : {}),
        topic: String(formData.get('topic') ?? (requireTopic ? 'general' : '')),
        message: String(formData.get('message') ?? ''),
        locale: form.dataset.locale ?? 'en',
        ...(source ? { source } : {}),
        ...(requirePrivacyConsent
          ? { privacyConsent: formData.get('privacyConsent') === 'on' }
          : {}),
        honeypot,
        ...(resolvedToken ? { turnstileToken: resolvedToken } : {}),
      };

      if (!honeypot.trim()) {
        const invalidFields = getInvalidContactFields(payload, {
          requirePrivacyConsent,
          requireTopic,
        });
        clearInvalidState();
        if (invalidFields.length > 0) {
          let firstInvalid: HTMLElement | null = null;
          for (const fieldName of invalidFields) {
            const el = form.querySelector<HTMLElement>(`[name="${fieldName}"]`);
            const errEl = form.querySelector<HTMLElement>(`[data-field-error="${fieldName}"]`);
            if (el) {
              el.setAttribute('aria-invalid', 'true');
              if (errEl && fieldErrorMessages[fieldName]) {
                errEl.textContent = fieldErrorMessages[fieldName];
                errEl.hidden = false;
                if (errEl.id) el.setAttribute('aria-describedby', errEl.id);
              }
              if (!firstInvalid) firstInvalid = el;
            }
          }
          renderFormFeedback(feedback, 'error', errorMessages.validation, '');
          firstInvalid?.focus();
          return;
        }
      }

      const isPreview = form.dataset.preview === 'true';
      const hasLive = form.dataset.hasEndpoint === 'true';
      if (isPreview && !hasLive) {
        form.reset();
        clearInvalidState();
        renderFormFeedback(
          feedback,
          'success',
          form.dataset.msgSuccessTitle ?? '',
          form.dataset.msgSuccessDesc ?? ''
        );
        return;
      }

      setFormSubmitting(
        submitBtn,
        submitLabel,
        true,
        form.dataset.labelSubmit,
        form.dataset.labelSubmitting
      );

      const defaultEndpoint = formKey === 'contact' ? '/contact' : '';
      const runtime = readFormRuntimeConfig(form.dataset, defaultEndpoint);
      const result = await submitContactInquiry(payload, {
        provider: runtime.provider,
        baseUrl: runtime.baseUrl,
        endpoint: runtime.endpoint,
        accessKey: runtime.accessKey,
        formKey,
        requireTurnstile: turnstile.enabled,
        requirePrivacyConsent,
        requireTopic,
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
          kind: formKey,
          locale: payload.locale,
          provider: runtime.provider,
          ...(source ? { source } : {}),
          honeypot,
          feedback,
          onReset: () => {
            clearInvalidState();
            turnstile.reset();
          },
        });
        return;
      }

      if (result.errorCode === 'turnstile' && !turnstile.isReady()) {
        turnstile.retry();
      }
      renderFormFeedback(feedback, 'error', errorMessages[result.errorCode] ?? '', '');
    });
  });
}
