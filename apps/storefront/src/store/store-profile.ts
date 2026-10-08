export const STORE_PROFILE = {
  pharmacyName: 'داروخانه دکتر صومعه',
  phoneHref: 'tel:+985143344359',
  phoneDisplay: '۰۵۱-۴۳۳۴۴۳۵۹',
  address: 'نیشابور، میدان امام خمینی، داروخانه دکتر صومعه',
  businessHours: null as string | null,
  directionsUrl:
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent('داروخانه دکتر صومعه، میدان امام خمینی، نیشابور'),
} as const;
