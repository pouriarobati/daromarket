export const STORE_PROFILE = {
  pharmacyName: 'داروخانه دکتر صومعه',
  // Production Contact block: 43344359-051 (footer contains an extra 3).
  phoneHref: 'tel:+985143344359',
  phoneDisplay: '۰۵۱-۴۳۳۴۴۳۵۹',
  trackingPhoneHref: 'tel:+989337735451',
  trackingPhoneDisplay: '۰۹۳۳۷۷۳۵۴۵۱',
  address: 'نیشابور، میدان امام خمینی، داروخانه دکتر صومعه',
  businessHours: null as string | null,
  directionsUrl:
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent('داروخانه دکتر صومعه، میدان امام خمینی، نیشابور'),
} as const;
