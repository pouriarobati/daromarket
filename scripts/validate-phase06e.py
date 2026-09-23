"""Phase 06E supported PLP preservation/documentation gate."""
from pathlib import Path
import importlib.util
import re
import subprocess
import sys
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]
BASELINE = '1c7f93e'
ALLOWED = {
    'README.md', 'docs/project-status.md',
    'docs/implementation/design-implementation-plan.md',
    'docs/implementation/phase-06e-plp.md',
    'docs/testing/phase-06e-validation.md',
    'scripts/README.md', 'scripts/validate-phase06e.py',
    'scripts/foundation/test-storefront-shell.mjs',
    'apps/storefront/app/layout.tsx',
    'apps/storefront/app/[...segments]/page.tsx',
    'apps/storefront/src/CommerceDocument.tsx',
    'apps/storefront/src/plp/plp.css',
    'apps/storefront/test/plp.test.tsx',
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

    product_paths = [
        'apps/storefront/src/product-discovery/ProductCard.tsx',
        'apps/storefront/src/product-discovery/product-card.css',
        'apps/storefront/src/product-discovery/money.ts',
    ]
    assert not git('diff', '--name-only', BASELINE, '--', *product_paths).decode().strip()

    commerce = read('apps/storefront/src/CommerceDocument.tsx')
    previous = git('show', BASELINE + ':apps/storefront/src/CommerceDocument.tsx').decode()
    assert commerce[:commerce.index('export function CategoryContent')] == previous[
        :previous.index('export function CategoryContent')
    ], 'PDP renderer changed in 06E'

    route = read('apps/storefront/app/[...segments]/page.tsx')
    css = read('apps/storefront/src/plp/plp.css')
    test = read('apps/storefront/test/plp.test.tsx')
    shell_test = read('scripts/foundation/test-storefront-shell.mjs')

    for required in [
        'className="plp"', 'data.pageInfo', 'formatFaInteger(total)',
        'className="product-grid"', 'plp__empty', 'aria-current="page"',
        'categoryPageHref(data.seo.path', 'pageCount > 1',
    ]:
        assert required in commerce, required

    for forbidden in ['FilterDrawer', 'FilterGroups', 'FilterChips', 'SortControl']:
        assert forbidden not in commerce, forbidden

    assert "route.kind === 'product'" in route
    assert '? hasPage' in route
    assert "hasSelected || !/^[1-9][0-9]{0,3}$/.test(page)" in route
    assert "query['page'] !== undefined" in route
    assert "query['selectedSkuId'] !== undefined" in route
    assert "client.request('storefront.category'" in route

    assert not re.search(r'#[0-9a-fA-F]{3,8}\b|\brgba?\(', css), 'PLP palette fork'
    assert '@media' not in css, 'PLP introduced a local breakpoint'
    for token in ['--layout-section-gap', '--control-min-block-size', '--color-border']:
        assert token in css, token
    assert 'PLP renders localized count' in test
    assert 'PLP empty category is distinct' in test
    assert '/category/?selectedSkuId=00000000-0000-4000-8000-000000000000' in shell_test
    assert "['/product/?page=2', 404]" in shell_test
    assert "test-results/phase-06e" in shell_test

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
    print(f'PASS: Phase 06E scope; {len(changed)} changed paths; dependency/API/backend freeze.')
    print('PASS: PDP/ProductCard preserved; supported PLP hierarchy/count/empty/pagination/query ownership.')
    print(f'PASS: {links} local links/{anchors} anchors; git diff --check.')
    print('LIMIT: pinned local Playwright Chromium unavailable; targeted Chrome browser evidence is separate.')

if __name__ == '__main__':
    main()
