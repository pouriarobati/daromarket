"""Public-only Store API source crosswalk for homepage category associations."""
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
BASE='https://daromarket.com/wp-json/wc/store/v1/products?per_page=100&page='

def page(n):
    u=BASE+str(n)
    with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Daromarket public taxonomy migration'}),timeout=40) as r:
        return json.load(r),int(r.headers.get('X-WP-TotalPages','0'))

first,pages=page(1)
if pages<12 or pages>30:raise ValueError(f'Unexpected product page count: {pages}')
with ThreadPoolExecutor(max_workers=4) as executor:
    tail=list(executor.map(page,range(2,pages+1)))
products=first+[p for group,_ in tail for p in group]
if len({p['id'] for p in products})!=len(products): raise ValueError('Duplicate source Product ID')
rows=[{'id':p['id'],'name':p['name'],'permalink':p['permalink'],
       'categoryIds':[c['id'] for c in p['categories']],
       'brandIds':[b['id'] for b in p['brands']]} for p in products]
out=ROOT/'.local/home-category-membership.json'
out.write_text(json.dumps({'source':'https://daromarket.com/','sourcePages':pages,'products':rows},ensure_ascii=False,indent=2),encoding='utf8')
print('Captured public products:',len(rows),'pages:',pages,'out:',out.name)
