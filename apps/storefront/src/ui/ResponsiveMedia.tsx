import type { components } from '@daromarket/api-client';

type Media = components['schemas']['MediaView'];

export function ResponsiveMedia({
  media,
  sizes,
  primary = false,
}: {
  media: Media;
  sizes: string;
  primary?: boolean;
}) {
  const derivatives = media.derivatives.filter((item) => item.width > 0 && item.height > 0);
  const webp = derivatives.filter((item) => item.mimeType === 'image/webp');
  const fallback = derivatives.filter((item) => item.mimeType !== 'image/webp');
  const candidates = (fallback.length ? fallback : webp).sort((a, b) => a.width - b.width);
  const source = candidates[0];
  if (!source) return null;
  const srcSet = (items: typeof derivatives) =>
    [...new Map(items.map((item) => [item.width, item])).values()]
      .map((item) => `${item.url} ${item.width}w`)
      .join(', ');
  return (
    <picture>
      {webp.length > 0 && <source type="image/webp" srcSet={srcSet(webp)} sizes={sizes} />}
      <img
        src={source.url}
        srcSet={srcSet(candidates)}
        sizes={sizes}
        width={source.width}
        height={source.height}
        alt={media.alt}
        loading={primary ? 'eager' : 'lazy'}
        fetchPriority={primary ? 'high' : 'auto'}
      />
    </picture>
  );
}
