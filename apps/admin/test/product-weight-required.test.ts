import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('product creation requires gross shipping weight and source evidence', () => {
  const screen = readFileSync('src/CommerceApp.tsx', 'utf8');
  const contract = JSON.parse(
    readFileSync('../../packages/api-contracts/openapi.json', 'utf8'),
  ) as {
    components: { schemas: { ProductOnboardingCreate: { required: string[] } } };
  };
  assert.match(screen, /weightG: text\(d, 'weightG'\)/);
  assert.match(screen, /weightEvidenceSource: text\(d, 'weightEvidenceSource'\)/);
  assert.match(screen, /name="weightG"[\s\S]*?min="0\.001"[\s\S]*?required/);
  for (const field of ['initialStock', 'weightG', 'weightEvidenceSource', 'saleChannelMode'])
    assert.ok(contract.components.schemas.ProductOnboardingCreate.required.includes(field));
});
