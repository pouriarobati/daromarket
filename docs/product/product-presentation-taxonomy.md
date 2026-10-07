# Product Presentation Taxonomy

Status: Current recommendation and source of truth for product presentation semantics.

## Rules

- **Tag** describes a durable product property, audience, ingredient/nutrient, care area, or supported use case. It must be backed by catalog text or web evidence.
- **Fact / Label اطلاعاتی** is a value-bearing product fact such as form, volume, weight, count, skin type, or origin.
- **Marketing Label** is merchandising evidence, not a product property. Labels such as bestseller, popular, new, top-rated, or Daromarket Pick must not be inferred from product wording.
- Generated presentation is bounded to at most **8 tags**, **4 facts**, and **4 marketing labels**; current storefront data uses at most two marketing labels.
- Medical/health wording should prefer neutral support language such as «حمایت از»، «کمک به» and «مراقبت» instead of unverified treatment claims.
- Evidence priority: explicit local catalog fields/descriptions → exact public Daromarket product match → approved external web source. Manual admin assignments are preserved.
- `tag:suitable-for` is intentionally inactive because the same concept is value-bearing and belongs to `fact:suitable-for`.

## Definitions

### Tagها

| نام | Code | Icon | Value |
|---|---|---|---|
| فاقد سولفات | `sulfate-free` | `shield-x` | `none` |
| فاقد پارابن | `paraben-free` | `shield-x` | `none` |
| گیاهی / طبیعی | `natural` | `leaf` | `none` |
| آبرسان | `hydrating` | `droplets` | `none` |
| کمک به کاهش ریزش | `hair-loss-care` | `waves` | `none` |
| ضد شوره | `anti-dandruff` | `shield-check` | `none` |
| محافظت در برابر آفتاب | `sun-protection` | `sun` | `none` |
| مناسب پوست حساس | `sensitive-skin` | `shield-check` | `none` |
| مناسب کودک | `baby-care` | `baby` | `none` |
| تغذیه ورزشی | `sports-nutrition` | `dumbbell` | `none` |
| مراقبت دهان و دندان | `oral-care` | `brush` | `none` |
| ضدعفونی‌کننده | `disinfectant` | `spray-can` | `none` |
| تجهیزات پزشکی | `medical-device` | `briefcase-medical` | `none` |
| مراقبت از زخم | `wound-care` | `bandage` | `none` |
| مراقبت بدن | `body-care` | `bath` | `none` |
| فاقد الکل | `alcohol-free` | `shield-x` | `none` |
| فاقد گلوتن | `gluten-free` | `wheat-off` | `none` |
| فاقد قند | `sugar-free` | `circle-check` | `none` |
| وگان | `vegan` | `vegan` | `none` |
| مرطوب‌کننده | `moisturizing` | `droplets` | `none` |
| تقویت مو | `hair-strengthening` | `waves` | `none` |
| مناسب پوست چرب | `oily-skin` | `droplet` | `none` |
| مناسب پوست خشک | `dry-skin` | `droplets` | `none` |
| مراقبت پوست مستعد جوش | `acne-care` | `shield-check` | `none` |
| روشن‌کننده | `brightening` | `sparkles` | `none` |
| مراقبت ضدچروک | `anti-aging` | `clock` | `none` |
| مناسب بانوان | `women-care` | `venus` | `none` |
| مناسب آقایان | `men-care` | `mars` | `none` |
| مناسب سالمندان | `senior-care` | `person-standing` | `none` |
| پروبیوتیک | `probiotic` | `pill-bottle` | `none` |
| حمایت از سیستم ایمنی | `immune-support` | `shield-plus` | `none` |
| حمایت از استخوان و مفاصل | `bone-joint-care` | `bone` | `none` |
| مکمل آهن | `iron-supplement` | `droplet` | `none` |
| مکمل کلسیم | `calcium-supplement` | `bone` | `none` |
| ویتامین D | `vitamin-d` | `sun` | `none` |
| منیزیم | `magnesium` | `activity` | `none` |
| زینک | `zinc` | `atom` | `none` |
| امگا ۳ | `omega-3` | `heart` | `none` |
| مولتی‌ویتامین | `multivitamin` | `pill-bottle` | `none` |
| پروتئین ورزشی | `sports-protein` | `biceps-flexed` | `none` |
| کراتین | `creatine` | `dumbbell` | `none` |
| BCAA | `bcaa` | `biceps-flexed` | `none` |
| گینر | `gainer` | `dumbbell` | `none` |
| مراقبت گوارش | `digestive-care` | `activity` | `none` |
| مراقبت چشم | `eye-care` | `eye` | `none` |
| مراقبت ناحیه تناسلی | `intimate-care` | `hand-heart` | `none` |
| مراقبت پا | `foot-care` | `footprints` | `none` |
| ویتامین C | `vitamin-c` | `shield-plus` | `none` |
| ویتامین E | `vitamin-e` | `sparkles` | `none` |
| ویتامین‌های B کمپلکس | `b-complex` | `activity` | `none` |
| بیوتین | `biotin` | `waves` | `none` |
| سلنیوم | `selenium` | `atom` | `none` |
| کوآنزیم Q10 | `coq10` | `heart-pulse` | `none` |
| کلاژن | `collagen` | `sparkles` | `none` |
| ال-کارنیتین | `l-carnitine` | `flame` | `none` |
| ال-آرژینین | `l-arginine` | `biceps-flexed` | `none` |
| گلوتامین | `glutamine` | `dumbbell` | `none` |
| مدیریت وزن | `weight-management` | `scale` | `none` |
| کمک به اشتها | `appetite-support` | `apple` | `none` |
| حمایت از کبد | `liver-support` | `leaf` | `none` |
| سلامت قلب و عروق | `cardiovascular-support` | `heart-pulse` | `none` |
| حمایت از پروستات | `prostate-support` | `mars` | `none` |
| حمایت از باروری | `fertility-support` | `heart-handshake` | `none` |
| بارداری و شیردهی | `pregnancy-lactation` | `baby` | `none` |
| کمک به خواب | `sleep-support` | `moon` | `none` |
| مراقبت تنفسی | `respiratory-care` | `wind` | `none` |
| حافظه و تمرکز | `memory-focus` | `brain` | `none` |
| پوست، مو و ناخن | `skin-hair-nail-support` | `sparkles` | `none` |
| درد و التهاب | `pain-inflammation` | `activity` | `none` |
| حمایت از کنترل قند خون | `blood-sugar-support` | `test-tube` | `none` |
| آنتی‌اکسیدان | `antioxidant` | `shield-check` | `none` |
| سلامت جنسی | `sexual-wellness` | `heart-handshake` | `none` |
| مراقبت شخصی | `personal-care` | `hand-heart` | `none` |
| مراقبت پوست | `skin-care` | `shield` | `none` |
| مراقبت مو | `hair-care` | `waves` | `none` |
| نرم‌کننده مو | `hair-conditioning` | `waves` | `none` |
| ترمیم و بازسازی مو | `hair-repair` | `shield-check` | `none` |
| کنترل وز مو | `anti-frizz` | `wind` | `none` |
| مراقبت پوست سر | `scalp-care` | `waves` | `none` |
| مراقبت موی رنگ‌شده | `hair-color-care` | `sparkles` | `none` |
| محافظت حرارتی مو | `heat-protection` | `shield-check` | `none` |
| پاکسازی پوست | `skin-cleansing` | `droplets` | `none` |
| لایه‌بردار | `exfoliating` | `sparkles` | `none` |
| تسکین‌دهنده | `soothing` | `hand-heart` | `none` |
| مراقبت لب | `lip-care` | `smile` | `none` |
| کنترل تعریق و بوی بدن | `deodorant` | `shield-check` | `none` |
| مراقبت بینی و سینوس | `nasal-care` | `wind` | `none` |
| زیبایی و آرایش | `beauty-care` | `sparkles` | `none` |
| مکمل تغذیه‌ای | `nutritional-supplement` | `pill-bottle` | `none` |
| فیبر غذایی | `fiber` | `salad` | `none` |
| تغذیه تکمیلی | `enteral-nutrition` | `glass-water` | `none` |
| ویتامین A | `vitamin-a` | `eye` | `none` |
| ویتامین B12 | `vitamin-b12` | `activity` | `none` |
| ویتامین B6 | `vitamin-b6` | `activity` | `none` |
| فولیک اسید | `folic-acid` | `dna` | `none` |
| کروم | `chromium` | `atom` | `none` |
| کورکومین | `curcumin` | `leaf` | `none` |
| ژل رویال | `royal-jelly` | `sparkles` | `none` |
| انرژی و کاهش خستگی | `energy-support` | `zap` | `none` |
| آرامش و مدیریت استرس | `stress-support` | `brain` | `none` |
| سلامت مجاری ادراری | `urinary-care` | `droplet` | `none` |
| ترمیم‌کننده پوست | `skin-repair` | `bandage` | `none` |

### Fact / Labelهای اطلاعاتی

| نام | Code | Icon | Value |
|---|---|---|---|
| حجم | `volume` | `ruler` | `text` |
| وزن | `weight` | `scale` | `text` |
| تعداد در بسته | `pack-count` | `package` | `text` |
| مناسب برای | `suitable-for` | `circle-check` | `text` |
| کشور سازنده | `origin-country` | `map-pin` | `text` |
| فرم محصول | `product-form` | `pill` | `text` |
| نوع پوست | `skin-type` | `shield` | `text` |
| نوع مو | `hair-type` | `waves` | `text` |
| SPF | `spf` | `sun` | `text` |
| زمان مصرف | `usage-time` | `clock` | `text` |
| گروه سنی | `age-group` | `calendar-days` | `text` |
| شرایط دمایی | `temperature` | `thermometer` | `text` |
| مقدار مصرف | `dosage` | `pill` | `text` |
| نحوه مصرف | `usage-method` | `pill-bottle` | `text` |
| شرایط نگهداری | `storage-condition` | `thermometer` | `text` |
| کاربرد پایش | `health-monitoring` | `scan-heart` | `text` |
| جنسیت مصرف | `target-gender` | `person-standing` | `text` |
| محل مصرف | `usage-area` | `hand` | `text` |
| طعم | `flavor` | `apple` | `text` |
| رنگ | `color` | `sparkles` | `text` |

### Marketing Labelها

| نام | Code | Icon | Value |
|---|---|---|---|
| پرفروش | `bestseller` | `flame` | `none` |
| جدید | `new` | `sparkles` | `none` |
| پیشنهادی | `recommended` | `badge-check` | `none` |
| منتخب دارومارکت | `daromarket-pick` | `award` | `none` |
| محبوب | `popular` | `trending-up` | `none` |
| ویژه | `special` | `star` | `none` |
| پریمیوم | `premium` | `gem` | `none` |
| امتیاز بالا | `top-rated` | `star` | `none` |

