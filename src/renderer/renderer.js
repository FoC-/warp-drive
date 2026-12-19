import vertexSource from "../glsl/fullscreen.vert";
import { createProgram } from "./program.js";
import { buildFragmentSource, mapErrorLines, usesFeedback } from "../glsl/template.js";
import { FeedbackBuffers, clampDelta, sameShape } from "./feedback.js";
import { centreUntouched, createMouseState, createPointerTracker, toCanvasCoords } from "./mouse.js";
import { QUALITY_STEPS, bufferSize, lowerQuality } from "./quality.js";
import { createFrameClock, createSlowFrameWatch, createStableCounter } from "./timing.js";

/** Rendered frames after which a freshly compiled program counts as "not frozen". */
export const STABLE_FRAMES = 30;

const LOST_MESSAGE = "The graphics card was reset. The picture comes back when the browser restores it.";

/**
 * @typedef {object} RendererOptions
 * @property {number} [quality] Initial render scale, one of `QUALITY_STEPS` (default 1).
 * @property {() => void} [onStable] The current program has drawn `STABLE_FRAMES` frames (or drew once
 *   while the loop was idle), so it did not hang the GPU. Used by the safe-boot guard.
 * @property {() => void} [onContextLost] The browser took the WebGL context away.
 * @property {(info: { recompiled: boolean, suspect: boolean }) => void} [onContextRestored]
 *   The context is back. `suspect: true` means the program that was running never proved stable,
 *   so it was *not* recompiled (it may be what crashed the GPU) and nothing is drawn until a new
 *   program is set.
 * @property {(scale: number, info: { auto: boolean }) => void} [onQualityChange]
 */

/**
 * Owns the WebGL2 context, a full-screen triangle, the render loop and the
 * Shadertoy uniforms (iTime, iResolution, iMouse, plus iAudio, iTimeDelta and the previous frame iPrev
 * when the program reads them).
 *
 * Programs that read `iPrev` ("trails") take the feedback path: each frame is drawn into one of two textures
 * (the other one is what `iPrev` shows) and then copied to the canvas. See feedback.js. Other programs draw
 * straight to the canvas and never allocate anything extra.
 */
export class Renderer {
  /** @type {HTMLCanvasElement} */ #canvas;
  /** @type {WebGL2RenderingContext} */ #gl;
  /** @type {WebGLVertexArrayObject | null} */ #vao = null;
  /** @type {{ program: WebGLProgram, feedback: boolean, uniforms: Record<string, WebGLUniformLocation | null> } | null} */
  #current = null;
  /** Targets of the feedback path; exists only while the current program reads `iPrev`. @type {FeedbackBuffers | null} */
  #fb = null;
  /** Seconds since the previous frame (clamped), for `iTimeDelta`. */
  #delta = 0;
  /** Last full fragment source accepted; recompiled after a context restore. @type {string | null} */
  #source = null;
  /** The source was set while the context was lost, so it never ran. */
  #sourcePending = false;
  #lost = false;
  /** Where `iAudio` comes from: `(seconds) => [loudness, bass, middle, treble]`. @type {((t: number) => number[]) | null} */
  #audioSource = null;
  #mouse = createMouseState();
  #pointer = createPointerTracker(this.#mouse);
  #resizeObserver;
  #rafId = 0;
  #clock = createFrameClock();
  #slow = createSlowFrameWatch();
  #stable;
  #elapsed = 0;
  #started = false;
  #paused = false;
  #quality = 1;
  /** @type {RendererOptions} */ #options;
  #disposers = [];

  /**
   * @param {HTMLCanvasElement} canvas Sized by CSS; the drawing buffer follows it.
   * @param {RendererOptions} [options]
   * @throws {Error} If WebGL2 is unavailable.
   */
  constructor(canvas, options = {}) {
    const gl = canvas.getContext("webgl2", { antialias: false });
    if (!gl) throw new Error("WebGL2 is not supported by this browser.");
    this.#canvas = canvas;
    this.#gl = gl;
    this.#options = options;
    this.#quality = QUALITY_STEPS.includes(options.quality ?? 1) ? (options.quality ?? 1) : 1;
    this.#stable = createStableCounter(STABLE_FRAMES, () => options.onStable?.());
    this.#createVao();
    this.#resizeObserver = new ResizeObserver(() => this.#resize());
    this.#resizeObserver.observe(canvas);
    this.#resize();
    this.#bindPointer();
    this.#bindContextEvents();
    const onVisibility = () => this.#sync();
    document.addEventListener("visibilitychange", onVisibility);
    this.#disposers.push(() => document.removeEventListener("visibilitychange", onVisibility));
  }

  /** Attribute-less draw (positions come from gl_VertexID), but WebGL2 still wants a VAO bound. */
  #createVao() {
    this.#vao = this.#gl.createVertexArray();
    this.#gl.bindVertexArray(this.#vao);
  }

  /**
   * Compile `source` (a full fragment shader) and, if it succeeds, switch to it.
   * On failure the previously working program keeps rendering. While the GPU context is lost the
   * source is remembered and compiled when the context comes back.
   * @param {string} source Complete `#version 300 es` fragment shader.
   * @returns {{ ok: true } | { ok: false, error: string }}
   */
  setFragmentSource(source) {
    if (this.#lost) {
      this.#source = source;
      this.#sourcePending = true;
      return { ok: false, error: LOST_MESSAGE };
    }
    const wasFeedback = this.#current?.feedback === true;
    const result = this.#compile(source);
    if (!result.ok) return result;
    // Trails of the old program must not leak into a new one. A change of numbers only (a slider drag) keeps them.
    if (!(wasFeedback && this.#current?.feedback && sameShape(this.#source, source))) this.#fb?.invalidate();
    if (!this.#current?.feedback) this.#dropFeedback();
    this.#source = source;
    this.#sourcePending = false;
    this.#afterProgramChange();
    return { ok: true };
  }

  /** Compile and install `source`; leaves the current program alone on failure. */
  #compile(source) {
    const gl = this.#gl;
    const result = createProgram(gl, vertexSource, source);
    if (!result.ok) return { ok: false, error: result.error };
    if (this.#current) gl.deleteProgram(this.#current.program);
    const { program } = result;
    this.#current = {
      program,
      feedback: usesFeedback(source),
      uniforms: {
        iTime: gl.getUniformLocation(program, "iTime"),
        iResolution: gl.getUniformLocation(program, "iResolution"),
        iMouse: gl.getUniformLocation(program, "iMouse"),
        iAudio: gl.getUniformLocation(program, "iAudio"), // null unless the program reads sound
        iTimeDelta: gl.getUniformLocation(program, "iTimeDelta"),
        iPrev: gl.getUniformLocation(program, "iPrev"),
        iPrevBias: gl.getUniformLocation(program, "iPrevBias"),
      },
    };
    return { ok: true };
  }

  /** A new program is live: restart the "did it hang?" check and show it right away if idle. */
  #afterProgramChange() {
    this.#stable.reset();
    if (!this.#rafId) {
      // No loop is running (paused / hidden), so there will be no frames to count: draw once and
      // wait for the GPU to finish. If that returns, the program did not hang.
      this.#delta = 0;
      this.#draw(true);
      this.#gl.finish();
      this.#stable.markStable();
    }
  }

  /**
   * Convenience: wrap Shadertoy-style `mainImage` code and compile it.
   * @param {string} mainImageSource
   * @returns {{ ok: true } | { ok: false, error: string }}
   */
  setMainImage(mainImageSource) {
    const result = this.setFragmentSource(buildFragmentSource(mainImageSource));
    // Report errors relative to the user's code, not the template around it.
    return result.ok || this.#lost ? result : { ok: false, error: mapErrorLines(result.error) };
  }

  /**
   * Where the `iAudio` uniform (vec4: loudness, bass, middle, treble, 0..1) gets its numbers. It is asked once
   * per drawn frame, and only for programs that declare the uniform. Without a source the values are 0.
   * @param {((t: number) => number[]) | null} source gets the shader time in seconds
   */
  setAudioSource(source) {
    this.#audioSource = source;
  }

  /** Start rendering (the loop still pauses while paused or while the tab is hidden). */
  start() {
    this.#started = true;
    this.#sync();
  }

  /** Stop rendering until `start()` is called again. */
  stop() {
    this.#started = false;
    this.#sync();
  }

  /** User pause: time stops advancing and no frames are drawn. */
  pause() {
    this.#paused = true;
    this.#sync();
  }

  /** Resume after `pause()`; animation continues from where it stopped. */
  resume() {
    this.#paused = false;
    this.#sync();
  }

  /** @returns {boolean} true while paused by the user */
  get paused() {
    return this.#paused;
  }

  /** @returns {boolean} true: this renderer really draws (see `NullRenderer`) */
  get supported() {
    return true;
  }

  /** @returns {boolean} true once the current program has proven it can draw (did not hang the GPU) */
  get stable() {
    return this.#stable.stable;
  }

  /** @returns {number} current render scale (1, 0.75 or 0.5) */
  get quality() {
    return this.#quality;
  }

  /**
   * Change the render scale (fraction of the on-screen pixel size, after the device-pixel-ratio cap).
   * @param {number} scale one of `QUALITY_STEPS`; anything else is ignored
   * @param {{ auto?: boolean }} [info] `auto`: chosen by the frame-time watchdog, not the user
   */
  setQuality(scale, { auto = false } = {}) {
    if (!QUALITY_STEPS.includes(scale) || scale === this.#quality) return;
    this.#quality = scale;
    this.#slow.reset();
    this.#resize();
    this.#options.onQualityChange?.(scale, { auto });
  }

  /**
   * Draw the current frame and copy it into a PNG in the same task (a WebGL canvas without
   * `preserveDrawingBuffer` is only readable right after drawing). The picture has the size of the
   * drawing buffer, so it follows the quality step and the device pixel ratio. A trails program is not advanced:
   * the newest frame is copied to the canvas again, so the photo shows what was on screen.
   * @returns {Promise<Blob | null>} null if nothing could be drawn or the browser refused
   */
  captureFrame() {
    if (!this.#draw(false)) return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        this.#canvas.toBlob((blob) => resolve(blob), "image/png");
      } catch {
        resolve(null);
      }
    });
  }

  /**
   * @returns {{ active: boolean, format: "rgba16f" | "rgba8" | null, steps: number }} whether the feedback path is
   *   in use (targets exist), what they are made of, and how many frames were drawn into them. For debugging.
   */
  get feedback() {
    return { active: this.#fb !== null, format: this.#fb?.format ?? null, steps: this.#fb?.steps ?? 0 };
  }

  /** @returns {HTMLCanvasElement} the canvas this renderer draws on (for recording) */
  get canvas() {
    return this.#canvas;
  }

  /** Stop rendering and release all GPU and DOM resources. */
  dispose() {
    this.stop();
    this.#resizeObserver.disconnect();
    this.#disposers.forEach((off) => off());
    if (!this.#lost) {
      if (this.#current) this.#gl.deleteProgram(this.#current.program);
      this.#fb?.dispose();
      this.#gl.deleteVertexArray(this.#vao);
    }
    this.#fb = null;
    this.#current = null;
  }

  /** Run the loop only while started, not paused, not lost and the tab is visible. */
  #sync() {
    const shouldRun = this.#started && !this.#paused && !this.#lost && !document.hidden;
    if (shouldRun && !this.#rafId) {
      this.#clock.reset(); // don't count paused/hidden time; first frame has delta 0
      this.#slow.reset();
      const frame = (now) => {
        const dt = this.#clock.tick(now);
        this.#elapsed += dt;
        this.#delta = clampDelta(dt);
        if (this.#draw(true)) {
          this.#stable.tick();
          if (this.#slow.tick(dt * 1000, now)) this.#dropQuality();
        }
        this.#rafId = requestAnimationFrame(frame);
      };
      this.#rafId = requestAnimationFrame(frame);
    } else if (!shouldRun && this.#rafId) {
      cancelAnimationFrame(this.#rafId);
      this.#rafId = 0;
    }
  }

  /** Frames stayed slow for a while: render fewer pixels. */
  #dropQuality() {
    const lower = lowerQuality(this.#quality);
    if (lower !== null) this.setQuality(lower, { auto: true });
  }

  #resize() {
    const rect = this.#canvas.getBoundingClientRect();
    const { width, height } = bufferSize(rect.width, rect.height, window.devicePixelRatio, this.#quality);
    if (this.#canvas.width !== width || this.#canvas.height !== height) {
      this.#canvas.width = width;
      this.#canvas.height = height;
      if (!this.#rafId) this.#draw(false); // resizing clears the buffer; repaint while paused
    }
  }

  /** While paused there is no loop, so redraw to show the effect of mouse input. */
  #repaintIfIdle() {
    if (!this.#rafId) this.#draw(false);
  }

  #bindPointer() {
    const canvas = this.#canvas;
    const on = (type, handler) => {
      canvas.addEventListener(type, handler);
      this.#disposers.push(() => canvas.removeEventListener(type, handler));
    };
    const forward = (type) => (e) => {
      const { x, y } = toCanvasCoords(e.clientX, e.clientY, canvas.getBoundingClientRect(), canvas);
      if (type === "pointerdown" && e.isPrimary) {
        try {
          canvas.setPointerCapture(e.pointerId); // keep receiving moves when the drag leaves the canvas
        } catch {
          // Not an active pointer (e.g. a synthetic event): tracking still works while over the canvas.
        }
      }
      if (this.#pointer.handle(type, e, x, y)) this.#repaintIfIdle();
    };
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) on(type, forward(type));
  }

  #bindContextEvents() {
    const canvas = this.#canvas;
    const on = (type, handler) => {
      canvas.addEventListener(type, handler);
      this.#disposers.push(() => canvas.removeEventListener(type, handler));
    };
    on("webglcontextlost", (e) => {
      e.preventDefault(); // tells the browser we want a "restored" event
      this.#lost = true;
      this.#current = null; // GPU objects are gone
      this.#fb = null; // (not disposed: nothing to delete any more)
      this.#vao = null;
      this.#sync();
      this.#options.onContextLost?.();
    });
    on("webglcontextrestored", () => {
      this.#lost = false;
      this.#createVao();
      this.#resize();
      // A program that never drew enough frames may be the one that crashed the GPU: do not rerun it.
      const suspect = this.#source !== null && !this.#sourcePending && !this.#stable.stable;
      let recompiled = false;
      if (suspect) {
        this.#source = null;
      } else if (this.#source !== null) {
        recompiled = this.#compile(this.#source).ok;
        this.#sourcePending = false;
        if (recompiled) this.#afterProgramChange();
      }
      this.#sync();
      this.#options.onContextRestored?.({ recompiled, suspect });
    });
  }

  /**
   * Paint the canvas.
   * @param {boolean} [advance] true: run the program now (a new frame; the loop, a new program, a first picture).
   *   false: just show what is there. For a trails program that is a copy of the newest frame, so painting again
   *   (paused, a photo, a mouse move) never adds to the history; it runs the program once only if there is no
   *   frame yet (fresh or just cleared targets).
   * @returns {boolean} true if something was drawn
   */
  #draw(advance = true) {
    const gl = this.#gl;
    const cur = this.#current;
    if (!cur || this.#lost) return false;
    const { width, height } = this.#canvas;
    if (!cur.feedback) {
      gl.viewport(0, 0, width, height);
      this.#drawScene(cur);
      return true;
    }
    const fb = (this.#fb ??= new FeedbackBuffers(gl));
    const fresh = fb.ensure(width, height);
    if (advance || fresh || !fb.hasFrame) {
      const delta = advance && !fresh ? this.#delta : 0;
      fb.step(() => this.#drawScene(cur, fb, delta));
    }
    fb.present();
    return true;
  }

  /** Set the uniforms and draw the program's triangle into whatever is bound. */
  #drawScene(cur, fb = null, delta = this.#delta) {
    const gl = this.#gl;
    const { width, height } = this.#canvas;
    gl.useProgram(cur.program);
    gl.uniform1f(cur.uniforms.iTime, this.#elapsed);
    gl.uniform3f(cur.uniforms.iResolution, width, height, 1);
    const m = this.#mouse;
    centreUntouched(m, width, height);
    gl.uniform4f(cur.uniforms.iMouse, m.x, m.y, m.z, m.w);
    if (cur.uniforms.iAudio) {
      const [level = 0, bass = 0, mid = 0, treble = 0] = this.#audioSource?.(this.#elapsed) ?? [];
      gl.uniform4f(cur.uniforms.iAudio, level, bass, mid, treble);
    }
    if (cur.uniforms.iTimeDelta) gl.uniform1f(cur.uniforms.iTimeDelta, delta);
    if (fb) {
      if (cur.uniforms.iPrev) gl.uniform1i(cur.uniforms.iPrev, 0); // the previous frame is on texture unit 0
      if (cur.uniforms.iPrevBias) gl.uniform1f(cur.uniforms.iPrevBias, fb.bias);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** The program no longer reads the previous frame: give the textures back. */
  #dropFeedback() {
    this.#fb?.dispose();
    this.#fb = null;
  }
}
