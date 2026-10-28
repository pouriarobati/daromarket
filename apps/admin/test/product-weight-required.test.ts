import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('product onboarding allows activation without shipping weight but preserves verified weight fields', () => {
  const screen = readFileSync('src/CommerceApp.tsx', 'utf8');
  const contract = JSON.parse(
    readFileSync('../../packages/api-contracts/openapi.json', 'utf8'),
  ) as {
    components: {
      schemas: {
        ProductOnboardingCreate: {
          required: string[];
          properties: Record<string, { pattern?: string; minLength?: number }>;
        };
      };
    };
  };
  const onboarding = contract.components.schemas.ProductOnboardingCreate;
  assert.ok(onboarding.required.includes('initialStock'));
  assert.ok(onboarding.required.includes('saleChannelMode'));
  assert.ok(!onboarding.required.includes('weightG'));
  assert.ok(!onboarding.required.includes('weightEvidenceSource'));
  const verifiedWeight = onboarding.properties.weightG;
  const evidence = onboarding.properties.weightEvidenceSource;
  assert.ok(verifiedWeight);
  assert.ok(evidence);
  assert.ok(verifiedWeight.pattern);
  assert.equal(evidence.minLength, 8);

  assert.match(screen, /weightG: text\(d, 'weightG'\)/);
  assert.match(screen, /weightEvidenceSource: text\(d, 'weightEvidenceSource'\)/);
  assert.match(screen, /text\(d, 'weightG'\) \|\| text\(d, 'weightEvidenceSource'\)/);
  const weightInput = screen.match(/<input\s+name="weightG"[\s\S]*?\/>/)?.[0];
  const evidenceInput = screen.match(/<input\s+name="weightEvidenceSource"[\s\S]*?\/>/)?.[0];
  assert.ok(weightInput);
  assert.ok(evidenceInput);
  assert.match(weightInput, /min="0\.001"/);
  assert.doesNotMatch(weightInput, /\brequired\b/);
  assert.doesNotMatch(evidenceInput, /\brequired\b/);
});
