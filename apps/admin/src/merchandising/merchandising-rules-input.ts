import type { components } from '@daromarket/api-client';

type Entry = components['schemas']['MerchandisingRuleEntryInput'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseMerchandisingRules(value: string): Entry[] {
  const lines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!lines.length) throw new Error('حداقل یک Rule لازم است.');
  if (lines.length > 1000) throw new Error('حداکثر ۱۰۰۰ Rule در هر Revision مجاز است.');

  const products = new Set<string>();
  const pinPositions = new Set<number>();

  return lines.map((line, index) => {
    const columns = line.split(',').map((part) => part.trim());
    if (columns.length !== 3)
      throw new Error(`سطر ${index + 1}: قالب باید productId,action,value باشد.`);

    const [productId, action, rawValue] = columns;
    if (!UUID.test(productId!)) throw new Error(`سطر ${index + 1}: Product ID معتبر نیست.`);
    if (products.has(productId!)) throw new Error(`سطر ${index + 1}: Product تکراری است.`);
    products.add(productId!);

    if (!/^-?[0-9]+$/.test(rawValue!))
      throw new Error(`سطر ${index + 1}: مقدار باید عدد صحیح باشد.`);
    const valueNumber = Number(rawValue);
    if (!Number.isSafeInteger(valueNumber))
      throw new Error(`سطر ${index + 1}: مقدار خارج از بازه امن است.`);

    if (action === 'pin') {
      if (valueNumber < 1 || valueNumber > 1000)
        throw new Error(`سطر ${index + 1}: موقعیت Pin باید بین ۱ تا ۱۰۰۰ باشد.`);
      if (pinPositions.has(valueNumber))
        throw new Error(`سطر ${index + 1}: موقعیت Pin تکراری است.`);
      pinPositions.add(valueNumber);
      return { productId: productId!, action: 'pin', position: valueNumber, priority: 0 };
    }

    if (action === 'boost') {
      if (valueNumber < -1000 || valueNumber > 1000)
        throw new Error(`سطر ${index + 1}: Priority باید بین -۱۰۰۰ تا ۱۰۰۰ باشد.`);
      return { productId: productId!, action: 'boost', position: null, priority: valueNumber };
    }

    throw new Error(`سطر ${index + 1}: action فقط pin یا boost است.`);
  });
}
