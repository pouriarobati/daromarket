export const SEARCH_HISTORY_KEY = 'daromarket.search.history.v1';
const MAX_HISTORY = 8;
const TTL_MS = 30 * 24 * 60 * 60 * 1000;

type RecentSearch = { term: string; at: number };

function valid(value: unknown, now: number): value is RecentSearch {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<RecentSearch>;
  return (
    typeof record.term === 'string' &&
    record.term.trim().length >= 2 &&
    [...record.term].length <= 200 &&
    typeof record.at === 'number' &&
    Number.isFinite(record.at) &&
    record.at <= now &&
    record.at > now - TTL_MS
  );
}

export function parseSearchHistory(raw: string | null, now = Date.now()): string[] {
  if (!raw) return [];
  try {
    const decoded: unknown = JSON.parse(raw);
    if (!Array.isArray(decoded)) return [];
    const unique = new Set<string>();
    for (const item of decoded) {
      if (!valid(item, now)) continue;
      const term = item.term.trim().replace(/\s+/g, ' ');
      if (term && !unique.has(term)) unique.add(term);
      if (unique.size >= MAX_HISTORY) break;
    }
    return [...unique];
  } catch {
    return [];
  }
}

export function saveSearchHistory(term: string, previous: string[]): string[] {
  const clean = term.trim().replace(/\s+/g, ' ');
  if ([...clean].length < 2 || [...clean].length > 200) return previous;
  return [clean, ...previous.filter((item) => item !== clean)].slice(0, MAX_HISTORY);
}

export function readRecentSearches(): string[] {
  try {
    return parseSearchHistory(window.localStorage.getItem(SEARCH_HISTORY_KEY));
  } catch {
    return [];
  }
}

export function writeRecentSearches(value: string[]): void {
  try {
    const now = Date.now();
    window.localStorage.setItem(
      SEARCH_HISTORY_KEY,
      JSON.stringify(value.slice(0, MAX_HISTORY).map((term) => ({ term, at: now }))),
    );
  } catch {
    /* Storage may be disabled in private mode. */
  }
}
