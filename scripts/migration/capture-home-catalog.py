"""Capture public Store API records that back the observed home sections."""
import json
import urllib.request
from pathlib import Path
from urllib.parse import urlparse, unquote

BASE = 'https://daromarket.com/wp-json/wc/store/v1/'
ROOT = Path(__file__).resolve().parents[2]
HOME = json.loads((ROOT/'references/current-site/homepage-2026-10-11.json').read_text(encoding='utf8'))

def request(resource):
    url = BASE + resource
    response = urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Daromarket public homepage migration audit'}),timeout=30)
    if response.status!=200: raise ValueError(f'{resource}: {response.status}')
    return json.load(response)

def all_pages(resource):
    result=[]
    for page in range(1,12):
        current=request(f'{resource}?per_page=100&hide_empty=false&page={page}')
        result.extend(current)
        if len(current)<100: return result
    raise ValueError('Public taxonomy exceeds bounded pagination limit')

def key(url):
    return unquote(urlparse(url or '').path.rstrip('/')).lower()

products = request('products?per_page=25&orderby=date&order=desc')
brands = all_pages('products/brands')
categories = all_pages('products/categories')
by_product={key(row['permalink']):row for row in products}
by_brand={key(row['permalink']):row for row in brands}
by_category={key(row['permalink']):row for row in categories}
new=[]
for index, image in enumerate(HOME['sections'][7]['images']):
    row=by_product.get(key(image['targetUrl']))
    if row is None or row['type'] != 'simple':
        raise ValueError(f'Missing or unsupported source Product at position {index}: {image["targetUrl"]}')
    price=row['prices'];
    if price['currency_code'] != 'IRT' or price['currency_minor_unit'] != 0:
        raise ValueError('Unexpected currency units for Product '+str(row['id']))
    new.append({'id':row['id'],'name':row['name'],'permalink':row['permalink'],
      'shortDescription':row['short_description'],'description':row['description'],
      'imageUrls':[im['src'] for im in row['images']],
      'brands':row['brands'],'categories':row['categories'],
      'priceToman':int(price['price']),'regularPriceToman':int(price['regular_price']),
      'isInStock':row['is_in_stock'],'weight':row['weight'],
      'sku':row['sku'],'type':row['type']})
if len(new)!=12 or len({p['id'] for p in new}) != 12: raise ValueError('Unexpected new-products cardinality')
links={}
for position in [0,4,5,8]:
    section=HOME['sections'][position]
    result=[]
    for index, image in enumerate(section['images']):
        dest=image['targetUrl']
        candidate=(by_brand if position==4 else by_category).get(key(dest))
        result.append({'index':index,'sourceUrl':image['sourceUrl'],'url':dest,
          'wpRecord':candidate})
    links[str(position)]=result
category_by_id={c['id']:c for c in categories}
# The legacy L-carnitine tile has a '#', but the public category is present.
alternative = request('products/categories?search=%DA%A9%D8%A7%D8%B1%D9%86%DB%8C%D8%AA%DB%8C%D9%86&per_page=100')
exact = [c for c in alternative if 'L-Carnitine' in c['name']]
if len(exact)==1:
    links['5'][2]['suggestedRecord']=exact[0]
    links['5'][2]['suggestionStatus']='inferred_from_matching_taxonomy_not_source_link'
needed=set()
for section in ['0','5','8']:
    for item in links[section]:
        rec=item.get('wpRecord') or item.get('suggestedRecord')
        while rec and rec['id'] not in needed:
            needed.add(rec['id'])
            rec=category_by_id.get(rec['parent']) if rec.get('parent') else None
category_nodes=[category_by_id[x] for x in sorted(needed) if x in category_by_id]
out={'source':'https://daromarket.com/','captureDate':'2026-10-11',
    'products':new,'homeLinks':links,'categoryNodes':category_nodes,
    'brandCount':len(brands),'categoryCount':len(categories)}
dst=ROOT/'references/current-site/home-catalog-2026-10-11.json'
dst.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print('Capture complete:', len(new),'products,',len(brands),'brands,',len(categories),'categories')
for position,rows in links.items():
    print('section',position,'mapped',sum(1 for x in rows if x['wpRecord']), 'of',len(rows))
