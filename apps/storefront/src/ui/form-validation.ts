export function latinDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (digit) =>
    String(digit.charCodeAt(0) - (digit >= '۰' ? 1776 : 1632)),
  );
}

export function validMobile(value: string): boolean {
  return /^(?:09\d{9}|\+989\d{9}|00989\d{9})$/.test(latinDigits(value).trim());
}

/** Keep native constraints but provide visible, localized feedback without browser bubbles. */
export function validateForm(form: HTMLFormElement): string | null {
  const fields = Array.from(form.elements).filter(
    (field): field is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
      field instanceof HTMLInputElement ||
      field instanceof HTMLSelectElement ||
      field instanceof HTMLTextAreaElement,
  );
  let first: (typeof fields)[number] | undefined;
  for (const field of fields) {
    field.removeAttribute('aria-invalid');
    const prior = field.parentElement?.querySelector('[data-field-error]');
    if (prior?.id)
      field.setAttribute(
        'aria-describedby',
        (field.getAttribute('aria-describedby') ?? '')
          .split(' ')
          .filter((id) => id !== prior.id)
          .join(' '),
      );
    prior?.remove();
    if (field.disabled || !field.willValidate || field.validity.valid) continue;
    first ??= field;
    field.setAttribute('aria-invalid', 'true');
    const message = document.createElement('span');
    message.dataset['fieldError'] = 'true';
    message.id = 'checkout-field-error-' + field.name;
    field.setAttribute(
      'aria-describedby',
      [field.getAttribute('aria-describedby'), message.id].filter(Boolean).join(' '),
    );
    message.setAttribute('role', 'alert');
    message.textContent = field.validity.valueMissing
      ? 'لطفاً این بخش را تکمیل کنید.'
      : 'مقدار واردشده معتبر نیست؛ قالب خواسته‌شده را بررسی کنید.';
    field.insertAdjacentElement('afterend', message);
  }
  if (!first) return null;
  first.focus({ preventScroll: true });
  first.scrollIntoView({ block: 'center', behavior: 'smooth' });
  return 'لطفاً بخش‌های مشخص‌شده را بررسی و اصلاح کنید.';
}
