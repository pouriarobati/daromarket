import sharp from 'sharp';

/** Full-bleed media for banners: no trim, square padding, or forced crop. */
export async function renderBannerDerivative(
  bytes: Buffer,
  width: number,
  format: 'webp' | 'jpeg',
) {
  const pipeline = sharp(bytes, { limitInputPixels: 40_000_000, failOn: 'warning' })
    .rotate()
    .resize({ width, withoutEnlargement: true });
  return (format === 'jpeg' ? pipeline.flatten({ background: '#ffffff' }) : pipeline)
    .toFormat(format, { quality: format === 'jpeg' ? 90 : 88 })
    .timeout({ seconds: 10 })
    .toBuffer({ resolveWithObject: true });
}

/**
 * Square public derivatives. WebP-v3 preserves source transparency; JPEG
 * deliberately uses an opaque white fallback because JPEG has no alpha.
 * Older v1/v2 events retain their legacy opaque WebP rendering.
 */
export async function renderSquareDerivative(
  bytes: Buffer,
  width: number,
  format: 'webp' | 'jpeg',
  preserveWebpAlpha: boolean,
) {
  const inner = Math.round(width * 0.84);
  const background = format === 'webp' && preserveWebpAlpha ? '#00000000' : '#ffffff';
  const pipeline = sharp(bytes, { limitInputPixels: 40_000_000, failOn: 'warning' })
    .rotate()
    .trim({ threshold: 14 })
    .resize({ width: inner, height: inner, fit: 'contain', background })
    .extend({
      top: Math.floor((width - inner) / 2),
      bottom: Math.ceil((width - inner) / 2),
      left: Math.floor((width - inner) / 2),
      right: Math.ceil((width - inner) / 2),
      background,
    });
  return (background === '#ffffff' ? pipeline.flatten({ background }) : pipeline)
    .toFormat(format, format === 'jpeg' ? { quality: 90 } : { quality: 88 })
    .timeout({ seconds: 10 })
    .toBuffer({ resolveWithObject: true });
}
