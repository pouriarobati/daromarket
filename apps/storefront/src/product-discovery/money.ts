import type { components } from '@daromarket/api-client';

type Money = components['schemas']['Money'];
const MAX_MINOR = 10n ** 38n - 1n;
const integer = /^(0|[1-9][0-9]*)$/;
const faInteger = new Intl.NumberFormat('fa-IR', { useGrouping: true, maximumFractionDigits: 0 });

export function parseIrrMoney(value: Money): bigint {
  if (
    typeof value !== 'object' ||
    value === null ||
    typeof value.minor !== 'string' ||
    value.minor.length > 38 ||
    value.currency !== 'IRR' ||
    value.unit !== 'rial' ||
    value.scale !== 0 ||
    !integer.test(value.minor)
  ) {
    throw new Error('InvalidMoneyTuple');
  }
  const minor = BigInt(value.minor);
  if (minor < 0n || minor > MAX_MINOR) throw new Error('InvalidMoneyRange');
  return minor;
}

export function formatTomanMoney(value: Money): string {
  const irr = parseIrrMoney(value);
  const whole = irr / 10n;
  const remainder = irr % 10n;
  const grouped = faInteger.format(whole);
  return remainder === 0n ? grouped : `${grouped}٫${faInteger.format(remainder)}`;
}

export function formatSellableToman(value: Money): string {
  const irr = parseIrrMoney(value);
  if (irr <= 0n || irr % 10n !== 0n) throw new Error('InvalidSellableMoney');
  return formatTomanMoney(value);
}
