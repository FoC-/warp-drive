import vertexSource from "../glsl/fullscreen.vert";
import { createProgram } from "./program.js";
import { buildFragmentSource, mapErrorLines } from "../glsl/template.js";
import { centreUntouched, createMouseState, mouseDown, mouseMove, mouseUp, toCanvasCoords } from "./mouse.js";

/**
 * Owns the WebGL2 context, a full-screen triangle, the render loop and the
 * Shadertoy uniforms (iTime, iResolution, iMouse).
 */
export class Renderer {
  /** @type {HTMLCanvasElement} */ #canvas;
  /** @type {WebGL2RenderingContext} */ #gl;
  /** @type {WebGLVertexArrayObject} */ #vao;
  /** @type {{ program: WebGLProgram, uniforms: Record<string, WebGLUniformLocation | null> } | null} */
  #current = null;
  #mouse = createMouseState();
  #resizeObserver;
  #rafId = 0;
  #lastFrame = 0;
  #elapsed = 0;
  #started = false;
  #paused = false;
  #disposers = [];

  /**
   * @param {HTMLCanvasElement} canvas Sized by CSS; the drawing buffer follows it.
   * @throws {Error} If WebGL2 is unavailable.
   */
  constructor(canvas) {
    const gl = canvas.getContext("webgl2", { antialias: false });
    if (!gl) throw new Error("WebGL2 is not supported by this browser.");
    this.#canvas = canvas;
    this.#gl = gl;
    // Attribute-less draw (positions come from gl_VertexID), but WebGL2 still wants a VAO bound.
    this.#vao = gl.createVertexArray();
    gl.bindVertexArray(this.#vao);

    this.#resizeObserver = new ResizeObserver(() => this.#resize());
    this.#resizeObserver.observe(canvas);
    this.#resize();
    this.#bindPointer();
    const onVisibility = () => this.#sync();
    document.addEventListener("visibilitychange", onVisibility);
    this.#disposers.push(() => document.removeEventListener("visibilitychange", onVisibility));
  }

  /**
   * Compile `source` (a full fragment shader) and, if it succeeds, switch to it.
   * On failure the previously working program keeps rendering.
   * @param {string} source Complete `#version 300 es` fragment shader.
   * @returns {{ ok: true } | { ok: false, error: string }}
   */
  setFragmentSource(source) {
    const gl = this.#gl;
    const result = createProgram(gl, vertexSource, source);
    if (!result.ok) return { ok: false, error: result.error };

    if (this.#current) gl.deleteProgram(this.#current.program);
    const { program } = result;
    this.#current = {
      program,
      uniforms: {
        iTime: gl.getUniformLocation(program, "iTime"),
        iResolution: gl.getUniformLocation(program, "iResolution"),
        iMouse: gl.getUniformLocation(program, "iMouse"),
      },
    };
    if (!this.#rafId) this.#draw(); // show edits immediately even while paused
    return { ok: true };
  }

  /**
   * Convenience: wrap Shadertoy-style `mainImage` code and compile it.
   * @param {string} mainImageSource
   * @returns {{ ok: true } | { ok: false, error: string }}
   */
  setMainImage(mainImageSource) {
    const result = this.setFragmentSource(buildFragmentSource(mainImageSource));
    // Report errors relative to the user's code, not the template around it.
    return result.ok ? result : { ok: false, error: mapErrorLines(result.error) };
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

  /** Stop rendering and release all GPU and DOM resources. */
  dispose() {
    this.stop();
    this.#resizeObserver.disconnect();
    this.#disposers.forEach((off) => off());
    if (this.#current) this.#gl.deleteProgram(this.#current.program);
    this.#gl.deleteVertexArray(this.#vao);
    this.#current = null;
  }

  /** Run the loop only while started, not paused and the tab is visible. */
  #sync() {
    const shouldRun = this.#started && !this.#paused && !document.hidden;
    if (shouldRun && !this.#rafId) {
      this.#lastFrame = performance.now(); // don't count paused/hidden time
      const frame = (now) => {
        this.#elapsed += (now - this.#lastFrame) / 1000;
        this.#lastFrame = now;
        this.#draw();
        this.#rafId = requestAnimationFrame(frame);
      };
      this.#rafId = requestAnimationFrame(frame);
    } else if (!shouldRun && this.#rafId) {
      cancelAnimationFrame(this.#rafId);
      this.#rafId = 0;
    }
  }

  #resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.#canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (this.#canvas.width !== width || this.#canvas.height !== height) {
      this.#canvas.width = width;
      this.#canvas.height = height;
      if (!this.#rafId) this.#draw(); // resizing clears the buffer; repaint while paused
    }
  }

  /** While paused there is no loop, so redraw to show the effect of mouse input. */
  #repaintIfIdle() {
    if (!this.#rafId) this.#draw();
  }

  #bindPointer() {
    const canvas = this.#canvas;
    const coords = (e) => toCanvasCoords(e.clientX, e.clientY, canvas.getBoundingClientRect(), canvas);
    const on = (type, handler) => {
      canvas.addEventListener(type, handler);
      this.#disposers.push(() => canvas.removeEventListener(type, handler));
    };
    on("pointerdown", (e) => {
      try {
        canvas.setPointerCapture(e.pointerId); // keep receiving moves when the drag leaves the canvas
      } catch {
        // Not an active pointer (e.g. a synthetic event): tracking still works while over the canvas.
      }
      const { x, y } = coords(e);
      mouseDown(this.#mouse, x, y);
      this.#repaintIfIdle();
    });
    on("pointermove", (e) => {
      const { x, y } = coords(e);
      mouseMove(this.#mouse, x, y);
      this.#repaintIfIdle();
    });
    const release = () => {
      mouseUp(this.#mouse);
      this.#repaintIfIdle();
    };
    on("pointerup", release);
    on("pointercancel", release);
  }

  #draw() {
    const gl = this.#gl;
    const cur = this.#current;
    if (!cur) return;
    const { width, height } = this.#canvas;
    gl.viewport(0, 0, width, height);
    gl.useProgram(cur.program);
    gl.uniform1f(cur.uniforms.iTime, this.#elapsed);
    gl.uniform3f(cur.uniforms.iResolution, width, height, 1);
    const m = this.#mouse;
    centreUntouched(m, width, height);
    gl.uniform4f(cur.uniforms.iMouse, m.x, m.y, m.z, m.w);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
