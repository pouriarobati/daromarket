export const STORE_PROFILE = {
  pharmacyName: 'داروخانه دکتر صومعه',
  // Confirmed by the owner, 2026-10-23.
  phoneHref: 'tel:05143344359',
  phoneDisplay: '05143344359',
  trackingPhoneHref: 'tel:+989337735451',
  trackingPhoneDisplay: '09337735451',
  address: 'نیشابور، میدان امام خمینی، داروخانه دکتر صومعه',
  businessHours: null as string | null,
  directionsUrl:
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent('داروخانه دکتر صومعه، میدان امام خمینی، نیشابور'),
} as const;
