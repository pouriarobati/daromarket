import type { components } from '@daromarket/api-client';

type Score = components['schemas']['CategoryRankingScoreInput'];

export function parseScores(value: string): Score[] {
  const seen = new Set<string>();
  const rows: Score[] = [];
  const lines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (index === 0 && /^product_?id\s*[,;\t]\s*score$/i.test(line)) continue;
    const parts = line.split(/[,;\t]/).map((part) => part.trim());
    if (parts.length !== 2 || !parts[0] || !parts[1])
      throw new Error(`فرمت سطر ${index + 1} معتبر نیست؛ productId,score لازم است.`);
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        parts[0],
      )
    )
      throw new Error(`Product ID سطر ${index + 1} معتبر نیست.`);
    if (!/^-?[0-9]{1,20}(?:\.[0-9]{1,10})?$/.test(parts[1]))
      throw new Error(`Score سطر ${index + 1} معتبر نیست.`);
    if (seen.has(parts[0])) throw new Error(`Product ID تکراری در سطر ${index + 1}.`);
    seen.add(parts[0]);
    rows.push({ productId: parts[0], score: parts[1] });
  }

  if (!rows.length) throw new Error('حداقل یک Product score لازم است.');
  if (rows.length > 10_000) throw new Error('حداکثر ۱۰٬۰۰۰ Product در هر snapshot مجاز است.');
  return rows;
}
