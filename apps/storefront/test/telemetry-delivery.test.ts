import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BrowserTelemetryDelivery,
  TELEMETRY_MAX_ATTEMPTS,
  telemetryRetryDelayMs,
} from '../src/analytics/delivery.ts';
import { adoptAnalyticsSessionId, analyticsSessionId } from '../src/analytics/session.ts';

type GlobalSnapshot = {
  window: PropertyDescriptor | undefined;
  document: PropertyDescriptor | undefined;
  navigator: PropertyDescriptor | undefined;
  sessionStorage: PropertyDescriptor | undefined;
};

function snapshot(): GlobalSnapshot {
  return {
    window: Object.getOwnPropertyDescriptor(globalThis, 'window'),
    document: Object.getOwnPropertyDescriptor(globalThis, 'document'),
    navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
    sessionStorage: Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage'),
  };
}

function restore(name: keyof GlobalSnapshot, descriptor: PropertyDescriptor | undefined) {
  if (descriptor) Object.defineProperty(globalThis, name, descriptor);
  else Reflect.deleteProperty(globalThis, name);
}

void test('telemetry retries are exponentially delayed and strictly bounded', async () => {
  const before = snapshot();
  const delays: number[] = [];
  let timer = 0;
  let sends = 0;
  try {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        setTimeout(_callback: () => void, delay: number) {
          delays.push(delay);
          return ++timer;
        },
        clearTimeout() {},
      },
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { visibilityState: 'visible' },
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: true, sendBeacon: () => false },
    });

    const delivery = new BrowserTelemetryDelivery<number>(
      () => {
        sends++;
        return Promise.reject(new Error('collector unavailable'));
      },
      '/telemetry',
      (values) => ({ values }),
    );
    delivery.enqueue(1);
    for (let index = 0; index < TELEMETRY_MAX_ATTEMPTS + 2; index++) await delivery.flush();

    assert.equal(sends, TELEMETRY_MAX_ATTEMPTS);
    assert.ok(delays.length >= TELEMETRY_MAX_ATTEMPTS);
    const retryDelays = delays.slice(-3);
    assert.ok(retryDelays[1]! >= retryDelays[0]!);
    assert.ok(retryDelays[2]! >= retryDelays[1]!);
    assert.ok(retryDelays.every((delay) => delay <= 8_000));
  } finally {
    restore('window', before.window);
    restore('document', before.document);
    restore('navigator', before.navigator);
    restore('sessionStorage', before.sessionStorage);
  }
});

void test('beacon refusal is best-effort and does not re-enter the retry queue', async () => {
  const before = snapshot();
  let sends = 0;
  let beacons = 0;
  try {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { setTimeout: () => 1, clearTimeout() {} },
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { visibilityState: 'hidden' },
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        onLine: true,
        sendBeacon() {
          beacons++;
          return false;
        },
      },
    });

    const delivery = new BrowserTelemetryDelivery<number>(
      () => {
        sends++;
        return Promise.resolve();
      },
      '/telemetry',
      (values) => ({ values }),
    );
    delivery.enqueue(1);
    await delivery.flush();

    assert.equal(beacons, 1);
    assert.equal(sends, 0);
  } finally {
    restore('window', before.window);
    restore('document', before.document);
    restore('navigator', before.navigator);
    restore('sessionStorage', before.sessionStorage);
  }
});

void test('analytics session adopts the server measurement session id', () => {
  const serverSessionId = '8b646836-a381-4c3b-9cf9-94f7908720ef';
  assert.equal(adoptAnalyticsSessionId(serverSessionId), true);
  assert.equal(analyticsSessionId(), serverSessionId);
  assert.equal(adoptAnalyticsSessionId('not-a-uuid'), false);
  assert.equal(analyticsSessionId(), serverSessionId);
});

void test('analytics session falls back to one in-memory UUID when storage is unavailable', () => {
  const before = snapshot();
  try {
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      get() {
        throw new Error('storage denied');
      },
    });
    const first = analyticsSessionId();
    const second = analyticsSessionId();
    assert.match(
      first,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    assert.equal(second, first);
    assert.ok(telemetryRetryDelayMs(100, 1) <= 8_000);
  } finally {
    restore('window', before.window);
    restore('document', before.document);
    restore('navigator', before.navigator);
    restore('sessionStorage', before.sessionStorage);
  }
});
