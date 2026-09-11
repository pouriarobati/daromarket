"""Authorized Phase 01 isolated cart observation; never submits checkout/auth.

Uses an in-memory cookie jar, one observed product and normal public form fields.
Only POSTs to the observed product URL or /cart/; removes the temporary line.
Cookies, nonces and request payloads are never written to disk or stdout.
"""
import datetime
import hashlib
import http.cookiejar
import json
import pathlib
import runpy
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
CAPTURE = runpy.run_path(str(ROOT / "scripts" / "capture-current-site.py"))
Page = CAPTURE["Page"]
Redirects = CAPTURE["Redirects"]
OUT = ROOT / "references" / "current-site" / "cart-session"
PRODUCT = json.loads((ROOT / "references/current-site/captures/E053.json").read_text(encoding="utf-8"))["url"]
CART = "https://daromarket.com/cart/"


class Forms(Page):
    def __init__(self, base):
        super().__init__(base)
        self.private_forms = []
        self.private_form = None

    def handle_starttag(self, tag, attrs):
        super().handle_starttag(tag, attrs)
        a = dict(attrs)
        if tag == "form":
            self.private_form = {"action": urllib.parse.urljoin(self.base, a.get("action", "")), "method": a.get("method", "get").lower(), "fields": {}}
            self.private_forms.append(self.private_form)
        if tag in {"input", "button"} and self.private_form is not None and a.get("name"):
            if a.get("type") not in {"checkbox", "radio"} or "checked" in a:
                self.private_form["fields"][a["name"]] = a.get("value", "")

    def handle_endtag(self, tag):
        super().handle_endtag(tag)
        if tag == "form":
            self.private_form = None


class Session:
    def __init__(self):
        self.redirects = Redirects()
        self.cookies = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(self.redirects, urllib.request.HTTPCookieProcessor(self.cookies))
        self.count = 0

    def request(self, url, operation, fields=None):
        if fields is not None and url not in {PRODUCT, CART}:
            raise ValueError("POST destination is not explicitly allowed")
        if fields is not None and any(k in fields for k in ("place_order", "woocommerce_checkout_place_order", "login", "register", "track")):
            raise ValueError("Forbidden transaction/auth form")
        if not CAPTURE["safe_url"](url):
            raise ValueError("Unsafe URL")
        self.count += 1
        if self.count > 10:
            raise ValueError("Session request cap reached")
        self.redirects.chain.clear()
        payload = urllib.parse.urlencode(fields).encode() if fields is not None else None
        req = urllib.request.Request(url, data=payload, headers={"User-Agent": "Daromarket-Discovery/1.0 (authorized temporary cart observation)", "Referer": PRODUCT if url == PRODUCT else CART})
        try:
            response = self.opener.open(req, timeout=25)
        except urllib.error.HTTPError as exc:
            response = exc
        with response:
            body = response.read(6_000_001)
            if len(body) > 6_000_000:
                raise ValueError("Response too large")
            page = Forms(response.url)
            page.feed(body.decode(response.headers.get_content_charset() or "utf-8", errors="replace"))
            record = {"id": f"C{self.count:03}", "operation": operation, "url": url, "method": "POST" if fields is not None else "GET", "status": response.status, "final_url": response.url, "redirects": list(self.redirects.chain), "captured_at_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(), "response_sha256": hashlib.sha256(body).hexdigest(), "cookie_storage": "memory only; discarded at end", "request_values_stored": False, "title": " ".join(page.title), "meta": page.meta, "forms": page.forms, "tables": page.tables, "display_values": page.display_values, "functional_text": list(dict.fromkeys(t for t in page.text if len(t) < 220 and any(w in t for w in ["سبد", "تومان", "سفارش", "پرداخت", "تسویه", "حمل", "کوپن", "تخفیف", "ورود", "موجود", "تعداد", "بروزرسانی", "به روز"])))[-90:]}
            # Persist only sanitized public form schemas; private_forms holds nonces in memory.
            (OUT / (record["id"] + ".json")).write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
            print(record["id"], operation, response.status, flush=True)
        time.sleep(1)
        return page


def cart_form(page):
    candidates = [f for f in page.private_forms if f["method"] == "post" and any(k.startswith("cart[") and k.endswith("[qty]") for k in f["fields"])]
    if len(candidates) != 1 or candidates[0]["action"] != CART:
        raise ValueError("Expected one observed public cart update form")
    fields = candidates[0]["fields"]
    quantities = [k for k in fields if k.startswith("cart[") and k.endswith("[qty]")]
    if len(quantities) != 1:
        raise ValueError("Expected exactly one temporary cart line")
    return fields, quantities[0]


def change_quantity(session, page, quantity, operation):
    fields, key = cart_form(page)
    # Submit only the observed cart line, update control and nonce; never coupon/checkout controls.
    payload = {k: v for k, v in fields.items() if k in {key, "woocommerce-cart-nonce", "_wp_http_referer"}}
    if "update_cart" not in fields:
        raise ValueError("Cart update submit control was not observed")
    payload.update({key: str(quantity), "update_cart": fields["update_cart"] or "Update cart"})
    return session.request(CART, operation, payload)


def main():
    if OUT.exists():
        raise ValueError("Session evidence already exists; refusing to repeat mutations")
    OUT.mkdir(parents=True)
    session = Session()
    added = False
    last_cart = None
    try:
        session.request(CART, "initial empty cart")
        product = session.request(PRODUCT, "inspect observed discounted product form")
        forms = [f for f in product.private_forms if f["method"] == "post" and "quantity" in f["fields"] and "add-to-cart" in f["fields"]]
        if not forms or forms[0]["action"] != PRODUCT or not forms[0]["fields"]["add-to-cart"].isdigit():
            raise ValueError("Eligible observed product form unavailable")
        fields = {"quantity": "1", "add-to-cart": forms[0]["fields"]["add-to-cart"]}
        added = True
        session.request(PRODUCT, "add one item to isolated anonymous cart", fields)
        last_cart = session.request(CART, "cart after add")
        cart_form(last_cart)
        last_cart = change_quantity(session, last_cart, 2, "update temporary line quantity to two")
        last_cart = session.request(CART, "reload with same in-memory session")
        session.request("https://daromarket.com/checkout/", "view checkout only; no submission")
    finally:
        if added:
            if last_cart is None:
                last_cart = session.request(CART, "retrieve temporary cart for cleanup")
            try:
                change_quantity(session, last_cart, 0, "remove temporary cart line")
                final = session.request(CART, "verify empty cart after cleanup")
                if any(k.startswith("cart[") for f in final.private_forms for k in f["fields"]):
                    raise ValueError("Cleanup did not empty cart")
            except Exception:
                print("Temporary cart cleanup could not be confirmed; no order or payment submitted.", flush=True)
                raise
        session.cookies.clear()


if __name__ == "__main__":
    main()
