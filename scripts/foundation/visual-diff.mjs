// Pure pixel diagnostics for reviewable Admin visual regressions.
// Never treats an unapproved image difference as a passing golden comparison.
export function analyzeVisualDiff(reference, current, threshold = 45) {
  for (const image of [reference, current]) {
    if (
      !Number.isSafeInteger(image.width) ||
      !Number.isSafeInteger(image.height) ||
      image.width <= 0 ||
      image.height <= 0 ||
      image.channels !== 4 ||
      image.data.length !== image.width * image.height * 4
    ) {
      throw new Error('Visual comparison requires complete RGBA image buffers');
    }
  }
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1020)
    throw new Error('Invalid pixel difference threshold');

  const referenceSize = { width: reference.width, height: reference.height };
  const currentSize = { width: current.width, height: current.height };
  if (reference.width !== current.width || reference.height !== current.height) {
    return {
      status: 'geometry_changed',
      referenceSize,
      currentSize,
      changedPixels: null,
      changedPercent: null,
      bounds: null,
    };
  }

  let changedPixels = 0;
  let minX = reference.width;
  let minY = reference.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < reference.height; y++) {
    for (let x = 0; x < reference.width; x++) {
      const i = (y * reference.width + x) * 4;
      const difference =
        Math.abs(reference.data[i] - current.data[i]) +
        Math.abs(reference.data[i + 1] - current.data[i + 1]) +
        Math.abs(reference.data[i + 2] - current.data[i + 2]) +
        Math.abs(reference.data[i + 3] - current.data[i + 3]);
      if (difference <= threshold) continue;
      changedPixels++;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return {
    status: changedPixels === 0 ? 'pixel_match' : 'pixel_changed',
    referenceSize,
    currentSize,
    changedPixels,
    changedPercent: Number(
      ((changedPixels / (reference.width * reference.height)) * 100).toFixed(2),
    ),
    bounds: changedPixels ? { minX, minY, maxX, maxY } : null,
  };
}
