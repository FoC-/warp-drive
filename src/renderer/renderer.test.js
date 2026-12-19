// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Renderer, STABLE_FRAMES } from "./renderer.js";
import { createRenderer, NullRenderer } from "./index.js";

/** Minimal stand-in for a WebGL2 context. `failCompile` makes shader compilation fail. */
function fakeGl() {
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    TRIANGLES: 5,
    failCompile: false,
    createVertexArray: vi.fn(() => ({})),
    bindVertexArray: vi.fn(),
    deleteVertexArray: vi.fn(),
    createShader: vi.fn(() => ({})),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => !gl.failCompile),
    getShaderInfoLog: vi.fn(() => "ERROR: 0:3: boom"),
    deleteShader: vi.fn(),
    createProgram: vi.fn(() => ({})),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    getProgramInfoLog: vi.fn(() => ""),
    deleteProgram: vi.fn(),
    // Like a real card, a uniform the program never reads has no location (feedback ones, unless a test turns them on).
    nullUniforms: ["iTimeDelta", "iPrev", "iPrevBias"],
    getUniformLocation: vi.fn((_program, name) => (gl.nullUniforms.includes(name) ? null : { name })),
    viewport: vi.fn(),
    useProgram: vi.fn(),
    uniform1f: vi.fn(),
    uniform3f: vi.fn(),
    uniform4f: vi.fn(),
    drawArrays: vi.fn(),
    finish: vi.fn(),
  };
  return gl;
}

let gl;
let canvas;
let frames; // queued requestAnimationFrame callbacks
let nextId;

/** Run one animation frame at `time` ms. */
const frame = (time) => {
  const queued = [...frames.entries()];
  frames.clear();
  for (const [, cb] of queued) cb(time);
};

beforeEach(() => {
  gl = fakeGl();
  frames = new Map();
  nextId = 1;
  canvas = document.createElement("canvas");
  canvas.getContext = vi.fn(() => gl);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal("requestAnimationFrame", (cb) => {
    const id = nextId++;
    frames.set(id, cb);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (id) => frames.delete(id));
});

afterEach(() => vi.unstubAllGlobals());

const lose = () => canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
const restore = () => canvas.dispatchEvent(new Event("webglcontextrestored"));

describe("Renderer: safe boot signal", () => {
  it("reports stable after STABLE_FRAMES rendered frames", () => {
    const onStable = vi.fn();
    const r = new Renderer(canvas, { onStable });
    r.start();
    r.setFragmentSource("src");
    expect(r.stable).toBe(false);
    for (let i = 0; i < STABLE_FRAMES - 1; i++) frame(i * 16);
    expect(onStable).not.toHaveBeenCalled();
    frame(1000);
    expect(onStable).toHaveBeenCalledTimes(1);
    expect(r.stable).toBe(true);
  });

  it("a new program restarts the count", () => {
    const onStable = vi.fn();
    const r = new Renderer(canvas, { onStable });
    r.start();
    r.setFragmentSource("a");
    for (let i = 0; i < STABLE_FRAMES; i++) frame(i * 16);
    r.setFragmentSource("b");
    expect(r.stable).toBe(false);
  });

  it("while paused the program is judged by one finished draw", () => {
    const onStable = vi.fn();
    const r = new Renderer(canvas, { onStable });
    r.pause();
    r.start();
    r.setFragmentSource("src");
    expect(gl.drawArrays).toHaveBeenCalled();
    expect(gl.finish).toHaveBeenCalled();
    expect(onStable).toHaveBeenCalledTimes(1);
  });

  it("a failed compile keeps the old program and its stability", () => {
    const r = new Renderer(canvas);
    r.pause();
    r.setFragmentSource("good");
    gl.failCompile = true;
    expect(r.setFragmentSource("bad")).toMatchObject({ ok: false });
    expect(r.stable).toBe(true);
  });
});

describe("Renderer: first frame", () => {
  it("does not jump time on the first frame, whatever the rAF timestamp is", () => {
    const r = new Renderer(canvas);
    r.setFragmentSource("src");
    r.start();
    frame(123456.7); // a real rAF timestamp is not related to performance.now() at start()
    const iTimeCalls = gl.uniform1f.mock.calls.map((c) => c[1]);
    expect(iTimeCalls.at(-1)).toBe(0);
    frame(123456.7 + 1000);
    expect(gl.uniform1f.mock.calls.at(-1)[1]).toBeCloseTo(1);
  });
});

describe("Renderer: context loss", () => {
  it("prevents default, stops the loop and reports it", () => {
    const onContextLost = vi.fn();
    const r = new Renderer(canvas, { onContextLost });
    r.start();
    r.setFragmentSource("src");
    expect(frames.size).toBe(1);
    const event = new Event("webglcontextlost", { cancelable: true });
    canvas.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(frames.size).toBe(0);
    expect(onContextLost).toHaveBeenCalled();
  });

  it("setFragmentSource while lost does not touch GL and is applied on restore", () => {
    const r = new Renderer(canvas);
    r.start();
    r.setFragmentSource("old");
    lose();
    const shaders = gl.createShader.mock.calls.length;
    const result = r.setFragmentSource("new");
    expect(result.ok).toBe(false);
    expect(gl.createShader.mock.calls.length).toBe(shaders);
    expect(() => r.setMainImage("void mainImage(out vec4 c, in vec2 p) { c = vec4(1.0); }")).not.toThrow();
    restore();
    expect(gl.createShader.mock.calls.length).toBeGreaterThan(shaders);
    expect(frames.size).toBe(1); // loop is running again
  });

  it("recreates the VAO and recompiles a proven program on restore", () => {
    const onContextRestored = vi.fn();
    const r = new Renderer(canvas, { onContextRestored });
    r.start();
    r.setFragmentSource("good");
    for (let i = 0; i < STABLE_FRAMES; i++) frame(i * 16);
    const vaos = gl.createVertexArray.mock.calls.length;
    const programs = gl.createProgram.mock.calls.length;
    lose();
    restore();
    expect(gl.createVertexArray.mock.calls.length).toBe(vaos + 1);
    expect(gl.createProgram.mock.calls.length).toBe(programs + 1);
    expect(onContextRestored).toHaveBeenCalledWith({ recompiled: true, suspect: false });
  });

  it("does NOT rerun a program that never proved itself (it may have crashed the GPU)", () => {
    const onContextRestored = vi.fn();
    const r = new Renderer(canvas, { onContextRestored });
    r.start();
    r.setFragmentSource("hangs");
    frame(0);
    const programs = gl.createProgram.mock.calls.length;
    lose();
    restore();
    expect(gl.createProgram.mock.calls.length).toBe(programs);
    expect(onContextRestored).toHaveBeenCalledWith({ recompiled: false, suspect: true });
  });

  it("dispose while lost does not call GL", () => {
    const r = new Renderer(canvas);
    r.setFragmentSource("x");
    lose();
    gl.deleteProgram.mockClear();
    gl.deleteVertexArray.mockClear();
    expect(() => r.dispose()).not.toThrow();
    expect(gl.deleteVertexArray).not.toHaveBeenCalled();
  });
});

describe("Renderer: quality", () => {
  it("setQuality changes the buffer, notifies, and ignores bad values", () => {
    const onQualityChange = vi.fn();
    canvas.getBoundingClientRect = () => ({ width: 400, height: 200, left: 0, top: 0 });
    vi.stubGlobal("devicePixelRatio", 3);
    const r = new Renderer(canvas, { onQualityChange });
    expect([canvas.width, canvas.height]).toEqual([800, 400]); // dpr capped at 2
    r.setQuality(0.5);
    expect([canvas.width, canvas.height]).toEqual([400, 200]);
    expect(onQualityChange).toHaveBeenCalledWith(0.5, { auto: false });
    r.setQuality(0.3);
    expect(r.quality).toBe(0.5);
    expect(onQualityChange).toHaveBeenCalledTimes(1);
  });

  it("starts from the saved quality", () => {
    canvas.getBoundingClientRect = () => ({ width: 100, height: 100, left: 0, top: 0 });
    expect(new Renderer(canvas, { quality: 0.75 }).quality).toBe(0.75);
    expect(new Renderer(canvas, { quality: 9 }).quality).toBe(1);
  });

  it("drops one step automatically after about 2 s of slow frames", () => {
    const onQualityChange = vi.fn();
    const r = new Renderer(canvas, { onQualityChange });
    r.start();
    r.setFragmentSource("src");
    let t = 0;
    for (let i = 0; i < 100; i++) frame((t += 60)); // 60 ms frames for 6 s
    expect(onQualityChange).toHaveBeenCalledWith(0.75, { auto: true });
    expect(r.quality).toBeLessThan(1);
  });

  it("does not drop quality while frames are fast", () => {
    const r = new Renderer(canvas);
    r.start();
    r.setFragmentSource("src");
    let t = 0;
    for (let i = 0; i < 400; i++) frame((t += 16));
    expect(r.quality).toBe(1);
  });
});

describe("createRenderer", () => {
  it("falls back to a NullRenderer without WebGL2, which accepts every call", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    canvas.getContext = () => null;
    const r = createRenderer(canvas);
    expect(r).toBeInstanceOf(NullRenderer);
    expect(r.supported).toBe(false);
    expect(r.setMainImage("code")).toEqual({ ok: true });
    expect(() => {
      r.start();
      r.pause();
      r.resume();
      r.setQuality(0.5);
      r.dispose();
    }).not.toThrow();
    warn.mockRestore();
  });
});
