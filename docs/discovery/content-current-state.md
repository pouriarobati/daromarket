# Content and non-commerce current state

Sources: [E031](../../references/current-site/captures/E031.json)/[E045](../../references/current-site/captures/E045.json) blog landings; [E050](../../references/current-site/captures/E050.json)/[E051](../../references/current-site/captures/E051.json) articles; [E030](../../references/current-site/captures/E030.json)/[E039](../../references/current-site/captures/E039.json) contact/FAQ; E043/E044/E046–E049/E077/E089 and sitemap E010/E020.

| Surface | Observed content/function | Confidence / limitation |
| --- | --- | --- |
| Blog and magazine | Two public indexable landings `/blog-post/` and `/blog/`, article links, headings, images, categories | Observed; preferred landing and historical URL value unknown |
| Articles/guides | Root Persian slugs; structured headings, media, dated metadata, article schema, comment forms; sampled articles link to commerce | Observed; editorial accuracy and approvals not evaluated |
| Article categories | Nine category locations in sitemap; E089 works, uncategorized E077 returns 404 | Observed sample; do not assume all category URLs broken |
| Contact | `/contactus/`, business contact/support information, public form/resource markup, shipping promotional copy | Observed; form delivery not tested |
| FAQ | Question headings about delivery, payments, invoices, damage, tracking; answers contain Persian lorem-ipsum placeholder text | Observed; not validated business policies |
| Certificates | `/certificate/` exists with public trust content references | Observed page; license validity and images not verified |
| Support | `/پشتیبانی/` exists; sparse extracted functional content | Observed response; full rendered usefulness unknown |
| Promotion landing | `/تخفیفات-دارومارکت/` includes discounted product cards | Observed; campaign dates/eligibility unknown |
| Legacy homepage | `/برگه-اصلی/` remains public/self-canonical | Observed; intended coexistence requires confirmation |
| Test page | `/تست/` returns 200, index/follow, with placeholder meta description | Observed indexability; business purpose unknown |
| About/legal/terms/shipping/returns | Labels/questions exist in navigation/FAQ; no verified standalone policy URLs in inspected sources | Unknown, not asserted absent from the business |

**Inferred:** content serves SEO, internal linking, purchase guidance, and customer support. The article-to-product relationship is directly observed, while actual conversion contribution is unknown without analytics.

**Recommendation:** first-party content operations must support structured product instructions/warnings, article revisions, contextual commerce links, approved help/policy publishing, and accountable review. Do not migrate placeholder answers as rules or interpret page text as verified shipping/payment behavior. Ask Q-CON-01/02 and Q-FUL-01/02; no CMS is proposed.
