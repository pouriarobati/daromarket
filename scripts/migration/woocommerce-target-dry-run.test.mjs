import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import {
  analyzeCustomerSnapshot,
  analyzeOrderSnapshot,
  normalizeIranMobile,
} from './woocommerce-target-dry-run.mjs';

test('Iran mobile normalization accepts supported source forms and rejects invalid values', () => {
  assert.equal(normalizeIranMobile('09121234567'), '09121234567');
  assert.equal(normalizeIranMobile('+989121234567'), '09121234567');
  assert.equal(normalizeIranMobile('00989121234567'), '09121234567');
  assert.equal(normalizeIranMobile('989121234567'), '09121234567');
  assert.equal(normalizeIranMobile('9121234567'), '09121234567');
  assert.equal(normalizeIranMobile('021-12345678'), null);
  assert.equal(normalizeIranMobile(''), null);
});

test('customer analysis reports duplicates without exposing personal values', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'daro-target-dry-run-customers-'));
  try {
    const rows = [
      {
        id: 1,
        email: 'a@example.test',
        billing: { phone: '09121234567' },
        shipping: {},
      },
      {
        id: 2,
        email: 'b@example.test',
        billing: { phone: '+989121234567' },
        shipping: {},
      },
      {
        id: 3,
        email: '',
        billing: { phone: 'invalid' },
        shipping: {},
      },
      { id: 4, email: '', billing: {}, shipping: {} },
    ];
    await fs.writeFile(
      join(dir, 'customers.jsonl'),
      rows.map((row) => JSON.stringify(row)).join('\n') + '\n',
    );
    assert.deepEqual(await analyzeCustomerSnapshot(dir), {
      total: 4,
      withValidMobile: 2,
      noMobile: 1,
      invalidMobile: 1,
      withEmail: 2,
      noEmail: 2,
      duplicateNormalizedMobileGroups: 1,
      duplicateNormalizedMobileRows: 2,
      duplicateEmailGroups: 0,
      duplicateEmailRows: 0,
    });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('order analysis preserves source status and payment distributions', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'daro-target-dry-run-orders-'));
  try {
    const rows = [
      {
        id: 1,
        customer_id: 7,
        status: 'processing',
        payment_method: 'gateway-a',
        date_paid: '2026-01-01T00:00:00',
        line_items: [{ id: 1 }, { id: 2 }],
      },
      {
        id: 2,
        customer_id: 0,
        status: 'pws-post',
        payment_method: 'gateway-b',
        date_paid: null,
        line_items: [{ id: 3 }],
      },
    ];
    await fs.writeFile(
      join(dir, 'orders.jsonl'),
      rows.map((row) => JSON.stringify(row)).join('\n') + '\n',
    );
    assert.deepEqual(await analyzeOrderSnapshot(dir), {
      total: 2,
      registeredCustomerOrders: 1,
      guestOrders: 1,
      lineItems: 3,
      withPaidTimestamp: 1,
      statuses: { 'pws-post': 1, processing: 1 },
      paymentMethods: { 'gateway-a': 1, 'gateway-b': 1 },
    });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
