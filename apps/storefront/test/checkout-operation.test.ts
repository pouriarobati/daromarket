import assert from 'node:assert/strict';
import test from 'node:test';
import {
  readOperation,
  saveOperation,
  prepareOperation,
  clearOperation,
  responseError,
} from '../src/cart/checkout-operation.ts';

await test('refresh preserves the exact operation; unresolved operations cannot be replaced', () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
  Object.defineProperty(globalThis, 'sessionStorage', { value: storage, configurable: true });
  try {
    const first = prepareOperation('order:test', '{"quoteFingerprint":"old"}', '3');
    assert.deepEqual(readOperation('order:test'), first);
    assert.equal(prepareOperation('order:test', first.body, first.version).key, first.key);
    saveOperation('order:test', { ...first, pending: true });
    assert.throws(
      () => prepareOperation('order:test', '{"quoteFingerprint":"changed"}', '4'),
      /pending/,
    );
    assert.equal(readOperation('order:test')?.body, first.body);
    saveOperation('order:test', { ...first, pending: false });
    assert.equal(prepareOperation('order:test', first.body, first.version).key, first.key);
    clearOperation('order:test');
    assert.notEqual(prepareOperation('order:test', first.body, first.version).key, first.key);
  } finally {
    Reflect.deleteProperty(globalThis, 'sessionStorage');
  }
});

await test('storage failure blocks dispatch instead of silently losing the pending identity', () => {
  assert.throws(
    () =>
      saveOperation(
        'test',
        { key: 'key', body: '{}', version: '1', pending: true },
        {
          setItem: () => {
            throw new Error('quota');
          },
        },
      ),
    /quota/,
  );
});

await test('checkout errors distinguish expired quote, stock, in-flight work and changed prices', async () => {
  for (const [status, code, reason, text] of [
    [409, 'Conflict', 'CheckoutQuoteExpired', 'به‌روزرسانی'],
    [409, 'InventoryUnavailable', '', 'موجودی'],
    [409, 'RequestInProgress', '', 'پردازش'],
    [412, 'PreconditionFailed', '', 'تغییر'],
    [409, 'Conflict', 'OtherPaymentProviderPending', 'پرداخت قبلی'],
  ] as const) {
    const error = await responseError(
      new Response(JSON.stringify({ code, meta: { reasonCode: reason } }), { status }),
    );
    assert.ok(error.message.includes(text));
    assert.equal(error.status, status);
  }
});
