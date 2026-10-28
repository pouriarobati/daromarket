import type { components } from '@daromarket/api-client';

export type BannerRatio = components['schemas']['MerchandisingBannerAdmin']['ratio'];

// Width : height. Keep vertical legacy ratios readable, but offer practical banner presets.
export const bannerRatioOptions = [
  { value: '3:1', label: '3:1 — بنر نواری (1500 × 500)' },
  { value: '4:1', label: '4:1 — بنر نواری عریض (1600 × 400)' },
  { value: '5:1', label: '5:1 — نوار تبلیغاتی باریک (1500 × 300)' },
  { value: '21:9', label: '21:9 — فوق‌عریض (1680 × 720)' },
  { value: '2:1', label: '2:1 — بنر اصلی واکنش‌گرا (1600 × 800)' },
  { value: '16:9', label: '16:9 — افقی استاندارد (1280 × 720)' },
  { value: '4:3', label: '4:3 — مستطیلی (1200 × 900)' },
  { value: '1:1', label: '1:1 — مربعی (800 × 800)' },
] as const satisfies ReadonlyArray<{ value: BannerRatio; label: string }>;

export function isBannerRatioPreset(ratio: BannerRatio): boolean {
  return bannerRatioOptions.some((option) => option.value === ratio);
}

export function previewMaxWidth(ratio: BannerRatio): number {
  const [widthPart = '1', heightPart = '1'] = ratio.split(':');
  const width = Number(widthPart);
  const height = Number(heightPart);
  return width < height ? Math.round((480 * width) / height) : 840;
}
