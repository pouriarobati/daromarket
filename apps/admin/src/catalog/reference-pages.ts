export type CursorPage<T> = {
  items: T[];
  pageInfo: {
    nextCursor: string | null;
    hasNextPage: boolean;
  };
};

export async function collectCursorPages<T>(
  load: (cursor?: string) => Promise<CursorPage<T>>,
  maxPages = 50,
): Promise<T[]> {
  const items: T[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;

  for (let page = 0; page < maxPages; page += 1) {
    const result = await load(cursor);
    items.push(...result.items);

    if (!result.pageInfo.hasNextPage) return items;
    const next = result.pageInfo.nextCursor ?? undefined;
    if (!next || seen.has(next)) throw new Error('Invalid cursor pagination');
    seen.add(next);
    cursor = next;
  }

  throw new Error('Reference pagination exceeded bounded page limit');
}
