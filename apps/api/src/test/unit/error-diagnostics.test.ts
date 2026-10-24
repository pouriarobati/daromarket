import assert from 'node:assert/strict';
import test from 'node:test';
import { safeDiagnosticCode } from '../../foundation/error-diagnostics.js';

await test('unexpected errors yield fixed, non-sensitive diagnostic codes', () => {
  assert.equal(
    safeDiagnosticCode(new Error('Response contract failure')),
    'ResponseContractFailure',
  );
  assert.equal(
    safeDiagnosticCode(Object.assign(new Error('secret query'), { code: '23502' })),
    'SQLSTATE_23502',
  );
  assert.equal(
    safeDiagnosticCode(Object.assign(new Error('sensitive details'), { code: 'unsafe-value' })),
    'UnhandledException',
  );
  assert.equal(safeDiagnosticCode(new Error('private request data')), 'UnhandledException');
});
