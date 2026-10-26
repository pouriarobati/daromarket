import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');

await test('desktop footer reveals closed <details> content instead of an unreachable heading', () => {
  const shell = read('src/shell/shell.css');

  assert.ok(shell.includes('@supports selector(::details-content)'));
  assert.ok(shell.includes('.shell-footer__group::details-content'));
  assert.ok(shell.includes('content-visibility: visible'));
  // Display on the list cannot reveal a closed <details>; that was the regression.
  assert.ok(!shell.includes('.shell-footer__group:not([open]) > ul'));
  // Disabling the summary is only allowed where the content is revealed by CSS.
  const disabled = shell.indexOf(
    'pointer-events: none;',
    shell.indexOf('.shell-footer__group > summary'),
  );
  assert.ok(disabled > shell.indexOf('@supports selector(::details-content)'));
});

await test('account styles only use defined design tokens', () => {
  const account = read('src/account/account.css');
  const tokens = read('src/ui/tokens.css');

  assert.doesNotMatch(account, /var\(--ui-/);
  for (const name of new Set(account.match(/var\(--[a-z0-9-]+/g) ?? [])) {
    const token = name.slice(4);
    assert.ok(tokens.includes(token + ':'), token + ' must be defined in tokens.css');
  }
});

await test('login form uses the shared button primitives and a bordered field', () => {
  const client = read('src/account/AccountClient.tsx');
  const login = client.slice(
    client.indexOf('export function LoginForm'),
    client.indexOf('export function AccountPage'),
  );
  const account = read('src/account/account.css');

  assert.equal(login.match(/<button type="submit" className="ui-button"/g)?.length, 2);
  assert.ok(login.includes('className="ui-button ui-button--secondary"'));
  assert.ok(account.includes('border: var(--border-width) solid var(--color-control-border);'));
});

await test('footer includes production Rezi and pharmacy license next to the existing ENAMAD link', () => {
  const footer = read('src/shell/StorefrontFooter.tsx');
  const styles = read('src/shell/shell.css');

  for (const filename of ['rezi-production.webp', 'pharmacy-license-production.jpg']) {
    assert.ok(readFileSync('public/trust/' + filename).byteLength > 1_000);
    assert.ok(footer.includes('/trust/' + filename));
  }
  assert.ok(
    footer.includes('href="https://trustseal.enamad.ir/?id=57633&Code=jBvEnopWwjrbhAHStPfd"'),
  );
  assert.ok(footer.includes('className="shell-footer__trust-emblems"'));
  assert.ok(footer.includes('className="shell-footer__license"'));
  assert.ok(styles.includes('grid-template-columns: 5.5rem 7.5rem;'));
  assert.ok(styles.includes('grid-column: 1 / -1;'));
});
