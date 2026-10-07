const PERSIAN_DIGITS = new Map([
  ['۰', '0'],
  ['۱', '1'],
  ['۲', '2'],
  ['۳', '3'],
  ['۴', '4'],
  ['۵', '5'],
  ['۶', '6'],
  ['۷', '7'],
  ['۸', '8'],
  ['۹', '9'],
  ['٠', '0'],
  ['١', '1'],
  ['٢', '2'],
  ['٣', '3'],
  ['٤', '4'],
  ['٥', '5'],
  ['٦', '6'],
  ['٧', '7'],
  ['٨', '8'],
  ['٩', '9'],
]);

const FORM_NAMES = [
  'ویال خوراکی',
  'قرص جوشان',
  'قرص جویدنی',
  'کرم پودر',
  'کرم ژل',
  'ماسک مو',
  'سافت ژل',
  'پن',
  'کپسول',
  'شامپو',
  'شربت',
  'محلول',
  'لوسیون',
  'تونیک',
  'تونر',
  'اسپری',
  'ساشه',
  'قطره',
  'پودر',
  'قرص',
  'پماد',
  'کرم',
  'سرم',
  'فوم',
  'ژل',
  'روغن',
  'دستگاه',
];

function decodeEntity(entity) {
  if (entity === '&amp;') return '&';
  if (entity === '&nbsp;') return ' ';
  if (entity === '&ndash;' || entity === '&#8211;' || entity === '&#x2013;') return '-';
  if (entity === '&mdash;' || entity === '&#8212;' || entity === '&#x2014;') return '-';
  if (entity === '&quot;') return '"';
  if (entity === '&#039;' || entity === '&apos;') return "'";
  const decimal = entity.match(/^&#([0-9]+);$/);
  if (decimal) return String.fromCodePoint(Number(decimal[1]));
  const hex = entity.match(/^&#x([0-9a-f]+);$/i);
  if (hex) return String.fromCodePoint(Number.parseInt(hex[1], 16));
  return ' ';
}

export function htmlToText(value) {
  return String(value ?? '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|li|div|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:amp|nbsp|ndash|mdash|quot|apos|#039|#[0-9]+|#x[0-9a-f]+);/gi, decodeEntity);
}

export function normalizeText(value) {
  return htmlToText(value)
    .normalize('NFKC')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[۰-۹٠-٩]/g, (digit) => PERSIAN_DIGITS.get(digit) ?? digit)
    .replace(/[\u064b-\u065f\u0670]/g, '')
    .replace(/[\u200c\u200d\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/[‐‑‒–—―]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normalizeTitleStrict(value) {
  return normalizeText(value)
    .replace(/[()[\]{}«»"'~!@#$%^&*_=+|\\/:;,.؟،]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const LOOSE_STOP = new Set(['عدد', 'عددی', 'بسته', 'گرم', 'گرمی', 'میلی', 'لیتر', 'میل', 'ml']);

export function normalizeTitleLoose(value) {
  return normalizeTitleStrict(value)
    .split(' ')
    .filter(Boolean)
    .filter((token) => !LOOSE_STOP.has(token) && !/^[0-9]+(?:\.[0-9]+)?$/.test(token))
    .join(' ');
}

function tokenSet(value) {
  return new Set(
    normalizeTitleLoose(value)
      .split(' ')
      .filter((token) => token.length > 1),
  );
}

export function titleDice(a, b) {
  const left = tokenSet(a);
  const right = tokenSet(b);
  if (!left.size || !right.size) return 0;
  let common = 0;
  for (const token of left) if (right.has(token)) common += 1;
  return (2 * common) / (left.size + right.size);
}

export function buildWebIndexes(products) {
  const strict = new Map();
  const loose = new Map();
  for (const product of products) {
    for (const [index, key] of [
      [strict, normalizeTitleStrict(product.name)],
      [loose, normalizeTitleLoose(product.name)],
    ]) {
      const values = index.get(key) ?? [];
      values.push(product);
      index.set(key, values);
    }
  }
  return { strict, loose };
}

export function matchWebProduct(localTitle, webProducts, indexes) {
  const strictMatches = indexes.strict.get(normalizeTitleStrict(localTitle)) ?? [];
  if (strictMatches.length === 1)
    return { product: strictMatches[0], method: 'strict', confidence: 1 };

  const looseMatches = indexes.loose.get(normalizeTitleLoose(localTitle)) ?? [];
  if (looseMatches.length === 1)
    return { product: looseMatches[0], method: 'loose', confidence: 0.97 };

  const candidates = strictMatches.length
    ? strictMatches
    : looseMatches.length
      ? looseMatches
      : webProducts;
  let best = null;
  let second = 0;
  for (const product of candidates) {
    const score = titleDice(localTitle, product.name);
    if (!best || score > best.score) {
      second = best?.score ?? 0;
      best = { product, score };
    } else if (score > second) {
      second = score;
    }
  }
  if (best && best.score >= 0.9 && best.score - second >= 0.08)
    return { product: best.product, method: 'fuzzy', confidence: Math.min(0.95, best.score) };
  return null;
}

function bodyText(body) {
  if (!body || typeof body !== 'object') return '';
  const values = [];
  const visit = (value) => {
    if (typeof value === 'string') values.push(value);
    else if (Array.isArray(value)) for (const item of value) visit(item);
    else if (value && typeof value === 'object')
      for (const item of Object.values(value)) visit(item);
  };
  visit(body);
  return values.join(' ');
}

function canonicalKey(value) {
  return normalizeText(value).replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
}

const FIELD_ALIASES = new Map(
  Object.entries({
    نوعمحصول: 'product-form',
    فرممحصول: 'product-form',
    جنسیت: 'target-gender',
    'جنسیت مصرف': 'target-gender',
    چنسیت: 'target-gender',
    محلمصرف: 'usage-area',
    سنمصرف: 'age-group',
    گروهسنی: 'age-group',
    طعم: 'flavor',
    رنگ: 'color',
    کشورسازنده: 'origin-country',
    'کشورسازنده محصول': 'origin-country',
    نوعپوست: 'skin-type',
    مناسبپوست: 'skin-type',
    نوعمو: 'hair-type',
    مناسبمو: 'hair-type',
    spf: 'spf',
    مقدارمصرف: 'dosage',
    نحوهمصرف: 'usage-method',
    شرایطنگهداری: 'storage-condition',
    گروه: 'group',
    سایز: 'size',
    حجمسایز: 'size',
    حجم: 'volume',
    وزن: 'weight',
    تعداددربسته: 'pack-count',
    تعداددرقوطی: 'pack-count',
    تعداددرجعبه: 'pack-count',
    تعداد: 'pack-count',
  }).map(([key, value]) => [canonicalKey(key), value]),
);

export function structuredFields(value) {
  const fields = new Map();
  for (const rawLine of htmlToText(value).split(/\r?\n/)) {
    const match = rawLine.match(/^\s*([^:：]{1,80})\s*[:：]\s*(.+?)\s*$/);
    if (!match) continue;
    const key = FIELD_ALIASES.get(canonicalKey(match[1]));
    if (!key) continue;
    const normalized = normalizeText(match[2]);
    if (normalized && !fields.has(key)) fields.set(key, normalized);
  }
  return fields;
}

function webFields(webProduct) {
  const fields = new Map();
  for (const attribute of webProduct?.attributes ?? []) {
    const key = FIELD_ALIASES.get(canonicalKey(attribute?.name));
    if (!key || fields.has(key)) continue;
    const value = (attribute?.terms ?? [])
      .map((term) => normalizeText(term?.name))
      .filter(Boolean)
      .join('، ');
    if (value) fields.set(key, value);
  }
  return fields;
}

function containsAny(text, phrases) {
  return phrases.find((phrase) => text.includes(normalizeText(phrase))) ?? null;
}

function evidenceFor(code, localText, webText, phrases, webRef, confidence = 0.94) {
  const local = containsAny(localText, phrases);
  if (local)
    return {
      code,
      sourceKind: 'local_catalog',
      sourceRef: null,
      evidenceText: 'عبارت «' + local + '» در داده محصول',
      confidence,
    };
  const web = containsAny(webText, phrases);
  if (web)
    return {
      code,
      sourceKind: 'daromarket_web',
      sourceRef: webRef,
      evidenceText: 'عبارت «' + web + '» در صفحه عمومی محصول',
      confidence: Math.max(0.8, confidence - 0.04),
    };
  return null;
}

function fact(code, value, sourceKind, sourceRef, evidenceText, confidence = 0.98) {
  if (!value) return null;
  return { code, value, sourceKind, sourceRef, evidenceText, confidence };
}

function firstValue(localFields, remoteFields, key) {
  const local = localFields.get(key);
  if (local)
    return {
      value: local,
      sourceKind: 'local_catalog',
      sourceRef: null,
      evidenceText: key + ': ' + local,
    };
  const remote = remoteFields.get(key);
  if (remote)
    return {
      value: remote,
      sourceKind: 'daromarket_web',
      sourceRef: null,
      evidenceText: key + ': ' + remote,
    };
  return null;
}

function inferForm(title) {
  const normalized = normalizeTitleStrict(title);
  return FORM_NAMES.find((form) => {
    const value = normalizeTitleStrict(form);
    return (
      normalized === value ||
      normalized.startsWith(value + ' ') ||
      normalized.endsWith(' ' + value) ||
      normalized.includes(' ' + value + ' ') ||
      normalized.includes('عدد' + value)
    );
  });
}

function titleMetric(title, kind) {
  const normalized = normalizeText(title);
  const pattern =
    kind === 'pack-count'
      ? /(\d+(?:\.\d+)?)\s*(?:عدد|عددی)(?:\s|$|\))/
      : kind === 'volume'
        ? /(\d+(?:\.\d+)?)\s*(?:میلی\s*لیتر|میل|ml)(?:\s|$|\))/i
        : /(\d+(?:\.\d+)?)\s*(?:کیلو\s*گرم|گرم|گرمی)(?:\s|$|\))/;
  return pattern.exec(normalized)?.[0]?.trim() ?? null;
}

function sizeFact(value) {
  if (!value) return null;
  if (/(?:میلی\s*لیتر|\bml\b|(?:^|\s)\d+(?:\.\d+)?\s*میل(?:\s|$)|لیتر)/i.test(value))
    return ['volume', value];
  if (
    /(?:کیلو\s*گرم|(?:^|\s)\d+(?:\.\d+)?\s*گرم(?:ی)?(?:\s|$))/i.test(value) &&
    !/میلی\s*گرم/.test(value)
  )
    return ['weight', value];
  if (/(?:عدد|عددی|ساشه)/.test(value)) return ['pack-count', value];
  return null;
}

function classificationText(product, localFields, remoteFields, webProduct) {
  const local = normalizeText(
    [
      product.title,
      product.category_name,
      product.brand_name,
      localFields.get('group'),
      localFields.get('target-gender'),
      localFields.get('age-group'),
      localFields.get('usage-area'),
    ]
      .filter(Boolean)
      .join(' '),
  );
  const web = normalizeText(
    [
      webProduct?.name,
      ...(webProduct?.categories ?? []).map((item) => item?.name),
      ...(webProduct?.tags ?? []).map((item) => item?.name),
      remoteFields.get('group'),
      remoteFields.get('target-gender'),
      remoteFields.get('age-group'),
      remoteFields.get('usage-area'),
    ]
      .filter(Boolean)
      .join(' '),
  );
  return { local, web };
}

export function classifyProduct(product, webProduct) {
  const localFields = structuredFields(product.short_description);
  const remoteFields = webFields(webProduct);
  const webRef = webProduct?.permalink ?? null;
  const localFull = normalizeText(
    [
      product.title,
      product.short_description,
      bodyText(product.body_document),
      product.category_name,
      product.brand_name,
    ]
      .filter(Boolean)
      .join(' '),
  );
  const webFull = normalizeText(
    [
      webProduct?.name,
      webProduct?.short_description,
      webProduct?.description,
      ...(webProduct?.categories ?? []).map((item) => item?.name),
      ...(webProduct?.tags ?? []).map((item) => item?.name),
    ]
      .filter(Boolean)
      .join(' '),
  );
  const classText = classificationText(product, localFields, remoteFields, webProduct);

  const facts = [];
  const addFieldFact = (code, key, label) => {
    const item = firstValue(localFields, remoteFields, key);
    if (!item) return;
    facts.push(
      fact(
        code,
        item.value,
        item.sourceKind,
        item.sourceKind === 'daromarket_web' ? webRef : null,
        label + ': ' + item.value,
      ),
    );
  };

  let form = firstValue(localFields, remoteFields, 'product-form');
  if (!form) {
    const inferred = inferForm(product.title);
    if (inferred)
      form = {
        value: inferred,
        sourceKind: 'local_catalog',
        sourceRef: null,
        evidenceText: 'فرم از عنوان محصول: ' + inferred,
      };
  }
  if (form)
    facts.push(
      fact(
        'product-form',
        form.value,
        form.sourceKind,
        form.sourceKind === 'daromarket_web' ? webRef : null,
        form.evidenceText,
      ),
    );

  const explicitVolume = firstValue(localFields, remoteFields, 'volume');
  const explicitWeight = firstValue(localFields, remoteFields, 'weight');
  const explicitCount = firstValue(localFields, remoteFields, 'pack-count');
  const size = firstValue(localFields, remoteFields, 'size');
  let metric = explicitVolume
    ? ['volume', explicitVolume]
    : explicitWeight
      ? ['weight', explicitWeight]
      : explicitCount
        ? ['pack-count', explicitCount]
        : null;
  if (!metric && size) {
    const classified = sizeFact(size.value);
    if (classified) metric = [classified[0], { ...size, value: classified[1] }];
  }
  if (!metric) {
    for (const code of ['volume', 'weight', 'pack-count']) {
      const value = titleMetric(product.title, code);
      if (value) {
        metric = [
          code,
          {
            value,
            sourceKind: 'local_catalog',
            sourceRef: null,
            evidenceText: 'مقدار از عنوان محصول: ' + value,
          },
        ];
        break;
      }
    }
  }
  if (metric) {
    const [code, item] = metric;
    facts.push(fact(code, item.value, item.sourceKind, item.sourceRef, item.evidenceText));
  }

  addFieldFact('skin-type', 'skin-type', 'نوع پوست');
  addFieldFact('hair-type', 'hair-type', 'نوع مو');
  addFieldFact('spf', 'spf', 'SPF');
  addFieldFact('usage-area', 'usage-area', 'محل مصرف');
  addFieldFact('target-gender', 'target-gender', 'جنسیت مصرف');
  addFieldFact('age-group', 'age-group', 'گروه سنی');
  addFieldFact('flavor', 'flavor', 'طعم');
  addFieldFact('origin-country', 'origin-country', 'کشور سازنده');
  addFieldFact('color', 'color', 'رنگ');

  const tagRules = [
    ['sulfate-free', ['فاقد سولفات', 'بدون سولفات'], 'full'],
    ['paraben-free', ['فاقد پارابن', 'بدون پارابن'], 'full'],
    ['alcohol-free', ['فاقد الکل', 'بدون الکل'], 'full'],
    ['gluten-free', ['فاقد گلوتن', 'بدون گلوتن', 'گلوتن فری'], 'full'],
    ['sugar-free', ['فاقد قند', 'بدون قند', 'sugar free'], 'full'],
    ['vegan', ['وگان', 'vegan'], 'full'],
    ['hydrating', ['آبرسان', 'آبرسانی'], 'full'],
    ['moisturizing', ['مرطوب کننده', 'مرطوب‌کننده'], 'full'],
    ['hair-loss-care', ['ضد ریزش', 'ریزش مو'], 'full'],
    ['anti-dandruff', ['ضد شوره', 'شوره سر'], 'full'],
    ['hair-strengthening', ['تقویت مو', 'تقویت کننده مو', 'تقویت‌کننده مو'], 'full'],
    ['sun-protection', ['ضد آفتاب', 'ضدآفتاب', 'spf'], 'full'],
    ['sensitive-skin', ['پوست حساس'], 'full'],
    ['oily-skin', ['پوست چرب'], 'full'],
    ['dry-skin', ['پوست خشک'], 'full'],
    ['acne-care', ['ضد جوش', 'ضدجوش', 'آکنه', 'پوست مستعد جوش'], 'full'],
    ['brightening', ['روشن کننده', 'روشن‌کننده'], 'full'],
    ['anti-aging', ['ضد چروک', 'ضدچروک', 'چروک پوست'], 'full'],
    [
      'natural',
      ['عصاره گیاهی', 'ترکیبات گیاهی', 'کاملا گیاهی', 'کاملاً گیاهی', 'منشا گیاهی', 'منشأ گیاهی'],
      'full',
    ],
    ['baby-care', ['نوزاد', 'کودک', 'کودکان'], 'class'],
    ['women-care', ['بانوان', 'خانم ها', 'خانم‌ها'], 'class'],
    ['men-care', ['آقایان', 'مردان'], 'class'],
    ['senior-care', ['سالمند', 'سالمندان'], 'class'],
    ['sports-nutrition', ['مکمل بدنسازی', 'مکمل ورزشی', 'تغذیه ورزشی'], 'class'],
    ['sports-protein', ['پروتئین وی', 'وی پروتئین', 'whey protein'], 'class'],
    ['creatine', ['کراتین', 'creatine'], 'class'],
    ['bcaa', ['bcaa', 'بی سی ای ای'], 'class'],
    ['gainer', ['گینر', 'weight gainer'], 'class'],
    ['probiotic', ['پروبیوتیک', 'probiotic'], 'class'],
    ['immune-support', ['تقویت سیستم ایمنی', 'حمایت از سیستم ایمنی', 'ایمنی بدن'], 'class'],
    ['bone-joint-care', ['مفاصل', 'مفصل', 'استخوان و مفاصل', 'سلامت استخوان'], 'class'],
    ['iron-supplement', ['مکمل آهن', 'قرص آهن', 'آهن', 'کم خونی'], 'class'],
    ['calcium-supplement', ['مکمل کلسیم', 'کلسیم'], 'class'],
    ['vitamin-d', ['ویتامین d', 'ویتامین دی', 'd3'], 'class'],
    ['magnesium', ['منیزیم', 'magnesium'], 'class'],
    ['zinc', ['زینک', 'zinc'], 'class'],
    ['omega-3', ['امگا 3', 'امگا3', 'omega 3', 'omega-3'], 'class'],
    ['multivitamin', ['مولتی ویتامین', 'مولتی‌ویتامین', 'multivitamin'], 'class'],
    ['vitamin-c', ['ویتامین c', 'ویتامین سی', 'vitamin c'], 'class'],
    ['vitamin-e', ['ویتامین e', 'ویتامین ای', 'vitamin e'], 'class'],
    [
      'b-complex',
      ['ب کمپلکس', 'ب‌کمپلکس', 'ویتامین های ب کمپلکس', 'ویتامین‌های ب کمپلکس', 'b complex'],
      'class',
    ],
    ['biotin', ['بیوتین', 'biotin'], 'class'],
    ['selenium', ['سلنیوم', 'selenium'], 'class'],
    ['coq10', ['کوکیوتن', 'کوآنزیم q10', 'coq10', 'coenzyme q10'], 'class'],
    ['collagen', ['کلاژن', 'collagen'], 'class'],
    ['l-carnitine', ['ال کارنیتین', 'ال-کارنیتین', 'l-carnitine', 'l carnitine'], 'class'],
    ['l-arginine', ['ال آرژنین', 'ال-آرژینین', 'l-arginine', 'l arginine'], 'class'],
    ['glutamine', ['گلوتامین', 'glutamine'], 'class'],
    [
      'weight-management',
      ['کاهش وزن', 'چربی سوز', 'چربی‌سوز', 'مدیریت وزن', 'کاهش اشتها'],
      'class',
    ],
    ['appetite-support', ['اشتها آور', 'اشتهاآور', 'افزایش اشتها'], 'class'],
    ['liver-support', ['کبد', 'صفرا و کبد', 'سلامت کبد', 'لیور'], 'class'],
    ['cardiovascular-support', ['قلب و عروق', 'سلامت قلب', 'قلب و گردش خون', 'کوکیوتن'], 'class'],
    ['prostate-support', ['پروستات', 'prostate'], 'class'],
    ['fertility-support', ['باروری', 'تقویت باروری', 'بهبود باروری'], 'class'],
    ['pregnancy-lactation', ['بارداری و شیردهی', 'بارداری', 'شیردهی'], 'class'],
    ['sleep-support', ['خواب', 'خواب آور', 'خواب‌آور', 'تنظیم کننده خواب'], 'class'],
    ['respiratory-care', ['سرماخوردگی', 'سرفه', 'تنفسی', 'آلرژی'], 'class'],
    ['memory-focus', ['حافظه', 'تمرکز', 'تقویت حافظه'], 'class'],
    ['skin-hair-nail-support', ['پوست مو و ناخن', 'پوست و مو و ناخن', 'مو و ناخن'], 'class'],
    ['pain-inflammation', ['درد و التهاب', 'ضد درد', 'التهاب'], 'class'],
    ['blood-sugar-support', ['قند خون', 'دیابتی', 'دیابت'], 'class'],
    ['antioxidant', ['آنتی اکسیدان', 'آنتی‌اکسیدان', 'antioxidant'], 'full'],
    ['sexual-wellness', ['محصولات جنسی', 'سلامت جنسی', 'تقویت جنسی'], 'class'],
    ['digestive-care', ['گوارش', 'یبوست', 'ضد اسهال', 'پروبیوتیک'], 'class'],
    ['oral-care', ['دهان و دندان', 'خمیر دندان', 'خمیردندان', 'مسواک', 'دهانشویه'], 'class'],
    ['disinfectant', ['ضدعفونی کننده', 'ضدعفونی‌کننده', 'ضد عفونی کننده'], 'class'],
    ['wound-care', ['مراقبت از زخم', 'پانسمان', 'زخم بستر'], 'class'],
    [
      'medical-device',
      ['تجهیزات پزشکی', 'فشارسنج', 'تب سنج', 'تب‌سنج', 'گلوکومتر', 'تست قند'],
      'class',
    ],
    ['body-care', ['مراقبت بدن', 'لوسیون بدن', 'کرم بدن'], 'class'],
    ['eye-care', ['دور چشم', 'مراقبت چشم'], 'class'],
    ['intimate-care', ['واژن', 'واژینال', 'ناحیه تناسلی'], 'class'],
    ['foot-care', ['مراقبت پا', 'کرم پا', 'ترک پا'], 'class'],
  ];

  const tags = [];
  for (const [code, phrases, scope] of tagRules) {
    const local = scope === 'class' ? classText.local : localFull;
    const web = scope === 'class' ? classText.web : webFull;
    const item = evidenceFor(code, local, web, phrases, webRef);
    if (item) tags.push(item);
  }

  return { tags: tags.slice(0, 8), facts: facts.filter(Boolean).slice(0, 4) };
}
