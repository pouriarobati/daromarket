"""Bounded, read-only Phase 01 evidence capture; Python standard library only.

Usage: python scripts/capture-current-site.py PLAN.json
Plan: [{"id": "E001", "url": "https://daromarket.com/robots.txt", "kind":
"robots", "source": "Phase 01 brief"}]. Kinds: robots, sitemap, page.
Never submits forms, persists cookies, crawls action links, or follows external hosts.
"""
import datetime
import hashlib
import html.parser
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "references" / "current-site" / "captures"
ALLOWED_HOSTS = {"daromarket.com", "www.daromarket.com"}
UNSAFE_KEYS = {"add-to-cart", "remove_item", "add_to_wishlist", "wc-ajax", "action", "logout", "_wpnonce"}


def safe_url(url):
    parsed = urllib.parse.urlsplit(url)
    keys = {key.lower() for key, _ in urllib.parse.parse_qsl(parsed.query)}
    return (parsed.scheme in {"http", "https"} and parsed.hostname in ALLOWED_HOSTS
            and not parsed.username and not parsed.password and not keys & UNSAFE_KEYS
            and not re.search(r"/(wp-admin|wp-json|wp-login\.php|logout|customer-logout)(/|$)", parsed.path))


def public_url(url):
    parsed = urllib.parse.urlsplit(url)
    query = [(k, v) for k, v in urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
             if not re.search(r"nonce|token|key|password|secret", k, re.I)]
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path,
                                   urllib.parse.urlencode(query), parsed.fragment))


class Redirects(urllib.request.HTTPRedirectHandler):
    def __init__(self):
        self.chain = []

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not safe_url(newurl):
            raise ValueError("Redirect outside allowed public routes")
        self.chain.append({"from": public_url(req.full_url), "status": code, "to": public_url(newurl)})
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class Page(html.parser.HTMLParser):
    def __init__(self, base):
        super().__init__(convert_charrefs=True)
        self.base = base
        self.title = []
        self.meta = {}
        self.canonicals = []
        self.headings = []
        self.links = []
        self.forms = []
        self.images = []
        self.resources = []
        self.ld = []
        self.text = []
        self.tags = []
        self.anchor = None
        self.heading = None
        self.form = None
        self.script_type = ""
        self.script_data = []
        self.lang = None
        self.direction = None
        self.tables = []
        self.table = None
        self.row = None
        self.cell = None
        self.display_values = []
        self.display = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag not in {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}:
            self.tags.append(tag)
        if tag == "html":
            self.lang, self.direction = a.get("lang"), a.get("dir")
        if tag == "table":
            self.table = {"class": a.get("class", ""), "rows": []}
            self.tables.append(self.table)
        if tag == "tr" and self.table is not None:
            self.row = []
        if tag in {"th", "td"} and self.row is not None:
            self.cell = []
        classes = set(a.get("class", "").split())
        if classes & {"price", "sku", "stock", "product_meta", "woocommerce-breadcrumb"}:
            self.display.append({"depth": len(self.tags), "class": a.get("class", ""), "text": []})
        if tag == "meta":
            key = a.get("name") or a.get("property")
            if key and not re.search(r"token|nonce|key", key, re.I):
                self.meta[key] = a.get("content", "")
        if tag == "link" and "canonical" in a.get("rel", "").split():
            self.canonicals.append(a.get("href"))
        if tag == "a":
            self.anchor = {"url": public_url(urllib.parse.urljoin(self.base, a.get("href", ""))), "text": [], "rel": a.get("rel", "")}
        if re.fullmatch(r"h[1-6]", tag):
            self.heading = {"level": tag, "text": []}
        if tag == "form":
            self.form = {"action": public_url(urllib.parse.urljoin(self.base, a.get("action", ""))), "method": a.get("method", "get"), "fields": []}
            self.forms.append(self.form)
        if tag in {"input", "select", "textarea", "button", "option"} and self.form is not None:
            field = {k: a[k] for k in ("name", "type", "placeholder", "required", "min", "max", "step") if k in a}
            if tag == "option":
                field["value"] = a.get("value", "")
            if a.get("type") == "hidden" and a.get("name") in {"post_type", "product_cat"}:
                field["value"] = a.get("value", "")
                self.form["fields"].append({"tag": tag, **field})
            elif a.get("type") != "hidden":
                self.form["fields"].append({"tag": tag, **field})
        if tag == "img":
            self.images.append({k: public_url(urllib.parse.urljoin(self.base, a[k])) if k in {"src", "data-src"} else a[k]
                                for k in ("src", "data-src", "alt", "width", "height", "loading") if k in a})
        if tag in {"script", "iframe", "link"}:
            resource = a.get("src") or (a.get("href") if tag == "link" else None)
            if resource:
                self.resources.append(public_url(urllib.parse.urljoin(self.base, resource)))
        if tag == "script":
            self.script_type = a.get("type", "")
            self.script_data = []

    def handle_endtag(self, tag):
        for entry in list(self.display):
            if entry["depth"] == len(self.tags):
                self.display_values.append({"class": entry["class"], "text": " ".join(entry["text"])})
                self.display.remove(entry)
        if tag in {"td", "th"} and self.cell is not None:
            self.row.append(" ".join(self.cell))
            self.cell = None
        if tag == "tr" and self.row is not None:
            if len(self.table["rows"]) < 50:
                self.table["rows"].append(self.row)
            self.row = None
        if tag == "table":
            self.table = None
        if tag == "a" and self.anchor:
            self.anchor["text"] = " ".join(self.anchor["text"])
            self.links.append(self.anchor)
            self.anchor = None
        if re.fullmatch(r"h[1-6]", tag) and self.heading:
            self.heading["text"] = " ".join(self.heading["text"])
            self.headings.append(self.heading)
            self.heading = None
        if tag == "form":
            self.form = None
        if tag == "script" and self.script_type == "application/ld+json":
            try:
                self.ld.append(json.loads("".join(self.script_data)))
            except ValueError:
                self.ld.append({"parse_error": True})
        if tag in self.tags:
            self.tags = self.tags[:len(self.tags) - 1 - self.tags[::-1].index(tag)]

    def handle_data(self, data):
        if "script" in self.tags:
            self.script_data.append(data)
            return
        if any(tag in self.tags for tag in ("style", "noscript", "svg")):
            return
        data = " ".join(data.split())
        if not data:
            return
        if self.cell is not None:
            self.cell.append(data)
        for entry in self.display:
            entry["text"].append(data)
        if "title" in self.tags:
            self.title.append(data)
        else:
            self.text.append(data)
        if self.anchor is not None:
            self.anchor["text"].append(data)
        if self.heading is not None:
            self.heading["text"].append(data)


def clean_ld(value):
    if isinstance(value, dict):
        return {k: clean_ld(v) for k, v in value.items() if k not in {"review", "author", "description", "articleBody"}}
    if isinstance(value, list):
        return [clean_ld(v) for v in value]
    return value


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    plan = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
    if not 1 <= len(plan) <= 45:
        raise ValueError("A batch must contain 1–45 explicit URLs")
    OUT.mkdir(parents=True, exist_ok=True)
    for item in plan:
        if not re.fullmatch(r"E\d{3}", item["id"]) or not safe_url(item["url"]):
            raise ValueError("Unsafe URL or evidence ID")
        destination = OUT / (item["id"] + ".json")
        if destination.exists():
            existing = json.loads(destination.read_text(encoding="utf-8"))
            if existing["url"] != item["url"]:
                raise ValueError("Evidence ID already belongs to another URL")
            print(item["id"], "already captured; preserved", flush=True)
            continue
        record = {**item, "captured_at_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                  "method": "GET", "cookies_persisted": False, "evidence_level": "Observed"}
        redirects = Redirects()
        opener = urllib.request.build_opener(redirects)
        encoded = urllib.parse.quote(item["url"], safe=":/?&=%+#")
        request = urllib.request.Request(encoded, headers={"User-Agent": "Daromarket-Discovery/1.0 (bounded public-site audit)", "Accept": "text/html,application/xml,text/plain,*/*"})
        try:
            try:
                response = opener.open(request, timeout=25)
            except urllib.error.HTTPError as exc:
                response = exc
            with response:
                body = response.read(6_000_001)
                if len(body) > 6_000_000:
                    raise ValueError("Response exceeds 6 MB limit")
                record.update(status=response.status, final_url=public_url(response.url), redirects=redirects.chain,
                              headers={k.lower(): v for k, v in response.headers.items() if k.lower() in {"content-type", "server", "x-robots-tag", "location", "cache-control", "x-redirect-by", "strict-transport-security"}},
                              response_bytes=len(body), response_sha256=hashlib.sha256(body).hexdigest())
                content = body.decode(response.headers.get_content_charset() or "utf-8", errors="replace")
            if item["kind"] == "robots":
                (OUT / (item["id"] + ".txt")).write_text(content, encoding="utf-8")
                record["body"] = content
            elif item["kind"] == "sitemap":
                try:
                    xml = ET.fromstring(content)
                    locs = [node.text for child in xml for node in child if node.tag.endswith("}loc") or node.tag == "loc"]
                    record.update(root_element=xml.tag, location_count=len(locs), locations=locs,
                                  image_location_count=sum(1 for node in xml.iter() if node.tag == "{http://www.google.com/schemas/sitemap-image/1.1}loc"))
                except ET.ParseError:
                    record["xml_parse_error"] = True
            else:
                page = Page(record["final_url"])
                page.feed(content)
                # Visible-text extraction may include hidden modal content; it is not a rendered screenshot.
                record.update(title=" ".join(page.title), lang=page.lang, direction=page.direction,
                              meta=page.meta, canonical=page.canonicals, headings=page.headings,
                              forms=page.forms, links=page.links, images=page.images[:100],
                              tables=page.tables, display_values=page.display_values,
                              resources=sorted(set(page.resources)), structured_data=clean_ld(page.ld))
                # Preserve short functional fragments, not complete editorial articles or private form values.
                terms = r"تومان|موجود|ناموجود|سبد|تسویه|حمل|پرداخت|مرتب|نمایش|شناسه|برند|دسته|نتیجه|پیدا|یافت|محصول|کوپن|کد تخفیف|رمز|ورود|حساب|سفارش|جستجو|مقایسه|علاقه|دیدگاه|امتیاز|وزن|حجم|صفر|قیمت|خطا"
                record["functional_text"] = list(dict.fromkeys(t for t in page.text if len(t) < 260 and re.search(terms, t)))[:200]
                record["inline_integration_markers"] = sorted(set(re.findall(r"googletagmanager\.com|google-analytics\.com|clarity\.ms|hotjar\.com|crisp\.chat|raychat\.io|goftino\.com|enamad\.ir|zarinpal\.com|idpay\.ir|digipay\.ir|recaptcha|wp-content/plugins/[a-zA-Z0-9_-]+", content)))
        except Exception as exc:
            record.update(error=type(exc).__name__ + ": " + str(exc), redirects=redirects.chain)
        destination.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
        print(item["id"], record.get("status", "ERROR"), record.get("title", record.get("root_element", record.get("error", ""))), flush=True)
        time.sleep(1.0)


if __name__ == "__main__":
    main()
