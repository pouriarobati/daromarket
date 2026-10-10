import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ensureDirectoryMember,
  directoryName,
  type ContactDirectory,
} from '../../modules/customer/niksms-directory.js';

function fake(existing: { mobile: string; fullName?: string | null }[] = []) {
  const added: { mobile: string; fullName?: string | null }[] = [];
  const directory: ContactDirectory = {
    listGroups: () => Promise.resolve([{ id: 22, name: directoryName }]),
    listMembers: () => Promise.resolve(existing),
    createMember: (_id, member) => {
      added.push(member);
      return Promise.resolve();
    },
  };
  return { directory, added };
}

await test('does not create an existing normalized phone', async () => {
  const { directory, added } = fake([{ mobile: '+989121234567', fullName: 'Test' }]);
  assert.equal(await ensureDirectoryMember(directory, '09121234567', 'علی رضایی'), 'existing');
  assert.equal(added.length, 0);
});

await test('creates a missing phone with the complete profile name', async () => {
  const { directory, added } = fake();
  assert.equal(await ensureDirectoryMember(directory, '09121234567', ' علی   رضایی '), 'created');
  assert.deepEqual(added, [{ mobile: '09121234567', fullName: 'علی رضایی' }]);
});

await test('does not write when target group is absent or ambiguous', async () => {
  for (const groups of [
    [],
    [
      { id: 1, name: directoryName },
      { id: 2, name: directoryName },
    ],
  ]) {
    const { directory, added } = fake();
    directory.listGroups = () => Promise.resolve(groups);
    await assert.rejects(() => ensureDirectoryMember(directory, '09121234567', 'مینا جوادی'));
    assert.equal(added.length, 0);
  }
});

await test('fails closed when the member list is incomplete', async () => {
  const { directory, added } = fake();
  directory.listMembers = () => Promise.resolve(null as unknown as []);
  await assert.rejects(() => ensureDirectoryMember(directory, '09121234567', 'سارا رجبی'));
  assert.equal(added.length, 0);
});

await test('creates a contact with the verified phone when profile name is absent', async () => {
  for (const name of [undefined, null, '', '   ']) {
    const { directory, added } = fake();
    assert.equal(await ensureDirectoryMember(directory, '09121234567', name), 'created');
    assert.deepEqual(added, [{ mobile: '09121234567' }]);
  }
});

await test('does not add duplicate contacts even when profile name is missing', async () => {
  const { directory, added } = fake([{ mobile: '00989121234567', fullName: 'Original' }]);
  assert.equal(await ensureDirectoryMember(directory, '09121234567', null), 'existing');
  assert.equal(added.length, 0);
});

await test('ignores invalid or foreign provider numbers when checking a verified Iranian mobile', async () => {
  const { directory, added } = fake([{ mobile: '+447700900111' }, { mobile: '' }]);
  assert.equal(await ensureDirectoryMember(directory, '09121234567', null), 'created');
  assert.deepEqual(added, [{ mobile: '09121234567' }]);
});

await test('keeps provider errors visible to retry orchestration', async () => {
  const { directory, added } = fake();
  directory.listMembers = () => Promise.reject(new Error('provider_unavailable'));
  await assert.rejects(() => ensureDirectoryMember(directory, '09121234567', 'رضا'));
  assert.equal(added.length, 0);
});
