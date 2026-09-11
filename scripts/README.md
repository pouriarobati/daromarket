# Discovery and repository scripts

These scripts use the existing Python standard library only. They are documentation/evidence utilities, not application code and not a choice of the future runtime.

- [capture-current-site.py](capture-current-site.py): bounded public GET capture from an explicit plan. Read [methodology](../docs/discovery/methodology.md) and current robots first. It refuses unsafe action URLs and preserves existing evidence IDs.
- [summarize-discovery.py](summarize-discovery.py): offline generation of the CSV URL inventory, crawl summary, human inventory and requirements traceability from captures/registers.
- [validate-discovery.py](validate-discovery.py): offline documentation links, required artifacts, evidence consistency, traceability and script syntax checks.
- [inspect-cart-session.py](inspect-cart-session.py): already-executed, explicitly authorized temporary-cart observation. Uses an in-memory cookie jar and three ordinary product/cart POSTs (add/update/remove), retrieves checkout with GET only, verifies cleanup, and discards cookies. It refuses to repeat when its evidence directory exists. This is not part of offline checks; see the [session record](../references/current-site/cart-session/README.md).

Run offline checks from the repository root:

```text
python scripts/summarize-discovery.py
python scripts/validate-discovery.py
git diff --check
git status --short
```

A capture command such as `python scripts/capture-current-site.py references/current-site/plan-01.json` requires public network access. Existing records are skipped without a new request. Never repurpose it for form submissions, account creation, purchases, payments, or an unbounded crawl.
