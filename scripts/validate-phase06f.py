"""Phase 06F informational PDP preservation/documentation gate."""
from pathlib import Path
import importlib.util
import re
import subprocess
import sys
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]
BASELINE = '8687259'
ALLOWED = {
    'README.md', 'docs/project-status.md',
    'docs/implementation/design-implementation-plan.md',
    'docs/implementation/phase-06f-pdp.md',
    'docs/testing/phase-06f-validation.md',
    'scripts/README.md', 'scripts/validate-phase06f.py',
    'scripts/foundation/test-storefront-shell.mjs',
    'scripts/foundation/e2e.mjs',
    'apps/storefront/app/layout.tsx',
    'apps/storefront/src/CommerceDocument.tsx',
    'apps/storefront/src/pdp/PdpPresentation.tsx',
    'apps/storefront/src/pdp/pdp.css',
    'apps/storefront/test/pdp.test.tsx',
    'apps/storefront/test/shell.test.ts',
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

    dependency_paths = [
        'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml',
        'apps/api/package.json', 'apps/storefront/package.json', 'apps/admin/package.json',
        'packages/api-contracts/package.json', 'packages/api-client/package.json',
        'packages/tooling/package.json',
    ]
    dependency_diff = git('diff', '--name-only', BASELINE, '--', *dependency_paths).decode().strip()
    assert not dependency_diff, 'Dependency drift: ' + dependency_diff

    owner_paths = ['apps/api', 'apps/admin', 'packages/api-contracts', 'packages/api-client']
    owner_diff = git('diff', '--name-only', BASELINE, '--', *owner_paths).decode().strip()
    assert not owner_diff, 'Owner/API drift: ' + owner_diff

    frozen_paths = [
        'apps/storefront/app/[...segments]/page.tsx',
        'apps/storefront/src/product-discovery/ProductCard.tsx',
        'apps/storefront/src/product-discovery/product-card.css',
        'apps/storefront/src/product-discovery/money.ts',
        'apps/storefront/src/plp/plp.css',
        'apps/storefront/test/plp.test.tsx',
    ]
    frozen_diff = git('diff', '--name-only', BASELINE, '--', *frozen_paths).decode().strip()
    assert not frozen_diff, '06D/06E surface drift: ' + frozen_diff

    commerce = read('apps/storefront/src/CommerceDocument.tsx')
    previous = git('show', BASELINE + ':apps/storefront/src/CommerceDocument.tsx').decode()
    assert commerce[commerce.index('export function CategoryContent'):] == previous[
        previous.index('export function CategoryContent'):
    ], 'Category/PLP renderer changed in 06F'

    pdp = read('apps/storefront/src/pdp/PdpPresentation.tsx')
    css = read('apps/storefront/src/pdp/pdp.css')
    tests = read('apps/storefront/test/pdp.test.tsx')
    shell_test = read('scripts/foundation/test-storefront-shell.mjs')

    for required in [
        "formatSellableToman", "parseIrrMoney", "data.skus.length !== 1",
        "InvalidProductPageIdentity", "InvalidProductPageSkuShape",
        "availabilityLabel", "validComparison", "MediaPlaceholder",
        "safeDerivative", "safeUrl", "pdp__purchase-note",
    ]:
        assert required in pdp, required

    assert not re.search(r'''["']use client["']|\buse(?:State|Effect|Memo|Callback)\b''', pdp)
    assert not re.search(r'\bNumber\s*\(|parseFloat\s*\(|parseInt\s*\(', pdp)
    assert '<button' not in pdp and 'AddToCart' not in pdp
    assert 'افزودن به سبد' not in pdp and 'خرید اکنون' not in pdp
    assert "parsed.protocol === 'https:'" in pdp
    assert "parsed.protocol === 'http:'" in pdp
    assert "parsed.username === ''" in pdp and "parsed.password === ''" in pdp
    assert 'formatSellableToman(offer.selling)' in pdp
    assert 'Number.isSafeInteger(value.width)' in pdp
    assert 'value.width > 0' in pdp and 'value.width <= 10_000' in pdp
    assert 'Number.isSafeInteger(value.height)' in pdp
    assert 'value.height > 0' in pdp and 'value.height <= 10_000' in pdp

    assert not re.search(r'#[0-9a-fA-F]{3,8}\b|\brgba?\(', css), 'PDP palette fork'
    assert re.findall(r'@media\s*\(min-width:\s*([^)]*)\)', css) == ['64rem']
    assert 'overflow-wrap: anywhere' in css
    assert '--layout-pdp-gap' in css and '--layout-image-ratio' in css
    for required in [
        'PDP renders exact Toman base price',
        'PDP keeps availability visible',
        'PDP shows only a truthful comparison',
        'PDP renders safe ready media',
        'PDP preserves optional Brand',
        'PDP rejects malformed essential identity',
    ]:
        assert required in tests, required
    assert "test-results/phase-06f" in shell_test
    assert 'pdpViewports' in shell_test
    assert 'PDP 320/390/768/1023/1024/1280' in shell_test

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

    subprocess.run(['git', 'diff', '--check'], cwd=ROOT, check=True)
    print(f'PASS: Phase 06F scope; {len(changed)} changed paths; dependency/API/backend freeze.')
    print('PASS: Category/PLP/ProductCard preserved; one-SKU informational PDP and central Toman boundary.')
    print(f'PASS: {links} local links/{anchors} anchors; git diff --check.')
    print('LIMIT: pinned local Playwright Chromium unavailable; targeted Chrome browser evidence is separate.')

if __name__ == '__main__':
    main()
