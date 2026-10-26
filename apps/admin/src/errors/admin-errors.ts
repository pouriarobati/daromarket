import { CommerceError } from '@daromarket/api-client';

export interface AdminErrorDetails {
  title: string;
  message: string;
  nextStep: string | null;
  code: string | null;
  requestId: string | null;
  field: string | null;
}

type ErrorCopy = Pick<AdminErrorDetails, 'title' | 'message' | 'nextStep'>;

const errorByCode: Record<string, ErrorCopy> = {
  AuthenticationRequired: {
    title: 'نشست شما پایان یافته است',
    message: 'برای ادامه کار لازم است دوباره وارد پنل شوید.',
    nextStep: 'وارد حساب کاربری خود شوید و سپس عملیات را تکرار کنید.',
  },
  PermissionDenied: {
    title: 'دسترسی کافی ندارید',
    message: 'حساب شما مجوز انجام این عملیات را ندارد.',
    nextStep: 'از مدیر سیستم بخواهید سطح دسترسی موردنیاز را بررسی کند.',
  },
  ValidationError: {
    title: 'اطلاعات نیاز به اصلاح دارد',
    message: 'یک یا چند مقدار واردشده معتبر نیست.',
    nextStep: 'فیلدهای فرم و مقادیر الزامی را بررسی کنید.',
  },
  Conflict: {
    title: 'امکان اعمال این تغییر وجود ندارد',
    message: 'تغییر موردنظر با وضعیت فعلی اطلاعات سازگار نیست.',
    nextStep: 'اطلاعات را بررسی کنید و در صورت نیاز صفحه را تازه کنید.',
  },
  PreconditionFailed: {
    title: 'اطلاعات صفحه به‌روز نیست',
    message: 'احتمالاً اطلاعات هم‌زمان توسط شخص دیگری تغییر کرده است.',
    nextStep: 'صفحه را تازه کنید، تغییرات جدید را بررسی کنید و دوباره تلاش کنید.',
  },
  InvalidStateTransition: {
    title: 'تغییر وضعیت مجاز نیست',
    message: 'این مورد در وضعیت فعلی نمی‌تواند به وضعیت انتخاب‌شده منتقل شود.',
    nextStep: 'وضعیت فعلی و مراحل مجاز بعدی را بررسی کنید.',
  },
  PublishNotReady: {
    title: 'شرایط انتشار کامل نیست',
    message: 'برخی پیش‌نیازهای انتشار هنوز تکمیل نشده‌اند.',
    nextStep: 'موارد ضروری را تکمیل و دوباره منتشر کنید.',
  },
  MediaNotReady: {
    title: 'تصویر هنوز آماده نیست',
    message: 'پردازش تصویر انتخاب‌شده هنوز به پایان نرسیده است.',
    nextStep: 'کمی صبر کنید و وضعیت تصویر را مجدداً بررسی کنید.',
  },
  ResourceNotFound: {
    title: 'مورد درخواستی پیدا نشد',
    message: 'این رکورد ممکن است حذف شده یا جابه‌جا شده باشد.',
    nextStep: 'به فهرست برگردید و مورد را دوباره انتخاب کنید.',
  },
  RateLimited: {
    title: 'درخواست‌های زیادی ارسال شده است',
    message: 'برای حفظ پایداری سرویس، درخواست‌های مکرر موقتاً محدود شده‌اند.',
    nextStep: 'کمی صبر کنید و دوباره تلاش کنید.',
  },
  ServiceUnavailable: {
    title: 'سرویس موقتاً در دسترس نیست',
    message: 'در حال حاضر امکان پاسخ‌گویی به درخواست وجود ندارد.',
    nextStep: 'چند لحظه بعد دوباره تلاش کنید. اگر ادامه داشت، شناسه پیگیری را ارسال کنید.',
  },
};

const reasonByCode: Record<string, Pick<ErrorCopy, 'message' | 'nextStep'>> = {
  CategoryParentInactive: {
    message: 'کتگوری والد غیرفعال است؛ فعال‌سازی ساب‌کتگوری زیر آن امکان‌پذیر نیست.',
    nextStep: 'ابتدا کتگوری والد را فعال کنید.',
  },
  CategoryReferenced: {
    message: 'این کتگوری هنوز در محصول، کالکشن یا محتوای صفحه اصلی استفاده می‌شود.',
    nextStep: 'ابتدا وابستگی‌های آن را حذف یا منتقل کنید.',
  },
  CategorySubtreeNotArchived: {
    message: 'بعضی ساب‌کتگوری‌های زیرمجموعه هنوز فعال هستند.',
    nextStep: 'پیش از حذف، ساب‌کتگوری‌های زیرمجموعه را آرشیو کنید.',
  },
  CategoryRouteHistoryPreserved: {
    message: 'برای حفظ آدرس‌های قبلی و سابقه جست‌وجو، حذف دائمی این کتگوری مجاز نیست.',
    nextStep: 'در صورت نیاز، کتگوری را غیرفعال نگه دارید.',
  },
  RoleCodeExists: {
    message: 'این شناسه نقش قبلاً ثبت شده است.',
    nextStep: 'شناسه متفاوتی برای نقش انتخاب کنید.',
  },
  RoleStillAssigned: {
    message: 'این نقش هنوز به یک یا چند کاربر پنل اختصاص دارد.',
    nextStep: 'ابتدا نقش کاربران مرتبط را تغییر دهید.',
  },
  LastAccessAdminRequired: {
    message: 'این تغییر آخرین مدیر دارای مجوز مدیریت دسترسی‌ها را حذف می‌کند.',
    nextStep: 'ابتدا یک مدیر دیگر با مجوز لازم تعیین کنید.',
  },
  ShippingWeightRequiredForProductEdit: {
    message: 'وزن محصول برای ذخیره تغییرات الزامی است.',
    nextStep: 'وزن ارسال را با مقداری بیشتر از صفر ثبت کنید.',
  },
  InvalidVerifiedShippingWeight: {
    message: 'وزن ارسال معتبر نیست.',
    nextStep: 'یک وزن مثبت با واحد صحیح وارد کنید.',
  },
  ShippingWeightEvidenceRequired: {
    message: 'منبع اطلاعات وزن محصول مشخص نشده است.',
    nextStep: 'منبع معتبر وزن محصول را انتخاب یا ثبت کنید.',
  },
  BannerMediaRequired: {
    message: 'برای استفاده از این بنر، تصویر معتبر لازم است.',
    nextStep: 'تصویر بنر را انتخاب و از آماده‌شدن آن مطمئن شوید.',
  },
  BannerListRequiresBanner: {
    message: 'لیست بنر بدون هیچ بنری قابل فعال‌سازی نیست.',
    nextStep: 'حداقل یک بنر به لیست اضافه کنید.',
  },
  InactiveBanner: {
    message: 'یکی از بنرهای انتخاب‌شده غیرفعال است.',
    nextStep: 'بنر را فعال کنید یا از لیست بردارید.',
  },
  ActiveReferences: {
    message: 'این تصویر هنوز در بخش دیگری از سایت استفاده می‌شود.',
    nextStep: 'قبل از حذف تصویر، وابستگی‌های فعال آن را حذف کنید.',
  },
  PublishedHomeReference: {
    message: 'این محتوا در نسخه منتشرشده صفحه اصلی استفاده می‌شود.',
    nextStep: 'ابتدا وابستگی آن را در مدیریت صفحه اصلی اصلاح و نسخه جدید را منتشر کنید.',
  },
  CollectionReferencedByContent: {
    message: 'این کالکشن هنوز منبع کالکشن دیگر یا مقصد یکی از بنرها و لندینگ‌هاست.',
    nextStep: 'ابتدا کالکشن را از منابع و لینک‌های محتوای مرتبط بردارید و دوباره حذف کنید.',
  },
  InactiveCollectionSource: {
    message: 'منبع کالکشن انتخاب‌شده غیرفعال است.',
    nextStep: 'یک منبع فعال انتخاب کنید یا منبع فعلی را فعال کنید.',
  },
  BackgroundColorRequired: {
    message: 'رنگ پس‌زمینه سکشن مشخص نشده است.',
    nextStep: 'یک رنگ پس‌زمینه انتخاب کنید.',
  },
  GradientColorsRequired: {
    message: 'برای ساخت گرادیانت به رنگ‌های معتبر نیاز است.',
    nextStep: 'هر دو رنگ شروع و پایان را تعیین کنید.',
  },
  ArticleSlugExists: {
    message: 'آدرس انتخاب‌شده برای این مقاله قبلاً استفاده شده است.',
    nextStep: 'یک آدرس یکتا برای مقاله انتخاب کنید.',
  },
  ArticleSlugReservedByRedirect: {
    message: 'این آدرس در تاریخچه ریدایرکت‌ها ثبت شده است.',
    nextStep: 'آدرس دیگری انتخاب کنید تا لینک‌های قدیمی آسیب نبینند.',
  },
  FeatureFlagKeyExists: {
    message: 'کلید این فیچر فلگ از قبل وجود دارد.',
    nextStep: 'کلید دیگری انتخاب کنید یا فیچر فلگ موجود را ویرایش کنید.',
  },
  ShippingProviderConfigIncomplete: {
    message: 'تنظیمات سرویس ارسال کامل نیست.',
    nextStep: 'تنظیمات و اطلاعات الزامی ارائه‌دهنده ارسال را بررسی کنید.',
  },
  ImportFileTooLarge: {
    message: 'حجم فایل واردشده بیش از مقدار مجاز است.',
    nextStep: 'فایل را به چند بخش کوچک‌تر تقسیم کنید.',
  },
  MalformedCsv: {
    message: 'ساختار فایل CSV قابل خواندن نیست.',
    nextStep: 'جداکننده‌ها، نقل‌قول‌ها و سطرهای فایل را بررسی کنید.',
  },
  InvalidImportHeader: {
    message: 'عنوان ستون‌های فایل CSV با قالب موردانتظار مطابقت ندارد.',
    nextStep: 'از الگوی خروجی استاندارد برای آماده‌کردن فایل استفاده کنید.',
  },
  HomepageRequiresSection: {
    message: 'صفحه اصلی بدون سکشن قابل انتشار نیست.',
    nextStep: 'حداقل یک سکشن فعال اضافه کنید.',
  },
  InactiveLanding: {
    message: 'یکی از لندینگ‌های انتخاب‌شده غیرفعال است.',
    nextStep: 'لندینگ را فعال کنید یا آن را از صفحه اصلی بردارید.',
  },
  InactiveProductCollection: {
    message: 'یکی از کالکشن‌های انتخاب‌شده غیرفعال است.',
    nextStep: 'کالکشن را فعال کنید یا آن را از صفحه اصلی بردارید.',
  },
  InactiveBannerList: {
    message: 'یکی از لیست‌های بنر انتخاب‌شده غیرفعال است.',
    nextStep: 'لیست بنر را فعال کنید یا آن را از صفحه اصلی بردارید.',
  },
  LandingItemsRequired: {
    message: 'لندینگ باید حداقل یک آیتم داشته باشد.',
    nextStep: 'یک آیتم اضافه و سپس تغییرات را ذخیره کنید.',
  },
};

const genericError: ErrorCopy = {
  title: 'انجام درخواست ممکن نشد',
  message: 'هنگام انجام عملیات مشکلی رخ داده است.',
  nextStep: 'دوباره تلاش کنید؛ اگر مشکل ادامه داشت با پشتیبانی فنی تماس بگیرید.',
};

function safeReference(value: string): string | null {
  const trimmed = value.trim();
  return /^[a-zA-Z0-9_.:-]{1,120}$/.test(trimmed) ? trimmed : null;
}

export function describeAdminError(error: unknown): AdminErrorDetails {
  if (error instanceof CommerceError) {
    const copy =
      errorByCode[error.code] ??
      (error.status >= 500 ? (errorByCode.ServiceUnavailable ?? genericError) : genericError);
    const reasonCode = typeof error.meta['reasonCode'] === 'string' ? error.meta['reasonCode'] : '';
    const reason = reasonByCode[reasonCode];
    const field =
      typeof error.meta['field'] === 'string' ? safeReference(error.meta['field']) : null;
    return {
      ...copy,
      ...(reason ? { message: reason.message, nextStep: reason.nextStep } : {}),
      code: safeReference(error.code),
      requestId: safeReference(error.requestId),
      field,
    };
  }
  if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
    return {
      title: 'زمان پاسخ‌گویی به پایان رسید',
      message: 'سرور در زمان تعیین‌شده پاسخ نداد.',
      nextStep: 'اتصال را بررسی کنید و یک بار دیگر تلاش کنید.',
      code: null,
      requestId: null,
      field: null,
    };
  }
  if (
    error instanceof TypeError &&
    /failed to fetch|networkerror|load failed|fetch failed/i.test(error.message)
  ) {
    return {
      title: 'ارتباط با سرور برقرار نشد',
      message: 'درخواست به سرور نرسید یا پاسخ آن دریافت نشد.',
      nextStep: 'اتصال شبکه را بررسی کنید و دوباره تلاش کنید.',
      code: null,
      requestId: null,
      field: null,
    };
  }
  if (error instanceof Error) {
    const localErrors: Record<string, ErrorCopy> = {
      'Invalid image': {
        title: 'فایل تصویر معتبر نیست',
        message: 'فقط تصویر PNG، JPEG یا WebP با حجم حداکثر ۱۰ مگابایت قابل بارگذاری است.',
        nextStep: 'فرمت و حجم تصویر را اصلاح و فایل دیگری انتخاب کنید.',
      },
      'Image required': {
        title: 'تصویر الزامی است',
        message: 'برای ذخیره این مورد باید تصویر انتخاب کنید.',
        nextStep: 'تصویر مناسب را بارگذاری و دوباره ذخیره کنید.',
      },
      'Dynamic target required': {
        title: 'مقصد انتخاب نشده است',
        message: 'برای بنر با مقصد پویا باید یک آیتم مشخص انتخاب شود.',
        nextStep: 'نوع مقصد را تعیین کرده و آیتم مرتبط را انتخاب کنید.',
      },
      'At least one item required': {
        title: 'لیست آیتم‌ها خالی است',
        message: 'لندینگ باید حداقل یک آیتم داشته باشد.',
        nextStep: 'یک آیتم با تصویر و مقصد معتبر اضافه کنید.',
      },
      'Media permission required': {
        title: 'مجوز بارگذاری تصویر ندارید',
        message: 'حساب کاربری شما دسترسی لازم برای بارگذاری رسانه را ندارد.',
        nextStep: 'از مدیر پنل بخواهید مجوز بارگذاری رسانه را بررسی کند.',
      },
      'Media processing failed': {
        title: 'پردازش تصویر ناموفق بود',
        message: 'پردازش تصویر بارگذاری‌شده در سرور ناموفق بود.',
        nextStep: 'فرمت فایل را بررسی و تصویر را دوباره بارگذاری کنید.',
      },
      'Media processing pending': {
        title: 'پردازش تصویر هنوز تکمیل نشده است',
        message: 'پردازش تصویر در زمان انتظار به پایان نرسید.',
        nextStep: 'وضعیت تصویر را بررسی و پس از آماده شدن دوباره تلاش کنید.',
      },
      'Invalid slug': {
        title: 'آدرس صفحه معتبر نیست',
        message: 'اسلاگ نمی‌تواند خالی باشد یا فاصله و نویسه‌های نامعتبر داشته باشد.',
        nextStep: 'اسلاگ را اصلاح کنید و دوباره ذخیره کنید.',
      },
    };
    const local = localErrors[error.message];
    if (local) return { ...local, code: null, requestId: null, field: null };
  }
  if (error instanceof Error && error.message === 'Invalid percent') {
    return {
      title: 'درصد واردشده معتبر نیست',
      message: 'مقدار درصد باید یک عدد صحیح بین صفر تا صد باشد.',
      nextStep: 'درصد را اصلاح و دوباره ذخیره کنید.',
      code: null,
      requestId: null,
      field: null,
    };
  }
  return { ...genericError, code: null, requestId: null, field: null };
}

export function adminErrorText(error: unknown): string {
  const detail = describeAdminError(error);
  const body = [detail.message, detail.nextStep].filter(Boolean).join(' ');
  return detail.requestId && error instanceof CommerceError && !errorByCode[error.code]
    ? body + ' شناسه پیگیری: ' + detail.requestId
    : body;
}
