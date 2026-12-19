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
  // --- more shapes (signed distance, negative inside) ---
  wdRoundBox: `float wdRoundBox(vec2 p, vec2 b, float r) {
  r = clamp(r, 0.0, min(b.x, b.y));
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}`,
  wdPolygon: `float wdPolygon(vec2 p, float r, float n) {
  float k = 6.28318 / clamp(floor(n), 3.0, 16.0);
  float a = atan(p.x, p.y + 1e-6) + 0.5 * k;
  return cos(floor(0.5 + a / k) * k - a) * length(p) - r * cos(0.5 * k);
}`,
  wdStar: `float wdStar(vec2 p, float r, float n, float inner) {
  float an = 3.14159 / clamp(floor(n), 3.0, 16.0);
  float a = abs(mod(atan(p.y, p.x + 1e-6) + an, 2.0 * an) - an);
  vec2 q = length(p) * vec2(cos(a), sin(a));
  vec2 va = vec2(r, 0.0);
  vec2 e = r * clamp(inner, 0.05, 1.0) * vec2(cos(an), sin(an)) - va;
  vec2 w = q - va;
  float h = clamp(dot(w, e) / max(dot(e, e), 1e-6), 0.0, 1.0);
  float side = (w.x * e.y - w.y * e.x) < 0.0 ? -1.0 : 1.0;
  return length(w - e * h) * side;
}`,
  wdHeart: `float wdHeart(vec2 p, float size) {
  vec2 q = p / max(abs(size), 1e-4) + vec2(0.0, 0.5);
  q.x = abs(q.x);
  float d;
  if (q.y + q.x > 1.0) {
    d = length(q - vec2(0.25, 0.75)) - 0.35355;
  } else {
    vec2 a = q - vec2(0.0, 1.0);
    vec2 b = q - 0.5 * max(q.x + q.y, 0.0);
    d = sqrt(min(dot(a, a), dot(b, b))) * sign(q.x - q.y);
  }
  return d * max(abs(size), 1e-4);
}`,
  wdMoon: `float wdMoon(vec2 p, float r, float bite) {
  float off = r * clamp(bite, 0.0, 1.0);
  return max(length(p) - r, 0.85 * r - length(p - vec2(off, 0.0)));
}`,
  wdCross: `float wdCross(vec2 p, float size, float arm) {
  float t = clamp(arm, 0.0, abs(size));
  return min(wdBox(p, vec2(size, t)), wdBox(p, vec2(t, size)));
}`,

  // --- randomness, noise and patterns (float 0..1) ---
  wdNoise: `float wdNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = wdHash(i);
  float b = wdHash(i + vec2(1.0, 0.0));
  float c = wdHash(i + vec2(0.0, 1.0));
  float d = wdHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`,
  wdFbm: `float wdFbm(vec2 p, float layers) {
  float n = clamp(floor(layers), 1.0, 6.0);
  float sum = 0.0;
  float amp = 0.5;
  float total = 0.0;
  for (int i = 0; i < 6; i++) {
    if (float(i) >= n) break;
    sum += amp * wdNoise(p);
    total += amp;
    p = p * 2.03 + vec2(7.3, 3.1);
    amp *= 0.5;
  }
  return sum / total;
}`,
  wdCells: `float wdCells(vec2 p, float t) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d = 2.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 c = i + g;
      vec2 o = vec2(wdHash(c), wdHash(c + vec2(31.7, 17.3)));
      o = 0.5 + 0.5 * sin(t + 6.28318 * o);
      d = min(d, length(g + o - f));
    }
  }
  return clamp(d, 0.0, 1.0);
}`,
  wdStripes: `float wdStripes(vec2 p, float angle, float width) {
  float x = wdRotate(p, angle).x;
  return smoothstep(-0.1, 0.1, sin(x * 3.14159 / max(abs(width), 1e-3)));
}`,
  wdChecker: `float wdChecker(vec2 p, float size) {
  vec2 q = floor(p / max(abs(size), 1e-3));
  return mod(q.x + q.y, 2.0);
}`,
  wdDots: `float wdDots(vec2 p, float spacing, float radius) {
  float s = max(abs(spacing), 1e-3);
  vec2 q = mod(p, s) - 0.5 * s;
  float r = clamp(radius, 0.0, 0.5) * s;
  return 1.0 - smoothstep(r - 0.01 * s, r + 0.01 * s, length(q));
}`,
  wdWaves: `float wdWaves(vec2 p, float scale, float t) {
  float v = p.y * scale + 0.5 * sin(p.x * scale * 0.7 + t);
  return 0.5 + 0.5 * sin(v * 6.28318);
}`,
  wdGridLines: `float wdGridLines(vec2 p, float size, float thickness) {
  float s = max(abs(size), 1e-3);
  vec2 q = abs(fract(p / s + 0.5) - 0.5) * s;
  float t = max(thickness, 0.0);
  return 1.0 - smoothstep(t, t * 1.5 + 0.003, min(q.x, q.y));
}`,

  // --- colour effects (vec3 -> vec3) ---
  wdVignette: `vec3 wdVignette(vec3 c, vec2 p, float strength) {
  return c * (1.0 - clamp(strength, 0.0, 1.0) * smoothstep(0.3, 1.5, length(p)));
}`,
  wdPosterize: `vec3 wdPosterize(vec3 c, float levels) {
  float n = clamp(floor(levels), 1.0, 32.0);
  return floor(c * n + 0.5) / n;
}`,
  wdHueShift: `vec3 wdHueShift(vec3 c, float amount) {
  float a = amount * 6.28318;
  vec3 k = vec3(0.57735);
  return c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cos(a));
}`,
  wdScanlines: `vec3 wdScanlines(vec3 c, vec2 p, float lines, float strength) {
  return c * (1.0 - clamp(strength, 0.0, 1.0) * (0.5 + 0.5 * sin(p.y * lines * 3.14159)));
}`,

  // --- motion ---
  wdShake: `vec2 wdShake(float amount, float rate) {
  float k = floor(iTime * rate);
  return amount * (2.0 * vec2(wdHash(k), wdHash(k + 7.3)) - 1.0);
}`,
  wdEase: `float wdEase(float x) {
  float t = clamp(x, 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}`,

  // --- warps (vec2 -> vec2) ---
  wdTwist: `vec2 wdTwist(vec2 p, float amount) {
  return wdRotate(p, length(p) * amount);
}`,
  wdSwirl: `vec2 wdSwirl(vec2 p, float amount) {
  return wdRotate(p, amount * exp(-2.0 * length(p)));
}`,
  wdRipple: `vec2 wdRipple(vec2 p, float strength, float freq, float t) {
  float l = length(p);
  return p + (p / max(l, 1e-4)) * sin(l * freq - t) * strength;
}`,
  wdBulge: `vec2 wdBulge(vec2 p, float amount) {
  return p * (1.0 - clamp(amount, -3.0, 0.95) * (1.0 - smoothstep(0.0, 1.0, length(p))));
}`,
  wdPixelate: `vec2 wdPixelate(vec2 p, float size) {
  float s = max(abs(size), 1e-3);
  return floor(p / s + 0.5) * s;
}`,

  // --- feedback / trails (read the previous frame, `iPrev`; the template declares it when these are used) ---
  wdFadeStep: `float wdFadeStep(float fade) {
  return pow(clamp(fade, 1e-4, 0.995), clamp(iTimeDelta, 0.0, 0.1) * 60.0);
}`,
  wdPrevHere: `vec3 wdPrevHere() {
  return clamp(texelFetch(iPrev, ivec2(gl_FragCoord.xy), 0).rgb, 0.0, 1.0);
}`,
  wdPrev: `vec3 wdPrev(vec2 p) {
  vec2 t = (p * iResolution.y / iResolution.xy + 1.0) * 0.5;
  vec2 inside = step(vec2(0.0), t) * step(t, vec2(1.0));
  return clamp(texture(iPrev, t).rgb, 0.0, 1.0) * inside.x * inside.y;
}`,
  wdTrail: `vec3 wdTrail(vec3 c, float fade) {
  vec3 old = max(wdPrevHere() * wdFadeStep(fade) - iPrevBias, 0.0);
  return max(c, old);
}`,
  wdEcho: `vec3 wdEcho(vec3 c, vec2 p, float fade, float zoom, float turn, vec2 shift) {
  vec2 q = wdRotate(p, turn) / max(zoom, 0.05) - shift;
  vec3 old = max(wdPrev(q) * wdFadeStep(fade) - iPrevBias, 0.0);
  return max(c, old);
}`,
  wdBlurTrail: `vec3 wdBlurTrail(vec3 c, float fade, float amount) {
  vec2 d = clamp(amount, 0.0, 8.0) / iResolution.xy;
  vec2 t = gl_FragCoord.xy / iResolution.xy;
  vec3 old = 0.25 * (texture(iPrev, t + d).rgb + texture(iPrev, t - d).rgb
    + texture(iPrev, t + vec2(d.x, -d.y)).rgb + texture(iPrev, t + vec2(-d.x, d.y)).rgb);
  old = max(clamp(old, 0.0, 1.0) * wdFadeStep(fade) - iPrevBias, 0.0);
  return max(c, old);
}`,
};

/**
 * Helpers that call other helpers: `{ wdOuter: ["wdInner"] }`. They are emitted automatically
 * (the user of `wdOuter` does not need to ask for `wdInner`).
 * @type {Record<string, string[]>}
 */
export const HELPER_DEPS = {
  wdCross: ["wdBox"],
  wdNoise: ["wdHash"],
  wdFbm: ["wdNoise"],
  wdCells: ["wdHash"],
  wdStripes: ["wdRotate"],
  wdShake: ["wdHash"],
  wdTwist: ["wdRotate"],
  wdSwirl: ["wdRotate"],
  wdTrail: ["wdPrevHere", "wdFadeStep"],
  wdEcho: ["wdPrev", "wdFadeStep", "wdRotate"],
  wdBlurTrail: ["wdFadeStep"],
};
