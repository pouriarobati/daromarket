export type ConfigField = {
  key: string;
  title: string;
  service: string;
  kind: 'secret' | 'setting';
  hint: string;
  validate: (value: string) => boolean;
};

const bounded = (min: number, max: number) => (value: string) =>
  value.length >= min && value.length <= max && value.trim() === value && !/[\r\n\0]/.test(value);
const integer = (min: number, max: number) => (value: string) =>
  /^(0|[1-9][0-9]*)$/.test(value) && Number(value) >= min && Number(value) <= max;
const identifier = (min: number, max: number) => (value: string) =>
  value.length >= min && value.length <= max && /^[a-zA-Z0-9_-]+$/.test(value);

// Explicit allowlist. Root keys, DB URLs, sessions, encryption master keys and S3
// bootstrap credentials must remain in the deployment secret store.
export const editableConfigFields: readonly ConfigField[] = [
  {
    key: 'DARO_ZIBAL_MERCHANT',
    title: 'شناسه پذیرنده زیبال',
    service: 'zibal',
    kind: 'secret',
    hint: 'تغییر هنگام تراکنش‌های باز مجاز نیست.',
    validate: identifier(3, 128),
  },
  {
    key: 'DARO_ZIBAL_TIMEOUT_MS',
    title: 'مهلت پاسخ زیبال (میلی‌ثانیه)',
    service: 'zibal',
    kind: 'setting',
    hint: '۵۰۰ تا ۱۵۰۰۰',
    validate: integer(500, 15000),
  },
  {
    key: 'DARO_DIGIPAY_USERNAME',
    title: 'نام کاربری دیجی‌پی',
    service: 'digipay',
    kind: 'secret',
    hint: 'فقط جایگزینی؛ مقدار قبلی قابل نمایش نیست.',
    validate: bounded(1, 512),
  },
  {
    key: 'DARO_DIGIPAY_PASSWORD',
    title: 'رمز عبور دیجی‌پی',
    service: 'digipay',
    kind: 'secret',
    hint: 'فقط جایگزینی؛ مقدار قبلی قابل نمایش نیست.',
    validate: bounded(1, 512),
  },
  {
    key: 'DARO_DIGIPAY_CLIENT_ID',
    title: 'Client ID دیجی‌پی',
    service: 'digipay',
    kind: 'secret',
    hint: 'فقط جایگزینی؛ مقدار قبلی قابل نمایش نیست.',
    validate: bounded(1, 512),
  },
  {
    key: 'DARO_DIGIPAY_CLIENT_SECRET',
    title: 'Client Secret دیجی‌پی',
    service: 'digipay',
    kind: 'secret',
    hint: 'فقط جایگزینی؛ مقدار قبلی قابل نمایش نیست.',
    validate: bounded(1, 512),
  },
  {
    key: 'DARO_DIGIPAY_SELLER_ID',
    title: 'Seller ID دیجی‌پی',
    service: 'digipay',
    kind: 'secret',
    hint: 'شناسه قراردادی',
    validate: bounded(1, 512),
  },
  {
    key: 'DARO_DIGIPAY_SUPPLIER_ID',
    title: 'Supplier ID دیجی‌پی',
    service: 'digipay',
    kind: 'secret',
    hint: 'شناسه قراردادی',
    validate: bounded(1, 512),
  },
  {
    key: 'DARO_DIGIPAY_CATEGORY_ID',
    title: 'Category ID دیجی‌پی',
    service: 'digipay',
    kind: 'secret',
    hint: 'شناسه قراردادی',
    validate: bounded(1, 512),
  },
  {
    key: 'DARO_DIGIPAY_TIMEOUT_MS',
    title: 'مهلت پاسخ دیجی‌پی',
    service: 'digipay',
    kind: 'setting',
    hint: '۵۰۰ تا ۱۵۰۰۰ میلی‌ثانیه',
    validate: integer(500, 15000),
  },
  {
    key: 'DARO_TAPIN_AUTHORIZATION',
    title: 'Authorization تاپین',
    service: 'tapin',
    kind: 'secret',
    hint: 'توکن اتصال تاپین',
    validate: bounded(1, 1024),
  },
  {
    key: 'DARO_TAPIN_SHOP_ID',
    title: 'Shop ID تاپین',
    service: 'tapin',
    kind: 'secret',
    hint: 'شناسه فروشگاه تاپین',
    validate: (v) => /^[a-zA-Z0-9-]{8,128}$/.test(v),
  },
  {
    key: 'DARO_TAPIN_TIMEOUT_MS',
    title: 'مهلت پاسخ تاپین',
    service: 'tapin',
    kind: 'setting',
    hint: '۵۰۰ تا ۸۰۰۰ میلی‌ثانیه',
    validate: integer(500, 8000),
  },
  {
    key: 'DARO_KAVENEGAR_API_KEY',
    title: 'API Key کاوه‌نگار',
    service: 'kavenegar',
    kind: 'secret',
    hint: 'برای OTP و هشدارهای پیامکی',
    validate: identifier(8, 256),
  },
  {
    key: 'DARO_KAVENEGAR_OTP_TEMPLATE',
    title: 'قالب OTP کاوه‌نگار',
    service: 'kavenegar',
    kind: 'setting',
    hint: 'نام قالب ثبت‌شده در پنل کاوه‌نگار',
    validate: (v) => /^[a-zA-Z][a-zA-Z0-9-]{0,63}$/.test(v),
  },
  {
    key: 'DARO_KAVENEGAR_TIMEOUT_MS',
    title: 'مهلت پاسخ کاوه‌نگار',
    service: 'kavenegar',
    kind: 'setting',
    hint: '۵۰۰ تا ۱۰۰۰۰ میلی‌ثانیه',
    validate: integer(500, 10000),
  },
  {
    key: 'DARO_SMS_DAILY_CAP',
    title: 'سقف روزانه پیامک',
    service: 'kavenegar',
    kind: 'setting',
    hint: '۱ تا ۱۰۰۰۰ پیامک',
    validate: integer(1, 10000),
  },
  {
    key: 'DARO_SMS_MAX_ATTEMPTS',
    title: 'حداکثر تلاش ارسال',
    service: 'kavenegar',
    kind: 'setting',
    hint: '۱ تا ۳ تلاش',
    validate: integer(1, 3),
  },
  {
    key: 'DARO_NIKSMS_USERNAME',
    title: 'نام کاربری نیک‌اس‌ام‌اس',
    service: 'niksms',
    kind: 'secret',
    hint: 'همگام‌سازی دفترچه مخاطبان',
    validate: bounded(1, 256),
  },
  {
    key: 'DARO_NIKSMS_PASSWORD',
    title: 'رمز نیک‌اس‌ام‌اس',
    service: 'niksms',
    kind: 'secret',
    hint: 'همگام‌سازی دفترچه مخاطبان',
    validate: bounded(1, 512),
  },
  {
    key: 'DARO_NIKSMS_TIMEOUT_MS',
    title: 'مهلت پاسخ نیک‌اس‌ام‌اس',
    service: 'niksms',
    kind: 'setting',
    hint: '۵۰۰ تا ۱۵۰۰۰ میلی‌ثانیه',
    validate: integer(500, 15000),
  },
];

export const protectedConfigFields = [
  {
    title: 'اتصال PostgreSQL',
    service: 'infrastructure',
    keys: ['DARO_DB_URL', 'DARO_MIGRATION_DB_URL'],
  },
  {
    title: 'کلیدهای هویت و Session',
    service: 'infrastructure',
    keys: [
      'DARO_IDENTITY_LOOKUP_KEY',
      'DARO_IDENTITY_ENCRYPTION_KEY',
      'DARO_IDENTITY_KEY_VERSION',
      'DARO_CONFIG_VAULT_KEY',
    ],
  },
  {
    title: 'حافظه فایل و تصاویر S3',
    service: 'infrastructure',
    keys: ['DARO_S3_ACCESS_KEY', 'DARO_S3_SECRET_KEY'],
  },
  {
    title: 'محدوده‌ها و وضعیت پرداخت واقعی',
    service: 'infrastructure',
    keys: [
      'DARO_DIGIPAY_MODE',
      'DARO_DIGIPAY_ENABLED',
      'DARO_ZIBAL_ENABLED',
      'DARO_TAPIN_ENABLED',
      'DARO_DIGIPAY_DELIVERY_ENABLED',
      'DARO_DIGIPAY_BNPL_ONLY_CONFIRMED',
      'DARO_DIGIPAY_ORDER_NUMBER_AS_INVOICE_APPROVED',
      'DARO_CORS_ORIGINS',
      'DARO_TRUST_PROXY_CIDRS',
    ],
  },
  {
    title: 'گیت فعال‌سازی ارتباطات',
    service: 'infrastructure',
    keys: ['DARO_SMS_PROVIDER', 'DARO_SMS_OUTBOUND_ENABLED', 'DARO_NIKSMS_CONTACT_SYNC_ENABLED'],
  },
] as const;

export function configField(key: string): ConfigField | undefined {
  return editableConfigFields.find((field) => field.key === key);
}
