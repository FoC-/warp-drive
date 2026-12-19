/**
 * Frame feedback ("trails"): a program that reads `iPrev` (the previous frame) is drawn into a pair of
 * textures in turn (ping-pong) and the newest one is copied to the canvas. This file has the pure maths
 * (fade, delta clamp, warm-up plan) and `FeedbackBuffers`, which owns the GPU side. Programs that never read
 * `iPrev` do not touch any of this.
 *
 * Rules, in one place:
 *  - Targets are RGBA16F when the card can render to them, otherwise RGBA8 (`bias` is then 1/255, subtracted
 *    every frame by the trail blocks, so a slow fade still reaches black instead of sticking at a residual).
 *  - Targets are (re)created and cleared on first use, on a size change (resize, quality) and on `invalidate()`
 *    (new program, context restore). Painting the canvas again (paused) never advances them.
 */
import vertexSource from "../glsl/fullscreen.vert";
import { createProgram } from "./program.js";

/** Longest frame step handed to shaders (seconds): a hidden tab must not make a fade jump. */
export const MAX_DELTA = 0.1;

/** Fades above this are treated as this, so a trail can never stay forever (and a Randomize cannot freeze one). */
export const MAX_FADE = 0.995;

/** What an 8-bit target loses to rounding: subtracted per frame when there is no float target. */
export const BYTE_BIAS = 1 / 255;

/** Frames simulated before a thumbnail of a feedback program is taken, and the step between them (seconds). */
export const WARMUP_FRAMES = 40;
export const WARMUP_DT = 1 / 60;

/** @param {number} dt seconds @returns {number} a safe frame step: finite, 0..MAX_DELTA */
export const clampDelta = (dt) => (Number.isFinite(dt) ? Math.min(MAX_DELTA, Math.max(0, dt)) : 0);

/**
 * How much of the old picture is left after `dt` seconds when `fade` is the per-frame factor at 60 frames a
 * second. Mirrors `wdFadeStep` in helpers.js.
 * @param {number} fade 0..MAX_FADE (clamped)
 * @param {number} dt seconds (clamped to MAX_DELTA)
 */
export const fadeFactor = (fade, dt) => Math.pow(Math.min(MAX_FADE, Math.max(1e-4, fade)), clampDelta(dt) * 60);

/**
 * The previous value after one frame of fading: `max(old * fadeFactor - bias, 0)`. Mirrors `wdTrail` in helpers.js.
 * @param {number} old 0..1
 * @param {number} fade
 * @param {number} dt
 * @param {number} [bias]
 */
export const fadeStep = (old, fade, dt, bias = 0) => Math.max(old * fadeFactor(fade, dt) - bias, 0);

/** Replace every number in GLSL by `0`, so two programs that differ only in their numbers compare equal. */
const maskNumbers = (source) => source.replace(/\b(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?\b/gi, "0");

/**
 * Do two programs have the same structure, differing only in numbers? (A slider drag changes a number; the
 * history is kept then, so the trail does not blink away while you drag.)
 * @param {string | null} a @param {string | null} b
 */
export function sameShape(a, b) {
  return a !== null && b !== null && maskNumbers(a) === maskNumbers(b);
}

/**
 * The simulated frames used to warm up a thumbnail: the last one is at `endTime`, the mouse sweeps along a curve
 * with the button held (so "drag to paint" programs have something to show). Pure, so it is easy to test.
 * @param {{ endTime: number, width: number, height: number, frames?: number, dt?: number }} options
 * @returns {{ time: number, delta: number, mouse: { x: number, y: number, z: number, w: number } }[]}
 */
export function warmupPlan({ endTime, width, height, frames = WARMUP_FRAMES, dt = WARMUP_DT }) {
  const n = Math.max(1, Math.floor(frames));
  return Array.from({ length: n }, (_, i) => {
    const k = n === 1 ? 1 : i / (n - 1);
    const a = Math.PI * (0.2 + 1.2 * k);
    const x = width * (0.5 + 0.24 * Math.cos(a));
    const y = height * (0.5 + 0.26 * Math.sin(a));
    return { time: Math.max(0, endTime - (n - 1 - i) * dt), delta: i === 0 ? 0 : dt, mouse: { x, y, z: x, w: y } };
  });
}

const BLIT_SOURCE = `#version 300 es
precision highp float;
uniform sampler2D uTex;
out vec4 fragColor;
void main() {
  fragColor = texelFetch(uTex, ivec2(gl_FragCoord.xy), 0);
}
`;

/**
 * The pair of render targets and the copy-to-screen pass. All GL state it changes (framebuffer, texture unit 0,
 * program) is set again by whoever draws next.
 */
export class FeedbackBuffers {
  /** @type {WebGL2RenderingContext} */ #gl;
  /** @type {WebGLTexture[]} */ #textures = [];
  /** @type {WebGLFramebuffer[]} */ #framebuffers = [];
  /** @type {{ program: WebGLProgram, tex: WebGLUniformLocation | null } | null} */ #blit = null;
  #read = 0;
  #width = 0;
  #height = 0;
  #format = /** @type {"rgba16f" | "rgba8"} */ ("rgba8");
  #stale = true;
  #hasFrame = false;
  #steps = 0;

  /** @param {WebGL2RenderingContext} gl */
  constructor(gl) {
    this.#gl = gl;
  }

  /** @returns {"rgba16f" | "rgba8"} what the targets are made of (valid after the first `ensure`) */
  get format() {
    return this.#format;
  }

  /** @returns {number} what the trail blocks subtract per frame: 0 for float targets, 1/255 for 8-bit ones */
  get bias() {
    return this.#format === "rgba16f" ? 0 : BYTE_BIAS;
  }

  /** @returns {boolean} a frame has been drawn into the targets since they were last cleared */
  get hasFrame() {
    return this.#hasFrame;
  }

  /** @returns {number} how many frames were drawn into the targets in all (for tests and debugging) */
  get steps() {
    return this.#steps;
  }

  /** The next `ensure` clears the history (a different program is about to draw). */
  invalidate() {
    this.#stale = true;
  }

  /**
   * Make sure the targets exist at this size and are empty if they should be.
   * @param {number} width @param {number} height
   * @returns {boolean} true if they were created or cleared just now (so there is no history to read)
   */
  ensure(width, height) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (this.#textures.length === 0 || w !== this.#width || h !== this.#height) {
      this.#allocate(w, h);
      return true;
    }
    if (this.#stale) {
      this.#clear();
      return true;
    }
    return false;
  }

  /**
   * Draw one frame into the idle target. `draw()` runs with that target bound, the viewport set and the previous
   * frame bound to texture unit 0; afterwards the two swap roles.
   * @param {() => void} draw
   */
  step(draw) {
    const gl = this.#gl;
    const write = 1 - this.#read;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#framebuffers[write]);
    gl.viewport(0, 0, this.#width, this.#height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.#textures[this.#read]);
    draw();
    this.#read = write;
    this.#hasFrame = true;
    this.#steps++;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Copy the newest frame to the canvas (1:1, no filtering). */
  present() {
    const gl = this.#gl;
    const blit = this.#blitProgram();
    if (!blit) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.#width, this.#height);
    gl.useProgram(blit.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.#textures[this.#read]);
    gl.uniform1i(blit.tex, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Release every GPU object. Do not call after the context was lost (the objects are gone already). */
  dispose() {
    this.#free();
    if (this.#blit) this.#gl.deleteProgram(this.#blit.program);
    this.#blit = null;
  }

  #blitProgram() {
    if (this.#blit) return this.#blit;
    const gl = this.#gl;
    const result = createProgram(gl, vertexSource, BLIT_SOURCE);
    if (!result.ok) return null;
    this.#blit = { program: result.program, tex: gl.getUniformLocation(result.program, "uTex") };
    return this.#blit;
  }

  #free() {
    const gl = this.#gl;
    this.#textures.forEach((t) => gl.deleteTexture(t));
    this.#framebuffers.forEach((f) => gl.deleteFramebuffer(f));
    this.#textures = [];
    this.#framebuffers = [];
  }

  /** Float targets if the card supports rendering to them (and the framebuffer is complete), else 8-bit. */
  #allocate(width, height) {
    this.#free();
    const gl = this.#gl;
    const canFloat = Boolean(
      gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")
    );
    if (!(canFloat && this.#build("rgba16f", width, height))) {
      this.#free();
      this.#build("rgba8", width, height);
    }
    this.#width = width;
    this.#height = height;
    this.#read = 0;
    this.#clear();
  }

  /** @returns {boolean} the pair was created and both framebuffers are complete */
  #build(format, width, height) {
    const gl = this.#gl;
    const float = format === "rgba16f";
    for (let i = 0; i < 2; i++) {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      this.#textures.push(texture);
      this.#framebuffers.push(framebuffer);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return false;
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.#format = format;
    return true;
  }

  #clear() {
    const gl = this.#gl;
    gl.clearColor(0, 0, 0, 0);
    for (const framebuffer of this.#framebuffers) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.#read = 0;
    this.#stale = false;
    this.#hasFrame = false;
  }
}
