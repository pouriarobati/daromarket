/** Normalize character references from imported plain-text product descriptions. */
const entities: Record<string, string> = {
  amp: '&',
  apos: "'",
  bull: '•',
  gt: '>',
  hellip: '…',
  laquo: '«',
  ldquo: '“',
  lsquo: '‘',
  lt: '<',
  mdash: '—',
  nbsp: ' ',
  ndash: '–',
  quot: '"',
  raquo: '»',
  rdquo: '”',
  rsquo: '’',
  zwnj: '\u200c',
};

function decodeOnce(text: string): string {
  return text.replace(
    /&(#(?:x[0-9a-f]{1,6}|[0-9]{1,7})|[a-z][a-z0-9]{1,15});/gi,
    (original, entity: string) => {
      if (entity[0] !== '#') return entities[entity.toLowerCase()] ?? original;
      const hex = entity[1]?.toLowerCase() === 'x';
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (
        code < 32 ||
        (code >= 127 && code <= 159) ||
        (code >= 0xd800 && code <= 0xdfff) ||
        code > 0x10ffff
      )
        return original;
      return String.fromCodePoint(code);
    },
  );
}

export function normalizeProductText(source: string): string {
  let value = source;
  // Imported WordPress copy can be double encoded; do not interpret it as HTML.
  for (let index = 0; index < 3; index++) {
    const next = decodeOnce(value);
    if (next === value) break;
    value = next;
  }
  return value
    .replace(/\u00a0/g, ' ')
    .replace(/\r\n?/g, '\n')
    .trim();
}

export function summaryContent(source: string): { bullets: string[] | null; text: string } {
  const text = normalizeProductText(source);
  if (!/^[•–—]\s+/u.test(text)) return { text, bullets: null };
  const bullets = text
    .split(/(?:^|\s)[•–—]\s+/u)
    .map((part) => part.trim())
    .filter(Boolean);
  return { text, bullets: bullets.length > 1 ? bullets : null };
}
