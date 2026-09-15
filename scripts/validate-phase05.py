"""Phase 05 source preservation and document checks; runtime gates remain pnpm check."""
import hashlib
import json
import pathlib
import re
import subprocess
import urllib.parse

ROOT=pathlib.Path(__file__).resolve().parents[1]
NAV={'AGENTS.md','README.md','docs/project-status.md','docs/decisions/README.md','docs/testing/README.md','scripts/README.md','references/external/README.md'}

def main():
    snapshot=json.loads((ROOT/'docs/testing/phase-04-input-snapshot.json').read_text('utf-8-sig'))
    count=0
    for row in snapshot['files']:
        if row['path'] in NAV:
            continue
        content=(ROOT/row['path']).read_bytes()
        assert hashlib.sha256(content).hexdigest()==row['sha256'],row['path']
        filtered=subprocess.check_output(['git','hash-object','--stdin','--path='+row['path']],input=content,cwd=ROOT)
        raw=subprocess.check_output(['git','hash-object','--stdin','--no-filters'],input=content,cwd=ROOT)
        assert filtered==raw,row['path']
        count+=1
    assert hashlib.sha256((ROOT/'references/external/phase-05-request.original.txt').read_bytes()).hexdigest()=='f980b53f7df5ac6623922de643f79c0a71832ad9f9d1e95d2b0f5bf9d8c0b575'
    names=subprocess.check_output(['git','ls-files','--cached','--others','--exclude-standard','-z'],cwd=ROOT).decode().split('\0')
    links=0
    for name in set(names):
        if not name.endswith('.md'):
            continue
        path=ROOT/name;text=path.read_text('utf-8-sig')
        assert len(re.findall(r'^```',text,re.M))%2==0,name
        for target in re.findall(r'\[[^\]]*\]\(([^)]+)\)',text):
            target=target.strip('<>');parsed=urllib.parse.urlsplit(target)
            if parsed.scheme or target.startswith('#'):
                continue
            assert (path.parent/urllib.parse.unquote(parsed.path)).resolve().exists(),name+' -> '+target
            links+=1
    assert {p.name for p in (ROOT/'apps').iterdir() if p.is_dir()}=={'api','storefront','admin'}
    assert {p.name for p in (ROOT/'packages').iterdir() if p.is_dir()}=={'api-contracts','api-client','tooling'}
    contract=json.loads((ROOT/'packages/api-contracts/openapi.json').read_text('utf-8'))
    assert all(path.startswith(('/api/v1/admin/','/api/v1/storefront/','/api/v1/health/')) for path in contract['paths'])
    assert not any(re.search(r'/customers|/cart|/checkout|/orders|/payments',path) for path in contract['paths'])
    subprocess.run(['git','diff','--check'],cwd=ROOT,check=True)
    print(f'PASS {count} protected inputs, Phase 05 brief, {links} documentation links and authorized application/API scope')

if __name__=='__main__':
    main()
