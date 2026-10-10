import { localEnvironment } from './process.mjs';
import { loadBackendConfig } from '../../apps/api/dist/config/environment.js';
import { NikSmsHttpDirectory } from '../../apps/api/dist/modules/customer/niksms-http.js';
import {
  ensureDirectoryMember,
  directoryName,
} from '../../apps/api/dist/modules/customer/niksms-directory.js';

const create = process.argv.slice(2).includes('--create-test-contact');
if (process.argv.slice(2).some((arg) => arg !== '--create-test-contact')) {
  throw new Error('Usage: node scripts/foundation/niksms-local-smoke.mjs [--create-test-contact]');
}

const config = loadBackendConfig(await localEnvironment('worker'));
if (config.environment !== 'development') {
  throw new Error('NikSMS local smoke test is restricted to development');
}
if (!config.niksms.enabled || !config.niksms.testMobile) {
  throw new Error('Set NikSMS credentials, enable the worker, and configure a test mobile');
}

const directory = new NikSmsHttpDirectory(config.niksms);
const matches = (await directory.listGroups()).filter(
  (group) => group.name.trim() === directoryName,
);
if (matches.length !== 1) throw new Error('NikSMS test contact group missing or ambiguous');
const group = matches[0];
const members = await directory.listMembers(group.id);
console.log('NikSMS connection: authenticated and target group found');
console.log('NikSMS directory member listing: success (' + members.length + ' contacts)');
if (create) {
  // The validated allowlisted test number is the only contact that can be created.
  // No FullName placeholder is used.
  const status = await ensureDirectoryMember(directory, config.niksms.testMobile, null);
  console.log('Test contact: ' + status + ' (FullName omitted)');
} else {
  console.log(
    'Read-only check complete. Use --create-test-contact to test one allowlisted number.',
  );
}
