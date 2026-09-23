"""Phase 06D Product Discovery preservation/documentation gate."""
from pathlib import Path
import importlib.util
import re
import subprocess
import sys
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]
BASELINE = '0465de8f5956e6d64e7af09a24ea7ff3a3e57fe1'
ALLOWED = {
    'AGENTS.md', 'README.md', 'docs/project-status.md',
    'docs/implementation/design-implementation-plan.md',
    'docs/implementation/phase-06d-product-discovery.md',
    'docs/testing/phase-06d-validation.md',
    'scripts/validate-phase06d.py',
    'scripts/foundation/test-storefront-product-discovery.mjs',
    'apps/storefront/app/layout.tsx',
    'apps/storefront/app/[...segments]/page.tsx',
    'apps/storefront/src/CommerceDocument.tsx',
    'apps/storefront/src/product-discovery/money.ts',
    'apps/storefront/src/product-discovery/ProductCard.tsx',
    'apps/storefront/src/product-discovery/product-card.css',
    'apps/storefront/test/product-discovery.fixture.tsx',
    'apps/storefront/test/product-discovery.test.tsx',
    'apps/storefront/test/shell.test.ts', 'apps/storefront/test/ui.test.ts',
    'apps/storefront/tsconfig.json', 'apps/storefront/tsconfig.test.json',
}

def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)

def names(value):
    return set(filter(None, value.decode('utf-8').split('\0')))

def read(name):
    return (ROOT / name).read_text(encoding='utf-8-sig')

def main():
    git('cat-file', '-e', BASELINE + '^{commit}')
    changed = names(git('diff', '--name-only', BASELINE, '-z')) | names(
        git('ls-files', '--others', '--exclude-standard', '-z')
    )
    assert changed <= ALLOWED, 'Out-of-scope: ' + repr(sorted(changed - ALLOWED))
    for name in ALLOWED:
        assert (ROOT / name).is_file(), 'Missing deliverable: ' + name

    dependency_paths = [
        'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml',
        'apps/api/package.json', 'apps/storefront/package.json', 'apps/admin/package.json',
        'packages/api-contracts/package.json', 'packages/api-client/package.json',
        'packages/tooling/package.json',
    ]
    dependency_diff = git('diff', '--name-only', BASELINE, '--', *dependency_paths).decode().strip()
    assert not dependency_diff, 'Dependency drift: ' + dependency_diff

    protected = names(git('ls-tree', '-r', '--name-only', '-z', BASELINE)) - ALLOWED
    docs = sorted(name for name in protected if name.startswith(('docs/', 'references/')))
    for start in range(0, len(docs), 80):
        batch = docs[start:start + 80]
        assert git('hash-object', '--', *batch) == git('hash-object', '--no-filters', '--', *batch)

    commerce = 'apps/storefront/src/CommerceDocument.tsx'
    previous = git('show', BASELINE + ':' + commerce).decode().replace('\r\n', '\n')
    current = read(commerce).replace('\r\n', '\n')
    start = previous.index('function Media')
    end = previous.index('export function CategoryContent')
    current_start = current.index('function Media')
    current_end = current.index('export function CategoryContent')
    assert current[current_start:current_end] == previous[start:end], 'PDP renderer changed in 06D'

    product_card = read('apps/storefront/src/product-discovery/ProductCard.tsx')
    route_page = read('apps/storefront/app/[...segments]/page.tsx')
    money = read('apps/storefront/src/product-discovery/money.ts')
    css = read('apps/storefront/src/product-discovery/product-card.css')
    assert 'components[\'schemas\'][\'ProductCard\']' not in product_card
    assert "S['ProductCard']" in product_card
    assert not re.search(r'''["']use client["']|\buse(?:State|Effect|Memo|Callback)\b''', product_card)
    assert not re.search(r'\bNumber\s*\(|parseFloat\s*\(|parseInt\s*\(', money)
    assert 'BigInt' in money and "Intl.NumberFormat('fa-IR'" in money
    assert "typeof value !== 'object'" in money and 'value === null' in money
    assert "typeof value.minor !== 'string'" in money
    assert 'value.minor.length > 38' in money
    assert 'formatSellableToman' in product_card and 'parseIrrMoney' in product_card
    assert "currentOffer.taxStatus === 'not_calculated'" in product_card
    assert 'Array.isArray(value.derivatives)' in product_card
    assert 'value.derivatives.every(isMediaDerivative)' in product_card
    assert 'isAbsoluteHttpUrl' in product_card
    assert r"/[\s\u0000-\u001f\u007f,]/u.test(value)" in product_card
    assert "parsed.protocol === 'https:'" in product_card
    assert "parsed.protocol === 'http:'" in product_card
    assert 'Number.isSafeInteger(value.width)' in product_card
    assert 'value.width > 0' in product_card and 'value.width <= 10_000' in product_card
    assert 'Number.isSafeInteger(value.height)' in product_card
    assert 'value.height > 0' in product_card and 'value.height <= 10_000' in product_card
    assert "reportContractViolation(productId, requestId, 'invalid-media')" in product_card
    assert 'requestId: safeRequestId(requestId)' in product_card
    assert 'media === null' in product_card
    assert 'product.brand !== null' in product_card
    assert 'currentOffer.selling !== null' in product_card
    assert 'currentOffer.comparison !== null' in product_card
    assert 'isSaleEligibilityStatus' in product_card
    assert "'invalid-sale-eligibility'" in product_card
    assert 'srcSet={fallbackSrcSet || undefined}' in product_card
    assert "(min-width: 80rem) 12.5rem, (min-width: 64rem) 25vw, (min-width: 48rem) 33.333vw, (min-width: 21rem) calc(50vw - 3rem - 2px), calc(100vw - 3.5rem - 2px)" in product_card
    assert "hasSafeIdentity(product: S['ProductCard']): boolean" in product_card
    assert 'isRecord(product) &&' in product_card
    assert 'hasSafePath(product.path)' in product_card
    assert "client.request('storefront.category'" in route_page
    assert "response.headers.get('x-request-id')" in route_page
    assert 'requestId={requestId}' in current
    assert 'productListKey(product, index)' in current
    assert "return `invalid-product-${index}`" in current
    assert re.search(r'\.product-card__price bdi,\s*\.product-card__comparison bdi\s*\{[^}]*overflow-wrap:\s*anywhere;', css, re.S)
    assert not re.search(r'#[0-9a-fA-F]{3,8}\b|\brgba?\(', css), 'Local palette fork'
    assert '--focus-ring-width' not in css and '--focus-ring-offset' not in css
    assert '.product-card__link:focus-visible' not in css
    assert re.findall(r'@media\s*\(min-width:\s*([^)]*)\)', css) == ['48rem', '64rem', '80rem']
    for forbidden in ['تخفیف', 'Bestseller', 'Popular', 'Featured', 'Recommended']:
        assert forbidden not in product_card, forbidden

    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location('phase06a2', ROOT / 'scripts/validate-phase06a2.py')
    historical = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(historical)
    all_files = names(git('ls-files', '--cached', '--others', '--exclude-standard', '-z'))
    links = anchors = 0
    anchor_cache = {}
    for name in sorted(path for path in all_files if path.endswith('.md')):
        content = read(name)
        assert len(re.findall(r'^```', content, re.M)) % 2 == 0, name
        for target in re.findall(r'\[[^\]]*\]\(([^)]+)\)', content):
            parsed = urllib.parse.urlsplit(target.strip('<>'))
            if parsed.scheme or target.startswith('//'):
                continue
            path = ((ROOT / name).parent / urllib.parse.unquote(parsed.path)).resolve() if parsed.path else ROOT / name
            assert path.exists(), f'Broken link: {name} -> {target}'
            links += 1
            if parsed.fragment and path.suffix == '.md':
                if path not in anchor_cache:
                    anchor_cache[path] = historical.anchors(path.read_text(encoding='utf-8-sig'))
                assert urllib.parse.unquote(parsed.fragment) in anchor_cache[path], target
                anchors += 1
        if name in ALLOWED:
            for line in content.splitlines():
                assert line == line.rstrip(), 'Trailing whitespace: ' + name

    subprocess.run(['git', 'diff', '--check'], cwd=ROOT, check=True)
    print(f'PASS: baseline/scope; {len(changed)} scoped paths; dependency freeze; protected documentation bytes.')
    print('PASS: PDP preserved; generated ProductCard input; exact Toman boundary; no clientification/palette/breakpoint drift.')
    print(f'PASS: {links} local links/{anchors} anchors; git diff --check.')
    print('LIMIT: runtime/browser results are recorded separately in docs/testing/phase-06d-validation.md.')

if __name__ == '__main__':
    main()
