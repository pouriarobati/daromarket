import { DomainError } from '../../foundation/domain-error.js';

export interface PriceInput {
  amount: string;
  unit: 'irr' | 'toman';
}
export interface Money {
  minor: string;
  currency: 'IRR';
  unit: 'rial';
  scale: 0;
}
export interface Rational {
  numerator: bigint;
  denominator: bigint;
}
const maximum = 10n ** 38n - 1n;
export function parsePriceInput(input: PriceInput): Rational {
  if (
    typeof input.amount !== 'string' ||
    input.amount.length > 50 ||
    !/^(0|[1-9][0-9]*)(\.[0-9]{1,6})?$/.test(input.amount) ||
    !['irr', 'toman'].includes(input.unit)
  )
    throw new DomainError('ValidationError');
  const [whole, fraction = ''] = input.amount.split('.');
  const denominator = 10n ** BigInt(fraction.length);
  const numerator = BigInt(whole! + fraction) * (input.unit === 'toman' ? 10n : 1n);
  return { numerator, denominator };
}
export function roundConsumerPrice({ numerator, denominator }: Rational): bigint {
  if (denominator <= 0n) throw new DomainError('ValidationError');
  const sign = numerator < 0n ? -1n : 1n;
  const absolute = numerator * sign;
  return sign * ((absolute * 2n + denominator * 10n) / (denominator * 20n)) * 10n;
}
export function money(minor: bigint): Money {
  if (minor < 0n || minor > maximum) throw new DomainError('ValidationError');
  return { minor: minor.toString(), currency: 'IRR', unit: 'rial', scale: 0 };
}
export function normalizePaidPrice(input: PriceInput): Money {
  const result = money(roundConsumerPrice(parsePriceInput(input)));
  if (result.minor === '0') throw new DomainError('ValidationError');
  return result;
}
export function formatToman(value: Money): string {
  const exact = BigInt(value.minor);
  money(exact);
  return (exact / 10n).toString() + (exact % 10n ? '.' + (exact % 10n).toString() : '');
}
