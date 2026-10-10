import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ensureDirectoryMember,
  directoryName,
  type ContactDirectory,
} from '../../modules/customer/niksms-directory.js';

function fake(existing: { mobile: string; fullName: string }[] = []) {
  const added: { mobile: string; fullName: string }[] = [];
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

await test('does not create a contact without a name', async () => {
  const { directory, added } = fake();
  await assert.rejects(() => ensureDirectoryMember(directory, '09121234567', ' '));
  assert.equal(added.length, 0);
});
