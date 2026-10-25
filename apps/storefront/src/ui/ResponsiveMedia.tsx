import type { components } from '@daromarket/api-client';
import { imageSrcSet, responsiveImageManifest } from './responsive-media.ts';

type Media = components['schemas']['MediaView'];

export function ResponsiveMedia({
  media,
  sizes,
  primary = false,
  alt,
  pictureClassName,
  imageClassName,
  preferLargestSource = false,
  onError,
}: {
  media: Media;
  sizes: string;
  primary?: boolean;
  alt?: string;
  pictureClassName?: string;
  imageClassName?: string;
  preferLargestSource?: boolean;
  onError?: () => void;
}) {
  const manifest = responsiveImageManifest(media);
  if (!manifest) return null;
  const source = preferLargestSource
    ? (manifest.fallback[manifest.fallback.length - 1] ?? manifest.source)
    : manifest.source;
  const webpSrcSet = manifest.fallbackMime === 'image/webp' ? '' : imageSrcSet(manifest.webp);
  return (
    <picture className={pictureClassName}>
      {webpSrcSet && <source type="image/webp" srcSet={webpSrcSet} sizes={sizes} />}
      <img
        className={imageClassName}
        src={source.url}
        srcSet={imageSrcSet(manifest.fallback)}
        sizes={sizes}
        width={source.width}
        height={source.height}
        alt={alt ?? media.alt}
        onError={onError}
        loading={primary ? 'eager' : 'lazy'}
        fetchPriority={primary ? 'high' : 'auto'}
        decoding="async"
      />
    </picture>
  );
}
