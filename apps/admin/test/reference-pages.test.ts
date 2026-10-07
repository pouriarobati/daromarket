import test from 'node:test';
import assert from 'node:assert/strict';
import { collectCursorPages } from '../src/catalog/reference-pages.js';

void test('reference pagination collects every cursor page in order', async () => {
  const requested: Array<string | undefined> = [];
  const items = await collectCursorPages((cursor) => {
    requested.push(cursor);
    if (!cursor)
      return Promise.resolve({
        items: [1, 2],
        pageInfo: { nextCursor: 'next-1', hasNextPage: true },
      });
    return Promise.resolve({ items: [3], pageInfo: { nextCursor: null, hasNextPage: false } });
  });
  assert.deepEqual(requested, [undefined, 'next-1']);
  assert.deepEqual(items, [1, 2, 3]);
});

void test('reference pagination rejects missing or repeated continuation cursors', async () => {
  await assert.rejects(
    () =>
      collectCursorPages(() =>
        Promise.resolve({
          items: [1],
          pageInfo: { nextCursor: null, hasNextPage: true },
        }),
      ),
    /Invalid cursor pagination/,
  );

  await assert.rejects(
    () =>
      collectCursorPages((cursor) =>
        Promise.resolve({
          items: [1],
          pageInfo: { nextCursor: cursor ?? 'same', hasNextPage: true },
        }),
      ),
    /Invalid cursor pagination/,
  );
});

void test('reference pagination is bounded even for otherwise valid cursor chains', async () => {
  let page = 0;
  await assert.rejects(
    () =>
      collectCursorPages(() => {
        page += 1;
        return Promise.resolve({
          items: [page],
          pageInfo: { nextCursor: 'cursor-' + page, hasNextPage: true },
        });
      }, 3),
    /exceeded bounded page limit/,
  );
});
