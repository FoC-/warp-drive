/** Render scales the Quality button cycles through (1 = full resolution). */
export const QUALITY_STEPS = [1, 0.75, 0.5];

/** Never render more than this many device pixels per CSS pixel (4K phones would melt). */
export const MAX_DEVICE_PIXEL_RATIO = 2;

/** @param {number} scale @returns {number} the step after `scale`, wrapping around */
export function nextQuality(scale) {
  const i = QUALITY_STEPS.indexOf(scale);
  return QUALITY_STEPS[(i + 1) % QUALITY_STEPS.length];
}

/** @param {number} scale @returns {number | null} the next lower step, or null at the lowest */
export function lowerQuality(scale) {
  const i = QUALITY_STEPS.indexOf(scale);
  return i >= 0 && i < QUALITY_STEPS.length - 1 ? QUALITY_STEPS[i + 1] : null;
}

/** @param {number} scale @returns {string} e.g. "0.75x" */
export const qualityLabel = (scale) => `${scale}x`;

/**
 * Drawing-buffer size for a canvas.
 * @param {number} cssWidth
 * @param {number} cssHeight
 * @param {number} devicePixelRatio window.devicePixelRatio
 * @param {number} scale quality step
 * @returns {{ width: number, height: number }} at least 1x1
 */
export function bufferSize(cssWidth, cssHeight, devicePixelRatio, scale) {
  const dpr = Math.min(devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO) * scale;
  return {
    width: Math.max(1, Math.round(cssWidth * dpr)),
    height: Math.max(1, Math.round(cssHeight * dpr)),
  };
}
