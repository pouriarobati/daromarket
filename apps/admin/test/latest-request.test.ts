import test from 'node:test';
import assert from 'node:assert/strict';
import { createLatestRequest } from '../src/latest-request.js';
function deferred() {
  let resolve!: (value: string) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<string>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}
await test('newest request owns data even when old success arrives last', async () => {
  const scope = createLatestRequest(),
    first = deferred(),
    second = deferred();
  const values: string[] = [];
  const a = scope.run(
    () => first.promise,
    (value) => values.push(value),
  );
  const b = scope.run(
    () => second.promise,
    (value) => values.push(value),
  );
  second.resolve('B');
  await b;
  first.resolve('A');
  await a;
  assert.deepEqual(values, ['B']);
});
await test('stale failures and unmounted completions cannot publish; current failures propagate', async () => {
  const scope = createLatestRequest(),
    old = deferred(),
    current = deferred();
  const values: string[] = [];
  const a = scope.run(
    () => old.promise,
    (value) => values.push(value),
  );
  const b = scope.run(
    () => current.promise,
    (value) => values.push(value),
  );
  old.reject(new Error('old'));
  await a;
  scope.invalidate();
  current.resolve('unmounted');
  await b;
  assert.deepEqual(values, []);
  await assert.rejects(
    scope.run(
      () => Promise.reject(new Error('current')),
      () => {},
    ),
    /current/,
  );
});
