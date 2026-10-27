import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProductPresentationSelector } from '../src/catalog/ProductPresentationSelector.js';
import { expandEditorAnchor, expandEditorDetails } from '../src/forms/expandEditorDetails.js';

await test('product create/edit expose all three presentation groups in the same selector', () => {
  const markup = renderToStaticMarkup(
    createElement(ProductPresentationSelector, { definitions: [] }),
  );
  for (const title of ['تگ‌های ویژگی', 'مشخصات کلیدی', 'لیبل‌های بازاریابی']) {
    assert.ok(markup.includes(title), title);
  }
  const css = readFileSync('src/styles/70-product-editor.css', 'utf8');
  assert.match(css, /\.presentation-selector\s*\{[^}]*grid-column: 1 \/ -1/);
  assert.match(css, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
});

await test('collapsible forms keep their fields mounted and reveal invalid controls', () => {
  const previousDetails = Object.getOwnPropertyDescriptor(globalThis, 'HTMLDetailsElement');
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  class FakeDetails {
    open = false;
    parentElement: FakeDetails | null;
    constructor(parent: FakeDetails | null = null) {
      this.parentElement = parent;
    }
  }
  const outer = new FakeDetails();
  const inner = new FakeDetails(outer);
  Object.defineProperty(globalThis, 'HTMLDetailsElement', {
    configurable: true,
    value: FakeDetails,
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { getElementById: (id: string) => (id === 'edit-section' ? outer : null) },
  });
  try {
    expandEditorDetails({ parentElement: inner } as unknown as Element);
    assert.equal(outer.open, true);
    assert.equal(inner.open, true);
    outer.open = false;
    expandEditorAnchor('edit-section');
    assert.equal(outer.open, true);
  } finally {
    if (previousDetails) Object.defineProperty(globalThis, 'HTMLDetailsElement', previousDetails);
    else Reflect.deleteProperty(globalThis, 'HTMLDetailsElement');
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

await test('admin product and merchandising editors use native details sections', () => {
  for (const file of [
    'src/CommerceApp.tsx',
    'src/merchandising/CollectionsAdmin.tsx',
    'src/merchandising/ContentResources.tsx',
    'src/merchandising/BrandEditor.tsx',
  ]) {
    const source = readFileSync(file, 'utf8');
    assert.match(source, /<details[^>]*editor-section--collapsible/, file);
    assert.match(source, /<summary className="editor-section__heading"/, file);
  }
  const form = readFileSync('src/forms/ActionForm.tsx', 'utf8');
  const merchandisingForm = readFileSync('src/merchandising/AdminUi.tsx', 'utf8');
  for (const source of [form, merchandisingForm]) {
    assert.match(source, /onInvalidCapture=/);
    assert.match(source, /expandEditorDetails\(control\)/);
  }
});
