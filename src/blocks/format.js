/**
 * Format a JS number as a GLSL float literal (always has a decimal point, so
 * `1` never becomes an int that GLSL refuses to mix with floats).
 * @param {number} n
 * @returns {string}
 */
export function toGlslFloat(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "0.0";
  const s = String(v);
  return /[.eE]/.test(s) ? s : `${s}.0`;
}
