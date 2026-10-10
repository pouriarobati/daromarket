import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ensureDirectoryMember } from '../../modules/customer/niksms-directory.js';
import { NikSmsHttpDirectory } from '../../modules/customer/niksms-http.js';

function provider(responses: unknown[]) {
  const calls: { url: string; payload: Record<string, unknown> }[] = [];
  const fetchImpl: typeof fetch = (input, init) => {
    if (typeof input !== 'string' || typeof init?.body !== 'string')
      throw new Error('unexpected_fetch_arguments');
    const body: unknown = JSON.parse(init.body);
    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw new Error('unexpected_payload');
    calls.push({ url: input, payload: body as Record<string, unknown> });
    return Promise.resolve(
      new Response(JSON.stringify(responses.shift()), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  };
  return { calls, fetchImpl };
}

await test('NikSMS HTTP transport creates mobile-only contact without FullName', async () => {
  const { calls, fetchImpl } = provider([
    { Status: 4, Data: [{ Id: 73, Name: 'دارومارکت' }] },
    { Status: 4, Data: [] },
    { Status: 4, Data: { Id: 15 } },
  ]);
  const directory = new NikSmsHttpDirectory({
    username: 'test-user',
    password: 'test-password',
    timeoutMs: 2500,
    fetchImpl,
  });
  assert.equal(await ensureDirectoryMember(directory, '09121234567', null), 'created');
  assert.deepEqual(
    calls.map((call) => call.url),
    [
      'https://niksms.com/api/v2/contact/group/list',
      'https://niksms.com/api/v2/contact/member/list',
      'https://niksms.com/api/v2/contact/member/create',
    ],
  );
  assert.deepEqual(calls[0]?.payload, { username: 'test-user', password: 'test-password' });
  assert.deepEqual(calls[1]?.payload, {
    GroupId: 73,
    username: 'test-user',
    password: 'test-password',
  });
  assert.deepEqual(calls[2]?.payload, {
    GroupId: 73,
    Mobile: '09121234567',
    username: 'test-user',
    password: 'test-password',
  });
  assert.equal(Object.hasOwn(calls[2].payload, 'FullName'), false);
});

await test('NikSMS HTTP transport includes actual profile FullName only when provided', async () => {
  const { calls, fetchImpl } = provider([
    { Status: 4, Data: [{ Id: 11, Name: 'دارومارکت' }] },
    { Status: 4, Data: [{ Mobile: '09121111111', FullName: null }] },
    { Status: 4, Data: { Id: 21 } },
  ]);
  const directory = new NikSmsHttpDirectory({
    username: 'test-user',
    password: 'test-password',
    timeoutMs: 2500,
    fetchImpl,
  });
  assert.equal(await ensureDirectoryMember(directory, '09121234567', ' علی  رضایی '), 'created');
  assert.equal(calls[2]?.payload['FullName'], 'علی رضایی');
});

await test('NikSMS HTTP transport detects pre-existing member without create', async () => {
  const { calls, fetchImpl } = provider([
    { Status: 4, Data: [{ Id: 11, Name: 'دارومارکت' }] },
    { Status: 4, Data: [{ Mobile: '+989121234567' }] },
  ]);
  const directory = new NikSmsHttpDirectory({
    username: 'test-user',
    password: 'test-password',
    timeoutMs: 2500,
    fetchImpl,
  });
  assert.equal(await ensureDirectoryMember(directory, '09121234567', undefined), 'existing');
  assert.equal(calls.length, 2);
});

await test('NikSMS HTTP transport fails closed on provider failure or malformed response', async () => {
  for (const firstResponse of [
    { Status: 2, Data: [] },
    { Status: 4, Data: null },
    { Status: 4, Data: [{ Id: 'not-number', Name: 'دارومارکت' }] },
  ]) {
    const { calls, fetchImpl } = provider([firstResponse]);
    const directory = new NikSmsHttpDirectory({
      username: 'test-user',
      password: 'test-password',
      timeoutMs: 2500,
      fetchImpl,
    });
    await assert.rejects(() => ensureDirectoryMember(directory, '09121234567', null));
    assert.equal(calls.length, 1);
  }
});
