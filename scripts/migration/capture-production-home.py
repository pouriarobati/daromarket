"""Capture the public Daromarket homepage into a reviewable, ordered inventory.

Requires beautifulsoup4; reads a saved public HTML response, never admin credentials.
Run: python scripts/migration/capture-production-home.py .local/daromarket-production-home.html
"""
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit, unquote
from bs4 import BeautifulSoup

SECTION_TYPES = ['goal_navigation', 'mega_banner', 'banner_list', 'product_collection',
                 'brand_row', 'sports_categories', 'new_products_heading',
                 'new_products', 'goal_navigation', 'product_collection',
                 'product_collection', 'readings_heading', 'readings',
                 'social_banners', 'trust', 'footer']

def media_item(img):
    parent = img.find_parent('a')
    if parent is None:
        # Woodmart renders promo-banner links as sibling overlays, not image ancestors.
        banner = img.find_parent(class_='promo-banner')
        if banner is not None:
            parent = banner.find('a', href=True)
    if parent is None:
        carousel = img.find_parent(class_='wd-carousel-item')
        if carousel is not None:
            parent = carousel.find('a', href=True)
    src = img.get('data-src') or img.get('src') or ''
    return {'sourceUrl': src, 'alt': img.get('alt') or '',
            'sourcePath': unquote(urlsplit(src).path),
            'targetUrl': parent.get('href') if parent else None}

def section_entry(node):
    heading = node.find(['h3', 'h4', 'h5'])
    link = heading.find_parent('a') if heading else None
    if link is None:
        link = node.find('a', href=True)
    return {'title': heading.get_text(' ', strip=True) if heading else None,
            'targetUrl': link.get('href') if link else None}

def snapshot(html):
    soup = BeautifulSoup(html, 'html.parser')
    sections = soup.select('.elementor-top-section')
    if len(sections) != len(SECTION_TYPES):
        raise ValueError(f'Expected {len(SECTION_TYPES)} sections, found {len(sections)}; review layout before import')
    output = []
    for pos, (kind, section) in enumerate(zip(SECTION_TYPES, sections)):
        headings = [h.get_text(' ', strip=True) for h in section.select('h2,h3,h4')]
        cards = [section_entry(card) for card in section.select('.wd-carousel-item')]
        cards = [card for card in cards if card['title']]
        images = [media_item(img) for img in section.select('img')]
        output.append({'position': pos, 'sourceKind': kind,
                       'title': next((h for h in headings if h), None),
                       'headings': headings if kind in ('brand_row', 'sports_categories') else [],
                       'images': images, 'productCards': cards})
    return {'source': 'https://daromarket.com/', 'captureDate': '2026-10-11',
            'status': 'observed_from_public_html', 'sections': output}

if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: capture-production-home.py saved-public-homepage.html')
    raw = Path(sys.argv[1]).read_text(encoding='utf-8')
    document = snapshot(raw)
    destination = Path('references/current-site/homepage-2026-10-11.json')
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(document, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(document["sections"])} sections saved to {destination}')
