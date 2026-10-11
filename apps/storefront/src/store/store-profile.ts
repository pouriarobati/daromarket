export const STORE_PROFILE = {
  pharmacyName: 'داروخانه دکتر صومعه',
  // Legacy production consistently publishes these exact digits, but the 12-digit length
  // is anomalous for an Iranian landline and must be confirmed before the launch.
  phoneHref: 'tel:051433344359',
  phoneDisplay: '۰۵۱۴۳۳۳۴۴۳۵۹',
  address: 'نیشابور، میدان امام خمینی، داروخانه دکتر صومعه',
  businessHours: null as string | null,
  directionsUrl:
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent('داروخانه دکتر صومعه، میدان امام خمینی، نیشابور'),
} as const;
