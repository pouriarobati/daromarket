"""Phase 06G supported Homepage preservation/documentation gate."""
from pathlib import Path
import importlib.util
import re
import subprocess
import sys
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]
BASELINE = '0fa31c9'
ALLOWED = {
    'README.md', 'docs/project-status.md',
    'docs/implementation/design-implementation-plan.md',
    'docs/implementation/phase-06g-homepage.md',
    'docs/testing/phase-06g-validation.md',
    'scripts/README.md', 'scripts/validate-phase06g.py',
    'scripts/foundation/test-storefront-shell.mjs',
    'scripts/foundation/e2e.mjs',
    'apps/storefront/app/page.tsx',
    'apps/storefront/app/layout.tsx',
    'apps/storefront/src/home/Homepage.tsx',
    'apps/storefront/src/home/homepage.css',
    'apps/storefront/test/home.test.tsx',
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
    assert not git('diff', '--name-only', BASELINE, '--', *dependency_paths).decode().strip()

    owner_paths = ['apps/api', 'apps/admin', 'packages/api-contracts', 'packages/api-client']
    assert not git('diff', '--name-only', BASELINE, '--', *owner_paths).decode().strip()

    frozen_paths = [
        'apps/storefront/app/[...segments]/page.tsx',
        'apps/storefront/src/CommerceDocument.tsx',
        'apps/storefront/src/product-discovery',
        'apps/storefront/src/plp',
        'apps/storefront/src/pdp',
        'apps/storefront/test/plp.test.tsx',
        'apps/storefront/test/pdp.test.tsx',
    ]
    frozen_diff = git('diff', '--name-only', BASELINE, '--', *frozen_paths).decode().strip()
    assert not frozen_diff, 'Completed Storefront surface drift: ' + frozen_diff

    page = read('apps/storefront/app/page.tsx')
    home = read('apps/storefront/src/home/Homepage.tsx')
    css = read('apps/storefront/src/home/homepage.css')
    tests = read('apps/storefront/test/home.test.tsx')
    shell_test = read('scripts/foundation/test-storefront-shell.mjs')

    assert "call('storefront.navigation')" in page
    assert 'storefront.home' not in page
    assert '<Homepage navigation={navigation} />' in page

    for required in [
        'navigation.categories.length', 'navigation.categories.map',
        'className="home__category-link"', 'href={category.path}',
        'دسته‌بندی برای نمایش نیست', 'className="home__empty"',
        'id="categories"', 'tabIndex={-1}',
    ]:
        assert required in home, required

    for forbidden in [
        '.sort(', '.filter(', '.slice(', 'ProductCard', 'Search',
        'Bestseller', 'Popular', 'Featured', 'Recommended',
        'تخفیف', 'پرفروش', 'کمپین',
    ]:
        assert forbidden not in home, forbidden

    assert not re.search(r'''["']use client["']|\buse(?:State|Effect|Memo|Callback)\b''', home)
    assert not re.search(r'#[0-9a-fA-F]{3,8}\b|\brgba?\(', css), 'Homepage palette fork'
    assert '@media' not in css, 'Homepage introduced a local breakpoint'
    assert 'var(--control-min-block-size)' in css
    assert 'var(--color-border)' in css and 'var(--color-surface)' in css

    assert 'Homepage renders published navigation categories in API order' in tests
    assert 'Homepage omits unsupported merchandising and interaction' in tests
    assert 'Homepage renders a successful empty category state' in tests
    assert "test-results/phase-06g" in shell_test
    assert 'homeViewports' in shell_test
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
    print(f'PASS: Phase 06G scope; {len(changed)} changed paths; dependency/API/backend freeze.')
    print('PASS: completed Storefront surfaces preserved; API-ordered supported Homepage with no invented merchandising.')
    print(f'PASS: {links} local links/{anchors} anchors; git diff --check.')
    print('LIMIT: Home SEO/composition DTO absent; root canonical/editorial metadata not invented.')

if __name__ == '__main__':
    main()
