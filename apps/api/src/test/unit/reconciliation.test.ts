import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';

await test('reconciliation report is read-only and requires all authoritative domain reads', () => {
  const path = document.paths['/api/v1/admin/operations/reconciliation'] as unknown as Record<
    string,
    unknown
  >;
  const operation = path['get'] as
    { operationId?: string; 'x-capabilities'?: readonly string[] } | undefined;
  assert.ok(operation);
  assert.equal(operation.operationId, 'admin.operations.reconciliation');
  assert.deepEqual(operation['x-capabilities'], ['order.read', 'payment.read', 'inventory.read']);
  assert.equal(path['post'], undefined);
  assert.equal(path['patch'], undefined);
  assert.equal(path['delete'], undefined);
});

await test('reconciliation exposes only the bounded expired-reservation repair', () => {
  const path = document.paths[
    '/api/v1/admin/operations/reconciliation/reservations/{id}/expire'
  ] as unknown as Record<string, unknown>;
  const operation = path['post'] as
    { operationId?: string; 'x-capabilities'?: readonly string[] } | undefined;
  assert.ok(operation);
  assert.equal(operation.operationId, 'admin.operations.reconciliation.expireReservation');
  assert.deepEqual(operation['x-capabilities'], ['order.read', 'inventory.adjust']);
  assert.equal(path['put'], undefined);
  assert.equal(path['patch'], undefined);
  assert.equal(path['delete'], undefined);

  const action = document.components.schemas.ReconciliationRepairAction;
  assert.deepEqual(action.enum, ['expire_reservation']);
});

await test('reconciliation issue codes are finite and operational only', () => {
  const codes = document.components.schemas.ReconciliationIssueCode.enum;
  assert.deepEqual(codes, [
    'stale_held_reservation',
    'order_reservation_mismatch',
    'paid_reservation_not_committed',
    'unpaid_committed_reservation',
    'payment_order_state_mismatch',
    'payment_amount_mismatch',
    'captured_attempt_payment_mismatch',
    'inventory_reserved_balance_mismatch',
  ]);
});
