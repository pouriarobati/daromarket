import { DomainError } from './domain-error.js';

const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
const arabicIndicDigits = '٠١٢٣٤٥٦٧٨٩';

export function normalizeDecimalDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (char) => String(persianDigits.indexOf(char)))
    .replace(/[٠-٩]/g, (char) => String(arabicIndicDigits.indexOf(char)));
}

export function normalizeIranMobile(value: string): string {
  let input = normalizeDecimalDigits(value)
    .trim()
    .replace(/[\s()-]/g, '');
  if (input.startsWith('+98')) input = '0' + input.slice(3);
  else if (input.startsWith('0098')) input = '0' + input.slice(4);
  else if (input.startsWith('98') && input.length === 12) input = '0' + input.slice(2);
  if (!/^09[0-9]{9}$/.test(input)) throw new DomainError('ValidationError');
  return input;
}

export function normalizeOtpCode(value: string): string {
  const normalized = normalizeDecimalDigits(value).trim();
  if (!/^[0-9]{6}$/.test(normalized)) throw new DomainError('ValidationError');
  return normalized;
}
