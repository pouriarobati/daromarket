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

function canonicalJsonValue(value) {
  if (Array.isArray(value)) return value.map(canonicalJsonValue);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonicalJsonValue(value[key])]),
    );
  return value;
}

export function jsonStructurallyEqual(left, right) {
  return JSON.stringify(canonicalJsonValue(left)) === JSON.stringify(canonicalJsonValue(right));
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

function normalizedFactValue(code, value) {
  if (!value) return null;
  const text = String(value)
    .trim()
    .replace(/[)\]،,;:.\s]+$/u, '')
    .trim();
  if (!text) return null;
  if (code === 'pack-count') {
    const match = normalizeText(text).match(/(\d+(?:\.\d+)?)\s*(?:عدد|عددی)/u);
    if (match) return match[1] + ' عدد';
  }
  return text;
}

function fact(code, value, sourceKind, sourceRef, evidenceText, confidence = 0.98) {
  const normalized = normalizedFactValue(code, value);
  if (!normalized) return null;
  return { code, value: normalized, sourceKind, sourceRef, evidenceText, confidence };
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
  const match = pattern.exec(normalized);
  if (!match) return null;
  if (kind === 'pack-count') return match[1] + ' عدد';
  return match[0].replace(/[)\]،,;:.\s]+$/u, '').trim();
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

const HAIR_SPECIFIC_TAGS = new Set([
  'hair-loss-care',
  'hair-strengthening',
  'anti-dandruff',
  'hair-conditioning',
  'hair-repair',
  'anti-frizz',
  'scalp-care',
  'hair-color-care',
  'heat-protection',
  'skin-hair-nail-support',
]);

const SKIN_SPECIFIC_TAGS = new Set([
  'hydrating',
  'moisturizing',
  'sensitive-skin',
  'oily-skin',
  'dry-skin',
  'acne-care',
  'brightening',
  'anti-aging',
  'sun-protection',
  'skin-cleansing',
  'exfoliating',
  'soothing',
  'skin-repair',
]);

function pruneGenericTags(tags) {
  const codes = new Set(tags.map((item) => item.code));
  const hasAny = (set) => [...set].some((code) => codes.has(code));
  return tags.filter((item) => {
    if (item.code === 'hair-care' && hasAny(HAIR_SPECIFIC_TAGS)) return false;
    if (item.code === 'skin-care' && hasAny(SKIN_SPECIFIC_TAGS)) return false;
    if (
      item.code === 'personal-care' &&
      tags.some((candidate) => candidate.code !== 'personal-care')
    )
      return false;
    return true;
  });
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
    ['hair-loss-care', ['ضد ریزش', 'ریزش مو', 'ماینوکسیدیل'], 'full'],
    ['anti-dandruff', ['ضد شوره', 'شوره سر'], 'full'],
    ['hair-strengthening', ['تقویت مو', 'تقویت کننده مو', 'تقویت‌کننده مو'], 'full'],
    ['sun-protection', ['ضد آفتاب', 'ضدآفتاب', 'ضد افتاب', 'ضدافتاب', 'spf'], 'full'],
    [
      'sensitive-skin',
      ['پوست حساس', 'پوست های حساس', 'پوست‌های حساس', 'پوستهای حساس', 'خشک و حساس'],
      'full',
    ],
    ['oily-skin', ['پوست چرب'], 'full'],
    ['dry-skin', ['پوست خشک', 'پوست های خشک', 'پوست‌های خشک', 'پوستهای خشک'], 'full'],
    ['acne-care', ['ضد جوش', 'ضدجوش', 'آکنه', 'پوست مستعد جوش'], 'full'],
    ['brightening', ['روشن کننده', 'روشن‌کننده'], 'full'],
    [
      'anti-aging',
      [
        'ضد چروک',
        'ضدچروک',
        'چروک پوست',
        'چروک',
        'لیفتینگ',
        'لیفت کننده',
        'سفت کننده پوست',
        'سفت کننده',
      ],
      'full',
    ],
    [
      'natural',
      ['عصاره گیاهی', 'ترکیبات گیاهی', 'کاملا گیاهی', 'کاملاً گیاهی', 'منشا گیاهی', 'منشأ گیاهی'],
      'full',
    ],
    ['baby-care', ['نوزاد', 'کودک', 'کودکان', 'چایلد', 'پدیا', 'شیر خشک', 'بیبی میل'], 'class'],
    ['women-care', ['بانوان', 'خانم ها', 'خانم‌ها'], 'class'],
    ['men-care', ['آقایان', 'مردان'], 'class'],
    ['senior-care', ['سالمند', 'سالمندان'], 'class'],
    ['sports-nutrition', ['مکمل بدنسازی', 'مکمل ورزشی', 'تغذیه ورزشی'], 'class'],
    [
      'sports-protein',
      [
        'پروتئین وی',
        'وی پروتئین',
        'whey protein',
        'ایزو وی',
        'وی پرو',
        'پیور پروتئین',
        'پروتئین بار',
        'وی اف بی آر',
      ],
      'class',
    ],
    ['creatine', ['کراتین', 'creatine'], 'class'],
    ['bcaa', ['bcaa', 'بی سی ای ای'], 'class'],
    ['gainer', ['گینر', 'weight gainer'], 'class'],
    ['probiotic', ['پروبیوتیک', 'probiotic'], 'class'],
    [
      'immune-support',
      ['تقویت سیستم ایمنی', 'حمایت از سیستم ایمنی', 'ایمنی بدن', 'ایمیون', 'ایمیونیتی', 'نو فلو'],
      'class',
    ],
    [
      'bone-joint-care',
      [
        'مفاصل',
        'مفصل',
        'استخوان و مفاصل',
        'سلامت استخوان',
        'استئو',
        'گلوکزامین',
        'کندرویتین',
        'آرترو',
        'کارتیژن',
        'فلکسا',
        'فلکسوم',
        'پریفلکس',
        'آوودین',
        'سلدرین',
        'آلفلکسیل',
        'بون آرکو',
        'کالمرز',
        'شارک کارتیلاج',
      ],
      'class',
    ],
    [
      'iron-supplement',
      [
        'مکمل آهن',
        'قرص آهن',
        'آهن',
        'کم خونی',
        'هماتینیک',
        'آیزن',
        'آیرون',
        'فروس',
        'فروگلوبین',
        'ففول',
        'سیدرال',
        'فرومین',
        'نیوهم',
        'آیروسینات',
      ],
      'class',
    ],
    ['calcium-supplement', ['مکمل کلسیم', 'کلسیم'], 'class'],
    [
      'vitamin-d',
      ['ویتامین d', 'ویتامین دی', 'ویتامین د3', 'ویتامین د 3', 'd3', 'دی ویژل'],
      'class',
    ],
    ['magnesium', ['منیزیم', 'magnesium', 'مگنی', 'مگویت', 'مگنترا'], 'class'],
    ['zinc', ['زینک', 'zinc'], 'class'],
    ['omega-3', ['امگا 3', 'امگا3', 'omega 3', 'omega-3'], 'class'],
    [
      'multivitamin',
      [
        'مولتی ویتامین',
        'مولتی‌ویتامین',
        'مولتی دیلی',
        'مولتی کامپلیت',
        'دیلی فرش',
        'ویتامین پلاس',
        'ویتامکس',
        'multivitamin',
      ],
      'class',
    ],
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
    ['collagen', ['کلاژن', 'کلاژینو', 'collagen'], 'class'],
    ['l-carnitine', ['ال کارنیتین', 'ال-کارنیتین', 'l-carnitine', 'l carnitine'], 'class'],
    [
      'l-arginine',
      ['ال آرژنین', 'ال-آرژینین', 'ال آرژینین', 'ال-آرژینین', 'l-arginine', 'l arginine'],
      'class',
    ],
    ['glutamine', ['گلوتامین', 'glutamine'], 'class'],
    [
      'weight-management',
      [
        'کاهش وزن',
        'چربی سوز',
        'چربی‌سوز',
        'مدیریت وزن',
        'کاهش اشتها',
        'اسلیم لست',
        'کم کالری',
        'استویا',
      ],
      'class',
    ],
    ['appetite-support', ['اشتها آور', 'اشتهاآور', 'افزایش اشتها', 'جنرال تونیک'], 'class'],
    ['liver-support', ['کبد', 'صفرا و کبد', 'سلامت کبد', 'لیور'], 'class'],
    ['cardiovascular-support', ['قلب و عروق', 'سلامت قلب', 'قلب و گردش خون', 'کوکیوتن'], 'class'],
    ['prostate-support', ['پروستات', 'پروستا', 'prostate'], 'class'],
    ['fertility-support', ['باروری', 'تقویت باروری', 'بهبود باروری', 'اوزیل'], 'class'],
    ['pregnancy-lactation', ['بارداری و شیردهی', 'بارداری', 'شیردهی', 'پرگمام', 'یدوفول'], 'class'],
    [
      'sleep-support',
      ['خواب', 'خواب آور', 'خواب‌آور', 'تنظیم کننده خواب', 'اسلیپ', 'ملاتونین'],
      'class',
    ],
    ['respiratory-care', ['سرماخوردگی', 'سرفه', 'تنفسی', 'آلرژی', 'گل بنفشه'], 'class'],
    [
      'memory-focus',
      ['حافظه', 'تمرکز', 'تقویت حافظه', 'ممورال', 'جینکو', 'سیتی کولین', 'سیتیکولین', 'نوروتک'],
      'class',
    ],
    ['skin-hair-nail-support', ['پوست مو و ناخن', 'پوست و مو و ناخن', 'مو و ناخن'], 'class'],
    ['pain-inflammation', ['درد و التهاب', 'ضد درد', 'التهاب'], 'class'],
    ['blood-sugar-support', ['قند خون', 'دیابتی', 'دیابت', 'سنسولین'], 'class'],
    ['antioxidant', ['آنتی اکسیدان', 'آنتی‌اکسیدان', 'antioxidant'], 'full'],
    ['sexual-wellness', ['محصولات جنسی', 'سلامت جنسی', 'تقویت جنسی', 'تاخیری'], 'class'],
    [
      'digestive-care',
      [
        'گوارش',
        'یبوست',
        'ضد اسهال',
        'پروبیوتیک',
        'دایجست',
        'دایجسبس',
        'لاکتوسیم',
        'لاکتول',
        'بیولاکس',
        'لاکسا',
      ],
      'class',
    ],
    ['oral-care', ['دهان و دندان', 'خمیر دندان', 'خمیردندان', 'مسواک', 'دهانشویه'], 'class'],
    ['disinfectant', ['ضدعفونی کننده', 'ضدعفونی‌کننده', 'ضد عفونی کننده'], 'class'],
    [
      'wound-care',
      [
        'مراقبت از زخم',
        'ترمیم زخم',
        'ترمیم کننده زخم',
        'ترمیم‌کننده زخم',
        'بهبود زخم',
        'پانسمان',
        'زخم بستر',
        'آناهیل',
      ],
      'class',
    ],
    [
      'medical-device',
      ['تجهیزات پزشکی', 'فشارسنج', 'تب سنج', 'تب‌سنج', 'گلوکومتر', 'تست قند'],
      'class',
    ],
    ['body-care', ['مراقبت بدن', 'لوسیون بدن', 'کرم بدن', 'شامپو بدن', 'دست و بدن'], 'class'],
    ['eye-care', ['دور چشم', 'مراقبت چشم', 'آی ویت', 'ویژن', 'لوتئین', 'محلول لنز'], 'class'],
    ['intimate-care', ['واژن', 'واژینال', 'ناحیه تناسلی'], 'class'],
    ['foot-care', ['مراقبت پا', 'کرم پا', 'ترک پا'], 'class'],
    ['personal-care', ['مراقبت شخصی'], 'class'],
    [
      'skin-care',
      [
        'مراقبت پوست',
        'مراقبت از پوست',
        'شیر پاک کن',
        'لوسیون صورت',
        'تونیک نرم کننده پوست',
        'صابون مایع',
      ],
      'class',
    ],
    [
      'hair-care',
      [
        'مراقبت مو',
        'مراقبت از مو',
        'شیر مو',
        'لوسیون مو',
        'فوم پس از کاشت مو',
        'محلول مو',
        'سرم ابرو',
        'احیا کننده ابرو',
        'تقویت کننده مژه',
        'تقویت‌کننده مژه',
      ],
      'class',
    ],
    ['hair-conditioning', ['نرم کننده مو', 'نرم‌کننده مو', 'conditioner'], 'full'],
    ['hair-repair', ['ترمیم مو', 'بازسازی مو', 'موهای آسیب دیده', 'موهای آسیب‌دیده'], 'full'],
    ['anti-frizz', ['ضد وز', 'وز مو', 'anti frizz', 'anti-frizz'], 'full'],
    ['scalp-care', ['پوست سر', 'اسکالپ', 'scalp'], 'full'],
    ['hair-color-care', ['موی رنگ شده', 'موی رنگ‌شده', 'موهای رنگ شده', 'موهای رنگ‌شده'], 'full'],
    ['heat-protection', ['محافظت حرارتی مو', 'محافظت در برابر حرارت', 'heat protect'], 'full'],
    [
      'skin-cleansing',
      [
        'پاک کننده صورت',
        'پاک‌کننده صورت',
        'پاکسازی پوست',
        'شستشوی صورت',
        'شوینده پوست',
        'میسلار',
        'تونر',
        'cleanser',
      ],
      'full',
    ],
    ['exfoliating', ['لایه بردار', 'لایه‌بردار', 'اسکراب', 'aha', 'bha', 'exfoliat'], 'full'],
    ['soothing', ['تسکین دهنده', 'تسکین‌دهنده', 'آرامش پوست', 'کاهش التهاب'], 'full'],
    [
      'lip-care',
      ['بالم لب', 'مراقبت لب', 'ترمیم کننده لب', 'ترمیم‌کننده لب', 'lip balm', 'lip care'],
      'full',
    ],
    [
      'deodorant',
      ['ضد تعریق', 'ضدتعریق', 'دئودورانت', 'کنترل تعریق', 'antiperspirant', 'deodorant'],
      'full',
    ],
    ['nasal-care', ['مراقبت بینی', 'سینوس', 'nasal', 'sinus'], 'full'],
    [
      'nutritional-supplement',
      ['مکمل تغذیه ای', 'مکمل تغذیه‌ای', 'مکمل رژیمی', 'مکمل غذایی'],
      'class',
    ],
    ['fiber', ['فیبر', 'fiber'], 'full'],
    [
      'enteral-nutrition',
      ['انترامیل', 'اینفاترینی', 'تغذیه کامل', 'تغذیه تکمیلی', 'meal replacement'],
      'full',
    ],
    ['vitamin-a', ['ویتامین a', 'ویتامین آ', 'vitamin a'], 'class'],
    ['vitamin-b12', ['ویتامین b12', 'ویتامین ب12', 'ویتامین ب 12', 'b12'], 'class'],
    ['vitamin-b6', ['ویتامین b6', 'ویتامین ب6', 'b6'], 'class'],
    ['folic-acid', ['فولیک اسید', 'فولات', 'folic acid'], 'class'],
    ['chromium', ['کروم', 'chromium'], 'class'],
    ['curcumin', ['کورکومین', 'زردچوبه', 'curcumin'], 'class'],
    ['royal-jelly', ['رویال ژل', 'ژل رویال', 'رویال ژلی', 'تانگ فورت', 'royal jelly'], 'class'],
    [
      'energy-support',
      [
        'افزایش انرژی',
        'کاهش خستگی',
        'رفع خستگی',
        'انرژی زا',
        'انرژی‌زا',
        'انرژی درینک',
        'energy',
        'fatigue',
      ],
      'full',
    ],
    [
      'stress-support',
      ['کاهش استرس', 'مدیریت استرس', 'کاهش اضطراب', 'آرامش ذهنی', 'stress relief'],
      'full',
    ],
    [
      'urinary-care',
      ['مجاری ادراری', 'عفونت ادراری', 'کرنبری', 'ارومکس', 'سیستون', 'cranberry', 'urinary tract'],
      'full',
    ],
    [
      'skin-repair',
      [
        'ترمیم کننده پوست',
        'اسکار',
        'ترمیم‌کننده پوست',
        'بازسازی پوست',
        'بازسازی کننده پوست',
        'بازسازی‌کننده پوست',
        'skin repair',
      ],
      'full',
    ],
  ];

  const tags = [];
  for (const [code, phrases, scope] of tagRules) {
    const local = scope === 'class' ? classText.local : localFull;
    const web = scope === 'class' ? classText.web : webFull;
    const item = evidenceFor(code, local, web, phrases, webRef);
    if (item) tags.push(item);
  }

  if (!tags.length) {
    const title = normalizeText(product.title);
    const category = normalizeText(product.category_name);
    const addFallback = (code, reason, confidence) =>
      tags.push({
        code,
        sourceKind: 'local_catalog',
        sourceRef: null,
        evidenceText: reason,
        confidence,
      });

    if (
      /فشارسنج|تب سنج|تب‌سنج|گلوکومتر|نوار تست|لانست|ماسک پزشکی|دستگاه/.test(title) ||
      /تجهیزات پزشکی/.test(category)
    )
      addFallback('medical-device', 'fallback از عنوان/دسته‌بندی تجهیزات پزشکی', 0.9);
    else if (
      /شامپو|تونیک مو|ماسک مو|نرم کننده مو|نرم‌کننده مو|سرم مو|اسپری مو/.test(title) ||
      /مراقبت از مو/.test(category)
    )
      addFallback('hair-care', 'fallback از عنوان/دسته‌بندی مراقبت مو', 0.86);
    else if (
      /ضد آفتاب|ضدآفتاب|تونر|میسلار|بالم لب|سرم پوست|سرم صورت|کرم/.test(title) ||
      /مراقبت از پوست/.test(category)
    )
      addFallback('skin-care', 'fallback از عنوان/دسته‌بندی مراقبت پوست', 0.84);
    else if (/مکمل/.test(category))
      addFallback('nutritional-supplement', 'fallback از دسته‌بندی مکمل', 0.9);
    else if (/آرایشی/.test(category))
      addFallback('beauty-care', 'fallback از دسته‌بندی آرایشی', 0.86);
    else if (/قرص|کپسول|سافت[ -]?ژل|شربت|ساشه|پودر/.test(title))
      addFallback(
        'nutritional-supplement',
        'fallback محافظه‌کارانه برای فرآورده خوراکی/مکمل فاقد سیگنال تخصصی کافی',
        0.7,
      );
    else addFallback('personal-care', 'fallback عمومی برای محصول فاقد سیگنال تخصصی کافی', 0.72);
  }

  return { tags: pruneGenericTags(tags).slice(0, 8), facts: facts.filter(Boolean).slice(0, 4) };
}
