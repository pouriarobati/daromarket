import test from 'node:test';
import assert from 'node:assert/strict';
import {
  homepageCompositionExcess,
  homepageCompositionUsage,
  homepageSectionEffectiveLimit,
} from '@daromarket/api-contracts';

void test('landing rows budget the actual Landing items rather than an invisible Homepage item cap', () => {
  assert.equal(homepageSectionEffectiveLimit('landing_row', null), 6);
  assert.equal(
    homepageCompositionUsage([
      { sectionType: 'landing_row', maxItems: null, selectedItemCount: 10 },
    ]).mediaItems,
    10,
  );
  assert.equal(
    homepageCompositionUsage([{ sectionType: 'landing_row', maxItems: 6, selectedItemCount: 10 }])
      .mediaItems,
    10,
  );
  assert.equal(
    homepageCompositionUsage([{ sectionType: 'landing_row', maxItems: null, selectedItemCount: 0 }])
      .mediaItems,
    0,
  );
});

void test('Landing item accounting remains bounded by the internal media ceiling', () => {
  assert.equal(
    homepageCompositionUsage([
      { sectionType: 'landing_row', maxItems: null, selectedItemCount: 50 },
    ]).mediaItems,
    12,
  );
  assert.equal(
    homepageCompositionUsage([{ sectionType: 'landing_row', maxItems: null }]).mediaItems,
    6,
  );
});

void test('media-rich Homepage preserves the safety budget while fitting 52 configured items', () => {
  const usage = homepageCompositionUsage([
    ...[6, 10, 6, 6].map((selectedItemCount) => ({
      sectionType: 'landing_row' as const,
      maxItems: null,
      selectedItemCount,
    })),
    { sectionType: 'banner_list', maxItems: 6 },
    { sectionType: 'mega_banner', maxItems: 6, selectedItemCount: 6 },
    { sectionType: 'readings', maxItems: 8 },
    ...Array.from({ length: 4 }, () => ({
      sectionType: 'product_collection' as const,
      maxItems: 8,
    })),
  ]);
  assert.equal(usage.mediaItems, 52);
  assert.equal(homepageCompositionExcess(usage), null);
  assert.deepEqual(homepageCompositionExcess({ ...usage, mediaItems: 65 }), {
    budget: 'mediaItems',
    requested: 65,
    maximum: 64,
  });
});
