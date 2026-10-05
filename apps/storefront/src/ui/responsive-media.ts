import type { components } from '@daromarket/api-client';

type Media = components['schemas']['MediaView'];
export type MediaDerivative = Media['derivatives'][number];

export interface ResponsiveImageManifest {
  source: MediaDerivative;
  fallback: MediaDerivative[];
  webp: MediaDerivative[];
  fallbackMime: MediaDerivative['mimeType'];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeUrl(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value !== value.trim() ||
    /[\s\u0000-\u001f\u007f,]/u.test(value)
  )
    return false;
  try {
    const parsed = new URL(value);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.username === '' &&
      parsed.password === ''
    );
  } catch {
    return false;
  }
}

function safeDerivative(value: unknown): value is MediaDerivative {
  if (!isRecord(value)) return false;
  return (
    typeof value.profile === 'string' &&
    value.profile.length > 0 &&
    safeUrl(value.url) &&
    typeof value.width === 'number' &&
    Number.isSafeInteger(value.width) &&
    value.width > 0 &&
    value.width <= 10_000 &&
    typeof value.height === 'number' &&
    Number.isSafeInteger(value.height) &&
    value.height > 0 &&
    value.height <= 10_000 &&
    (value.mimeType === 'image/jpeg' ||
      value.mimeType === 'image/png' ||
      value.mimeType === 'image/webp')
  );
}

function sortedUnique(items: MediaDerivative[]): MediaDerivative[] {
  const sorted = [...items].sort((a, b) => a.width - b.width || a.height - b.height);
  const byWidth = new Map<number, MediaDerivative>();
  for (const item of sorted) if (!byWidth.has(item.width)) byWidth.set(item.width, item);
  return [...byWidth.values()];
}

export function responsiveImageManifest(value: unknown): ResponsiveImageManifest | null {
  if (
    !isRecord(value) ||
    typeof value.assetId !== 'string' ||
    value.assetId.length === 0 ||
    typeof value.manifestVersion !== 'string' ||
    value.manifestVersion.length === 0 ||
    typeof value.alt !== 'string' ||
    !Array.isArray(value.derivatives) ||
    value.derivatives.length === 0 ||
    !value.derivatives.every(safeDerivative)
  )
    return null;

  const derivatives = value.derivatives;
  const webp = sortedUnique(derivatives.filter((item) => item.mimeType === 'image/webp'));
  const jpeg = sortedUnique(derivatives.filter((item) => item.mimeType === 'image/jpeg'));
  const png = sortedUnique(derivatives.filter((item) => item.mimeType === 'image/png'));
  const fallback = jpeg.length ? jpeg : png.length ? png : webp;
  const source = fallback[0];
  if (!source) return null;
  return { source, fallback, webp, fallbackMime: source.mimeType };
}

export function imageSrcSet(items: readonly MediaDerivative[]): string {
  return items.map((item) => `${item.url} ${item.width}w`).join(', ');
}
