/**
 * Small GLSL helper functions emitted ahead of `mainImage` only when a block
 * uses them. They exist to keep generated code safe (no division by zero,
 * no undefined results) without duplicating sub-expressions.
 */

const GENTYPES = ["float", "vec2", "vec3", "vec4"];
const GUARD = (b) => `${b} + 1e-6 * (1.0 - abs(sign(${b})))`;

const overloads = (body) => GENTYPES.map((t) => body(t)).join("\n");

/**
 * Helper source snippets, in declaration order. GLSL needs a function declared before it is
 * called, so a helper that calls another must either be declared after it here or list it in
 * `HELPER_DEPS`; `CodegenContext.helperSource` emits dependencies first, then declaration order.
 * @type {Record<string, string>}
 */
export const HELPERS = {
  wdDiv: overloads((t) => `${t} wdDiv(${t} a, ${t} b) { return a / (${GUARD("b")}); }`),
  wdMod: overloads((t) => `${t} wdMod(${t} a, ${t} b) { return mod(a, ${GUARD("b")}); }`),
  wdNormalize: overloads((t) => `${t} wdNormalize(${t} v) { return v / max(length(v), 1e-6); }`),
  wdHsv: `vec3 wdHsv(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}`,
  // --- shapes (signed distance functions; negative inside) ---
  wdBox: `float wdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}`,
  wdSegment: `float wdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}`,
  wdSmin: `float wdSmin(float a, float b, float k) {
  k = max(k, 1e-4);
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}`,
  wdFill: `float wdFill(float d, float soft) {
  soft = max(soft, 1e-4);
  return 1.0 - smoothstep(-soft, soft, d);
}`,
  wdOutline: `float wdOutline(float d, float thickness, float soft) {
  float t = max(thickness, 0.0);
  return 1.0 - smoothstep(t, t + max(soft, 1e-4), abs(d));
}`,
  wdGlow: `float wdGlow(float d, float size) {
  float s = max(size, 1e-4);
  float g = s / (abs(d) + s);
  return g * g;
}`,

  // --- coordinate transforms (vec2 -> vec2) ---
  wdRotate: `vec2 wdRotate(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
}`,
  wdRepeat: `vec2 wdRepeat(vec2 p, float size) {
  float s = max(abs(size), 1e-4);
  return mod(p + 0.5 * s, s) - 0.5 * s;
}`,
  wdPolar: `vec2 wdPolar(vec2 p) {
  return vec2(atan(p.y, p.x + 1e-6), length(p));
}`,
  wdKaleido: `vec2 wdKaleido(vec2 p, float n) {
  float k = 6.28318 / max(floor(n), 1.0);
  float a = mod(atan(p.y, p.x + 1e-6), k);
  a = abs(a - 0.5 * k);
  return length(p) * vec2(cos(a), sin(a));
}`,

  // --- randomness ---
  wdHash: `float wdHash(float x) {
  return fract(sin(x * 127.1 + 311.7) * 43758.5453);
}
float wdHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}`,
};

/**
 * Helpers that call other helpers: `{ wdOuter: ["wdInner"] }`. They are emitted automatically
 * (the user of `wdOuter` does not need to ask for `wdInner`).
 * @type {Record<string, string[]>}
 */
export const HELPER_DEPS = {};
