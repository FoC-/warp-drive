// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BYTE_BIAS,
  FeedbackBuffers,
  MAX_DELTA,
  MAX_FADE,
  WARMUP_DT,
  WARMUP_FRAMES,
  clampDelta,
  fadeFactor,
  fadeStep,
  sameShape,
  warmupPlan,
} from "./feedback.js";
import { Renderer } from "./renderer.js";
import { fakeGl } from "./fake-gl.js";

describe("fade maths", () => {
  it("clamps the frame step so a hidden tab cannot make a fade jump", () => {
    expect(clampDelta(5)).toBe(MAX_DELTA);
    expect(clampDelta(-1)).toBe(0);
    expect(clampDelta(Number.NaN)).toBe(0);
    expect(fadeFactor(0.9, 5)).toBe(fadeFactor(0.9, MAX_DELTA));
  });

  it("is the per-frame fade at 60 frames a second", () => {
    expect(fadeFactor(0.92, 1 / 60)).toBeCloseTo(0.92, 10);
    expect(fadeFactor(0.92, 0)).toBe(1); // a frame of no time changes nothing
  });

  it("does not depend on the frame rate: one second is one second", () => {
    const after = (fps) => fadeFactor(0.9, 1 / fps) ** fps;
    expect(after(30)).toBeCloseTo(after(60), 8);
    expect(after(20)).toBeCloseTo(after(60), 8);
  });

  it("never lets a trail live forever, and treats 0 (or less) as 'gone at once'", () => {
    expect(fadeFactor(1, 1 / 60)).toBeCloseTo(MAX_FADE, 10);
    expect(fadeFactor(7, 1 / 60)).toBeCloseTo(MAX_FADE, 10);
    expect(fadeFactor(0, 1 / 60)).toBeLessThan(1e-3);
    expect(fadeFactor(-3, 1 / 60)).toBeLessThan(1e-3);
  });

  it("an 8-bit target gets stuck without the bias and fades fully with it", () => {
    const quantise = (v) => Math.round(v * 255) / 255;
    const run = (fade, bias) => {
      let v = 1;
      for (let i = 0; i < 5000 && v > 0; i++) v = quantise(fadeStep(v, fade, 1 / 60, bias));
      return v;
    };
    for (const fade of [0.8, 0.92, 0.97, 0.995]) {
      expect(run(fade, 0), `fade ${fade} without bias`).toBeGreaterThan(0); // stuck on a residual
      expect(run(fade, BYTE_BIAS), `fade ${fade} with bias`).toBe(0);
    }
  });

  it("with float targets the trail simply decays towards 0 without any bias", () => {
    let v = 1;
    for (let i = 0; i < 600; i++) v = fadeStep(v, 0.95, 1 / 60);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(1e-12);
  });
});

describe("sameShape", () => {
  it("is true when only numbers differ, false when anything else does", () => {
    const a = "vec3 c = vec3(0.5, 1.0, 1e-3) * 0.92; float k = wdFoo2(x);";
    expect(sameShape(a, a.replace("0.92", "0.5").replace("1e-3", "3.25"))).toBe(true);
    expect(sameShape(a, a.replace("wdFoo2", "wdFoo3"))).toBe(false); // identifiers keep their digits
    expect(sameShape(a, a.replace("vec3(", "vec4("))).toBe(false);
    expect(sameShape(a, a + " ")).toBe(false);
    expect(sameShape(null, a)).toBe(false);
  });
});

describe("warmupPlan", () => {
  it("is 40 frames at 1/60 s that end exactly at the requested time", () => {
    const plan = warmupPlan({ endTime: 2, width: 240, height: 135 });
    expect(plan).toHaveLength(WARMUP_FRAMES);
    expect(WARMUP_FRAMES).toBe(40);
    expect(plan.at(-1).time).toBe(2);
    expect(plan[0].delta).toBe(0);
    expect(plan[1].delta).toBeCloseTo(WARMUP_DT);
    expect(plan[1].time - plan[0].time).toBeCloseTo(WARMUP_DT);
  });

  it("never asks for negative time, and keeps the held mouse inside the picture", () => {
    const plan = warmupPlan({ endTime: 0.2, width: 240, height: 135 });
    for (const f of plan) {
      expect(f.time).toBeGreaterThanOrEqual(0);
      expect(f.mouse.x).toBeGreaterThan(0);
      expect(f.mouse.x).toBeLessThan(240);
      expect(f.mouse.y).toBeGreaterThan(0);
      expect(f.mouse.y).toBeLessThan(135);
      expect(f.mouse.w).toBeGreaterThan(0); // the button is held
    }
    expect(plan[0].mouse).not.toEqual(plan.at(-1).mouse); // it moves
  });
});

describe("FeedbackBuffers", () => {
  it("makes two 16-bit targets when the card can render to them, and clears them", () => {
    const gl = fakeGl();
    const fb = new FeedbackBuffers(gl);
    expect(fb.ensure(64, 32)).toBe(true);
    expect(gl.createTexture).toHaveBeenCalledTimes(2);
    expect(gl.createFramebuffer).toHaveBeenCalledTimes(2);
    expect(gl.formats).toEqual(["rgba16f", "rgba16f"]);
    expect(fb.format).toBe("rgba16f");
    expect(fb.bias).toBe(0);
    expect(gl.clear).toHaveBeenCalledTimes(2);
    expect(fb.hasFrame).toBe(false);
  });

  it("falls back to 8-bit (with the fade floor) without float support, or when the float framebuffer is incomplete", () => {
    for (const gl of [fakeGl({ float: false }), fakeGl({ completeFloat: false })]) {
      const fb = new FeedbackBuffers(gl);
      fb.ensure(64, 32);
      expect(fb.format).toBe("rgba8");
      expect(fb.bias).toBe(BYTE_BIAS);
      expect(gl.formats.at(-1)).toBe("rgba8");
    }
    const broken = fakeGl({ completeFloat: false });
    new FeedbackBuffers(broken).ensure(8, 8);
    expect(broken.deleteTexture).toHaveBeenCalled(); // the failed attempt was cleaned up
  });

  it("keeps the targets (and the history) while nothing changes", () => {
    const gl = fakeGl();
    const fb = new FeedbackBuffers(gl);
    fb.ensure(64, 32);
    fb.step(() => {});
    expect(fb.ensure(64, 32)).toBe(false);
    expect(fb.hasFrame).toBe(true);
    expect(gl.createTexture).toHaveBeenCalledTimes(2);
  });

  it("re-creates them cleared when the size changes, and clears in place on invalidate()", () => {
    const gl = fakeGl();
    const fb = new FeedbackBuffers(gl);
    fb.ensure(64, 32);
    fb.step(() => {});
    expect(fb.ensure(65, 32)).toBe(true);
    expect(gl.createTexture).toHaveBeenCalledTimes(4);
    expect(gl.deleteTexture).toHaveBeenCalledTimes(2);
    expect(fb.hasFrame).toBe(false);
    fb.step(() => {});
    gl.clear.mockClear();
    fb.invalidate();
    expect(fb.ensure(65, 32)).toBe(true);
    expect(gl.clear).toHaveBeenCalledTimes(2);
    expect(gl.createTexture).toHaveBeenCalledTimes(4); // not re-created
    expect(fb.hasFrame).toBe(false);
  });

  it("draws into one target while reading the other, and swaps every frame", () => {
    const gl = fakeGl();
    const fb = new FeedbackBuffers(gl);
    fb.ensure(64, 32);
    const seen = [];
    for (let i = 0; i < 4; i++) fb.step(() => seen.push({ write: gl.boundFbo.tex.tex, read: gl.boundTex.tex }));
    for (const s of seen) expect(s.write).not.toBe(s.read);
    expect(seen[0].write).toBe(seen[2].write);
    expect(seen[1].write).toBe(seen[3].write);
    expect(seen[1].read).toBe(seen[0].write); // the next frame reads what was just drawn
    expect(fb.steps).toBe(4);
  });

  it("present() copies the newest frame to the screen and does not step", () => {
    const gl = fakeGl();
    const fb = new FeedbackBuffers(gl);
    fb.ensure(64, 32);
    let written;
    fb.step(() => (written = gl.boundFbo.tex.tex));
    gl.log.length = 0;
    fb.present();
    fb.present();
    expect(gl.log.filter((e) => e[0] === "draw")).toEqual([
      ["draw", expect.any(Number), "screen", written],
      ["draw", expect.any(Number), "screen", written],
    ]);
    expect(fb.steps).toBe(1);
  });

  it("dispose() deletes everything", () => {
    const gl = fakeGl();
    const fb = new FeedbackBuffers(gl);
    fb.ensure(8, 8);
    fb.step(() => {});
    fb.present();
    fb.dispose();
    expect(gl.deleteTexture).toHaveBeenCalledTimes(2);
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(2);
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1);
  });
});

describe("Renderer feedback path", () => {
  const TRAILS = "uniform sampler2D iPrev; void main() {} // trails";
  const PLAIN = "void main() {} // plain";
  let gl;
  let canvas;
  let frames;
  let nextId;
  let size;

  const runFrame = (time) => {
    const queued = [...frames.entries()];
    frames.clear();
    for (const [, cb] of queued) cb(time);
  };
  const scene = () => gl.log.filter((e) => e[0] === "draw" && e[2] !== "screen");
  const toScreen = () => gl.log.filter((e) => e[0] === "draw" && e[2] === "screen");
  const make = (options) => {
    const r = new Renderer(canvas, options);
    return r;
  };

  beforeEach(() => {
    gl = fakeGl();
    gl.nullUniforms = [];
    frames = new Map();
    nextId = 1;
    size = { width: 100, height: 50 };
    canvas = document.createElement("canvas");
    canvas.getContext = vi.fn(() => gl);
    canvas.getBoundingClientRect = () => ({ ...size, left: 0, top: 0 });
    vi.stubGlobal("devicePixelRatio", 1);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );
    vi.stubGlobal("requestAnimationFrame", (cb) => {
      frames.set(nextId, cb);
      return nextId++;
    });
    vi.stubGlobal("cancelAnimationFrame", (id) => frames.delete(id));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("a program that does not read iPrev allocates nothing and draws straight to the canvas", () => {
    const r = make();
    r.start();
    r.setFragmentSource(PLAIN);
    runFrame(0);
    runFrame(16);
    expect(gl.createTexture).not.toHaveBeenCalled();
    expect(gl.createFramebuffer).not.toHaveBeenCalled();
    expect(gl.bindFramebuffer).not.toHaveBeenCalled();
    expect(gl.drawArrays).toHaveBeenCalledTimes(2); // two frames, one draw each
    expect(r.feedback).toEqual({ active: false, format: null, steps: 0 });
  });

  it("a trails program is drawn into a texture each frame and copied to the canvas", () => {
    const r = make();
    r.start();
    r.setFragmentSource(TRAILS);
    runFrame(0);
    runFrame(16);
    runFrame(32);
    expect(gl.createTexture).toHaveBeenCalledTimes(2);
    expect(r.feedback).toMatchObject({ active: true, format: "rgba16f" });
    expect(r.feedback.steps).toBe(3);
    expect(scene().length).toBe(3);
    expect(toScreen().length).toBe(3);
    // The textures take turns.
    const writes = scene().map((e) => e[2]);
    expect(writes[0]).toBe(writes[2]);
    expect(writes[0]).not.toBe(writes[1]);
  });

  it("uploads iTimeDelta, clamped to a tenth of a second, and the 8-bit bias only when it is needed", () => {
    const r = make();
    r.start();
    r.setFragmentSource(TRAILS);
    runFrame(0);
    runFrame(1000 / 30);
    runFrame(1000 / 30 + 5000); // came back from a hidden tab
    const deltas = gl.uniform1f.mock.calls.filter((c) => c[0].name === "iTimeDelta").map((c) => c[1]);
    expect(deltas[0]).toBe(0);
    expect(deltas[1]).toBeCloseTo(1 / 30, 6);
    expect(deltas[2]).toBe(MAX_DELTA);
    const bias = gl.uniform1f.mock.calls.filter((c) => c[0].name === "iPrevBias").map((c) => c[1]);
    expect(new Set(bias)).toEqual(new Set([0]));
    // An old card without float targets: the bias goes up.
    gl = fakeGl({ float: false });
    gl.nullUniforms = [];
    canvas.getContext = vi.fn(() => gl);
    const r2 = make();
    r2.start();
    r2.setFragmentSource(TRAILS);
    runFrame(0);
    expect(r2.feedback.format).toBe("rgba8");
    expect(gl.uniform1f.mock.calls.find((c) => c[0].name === "iPrevBias")[1]).toBe(BYTE_BIAS);
  });

  it("painting again while paused (mouse, photo, resize of nothing) never advances the history", async () => {
    const r = make();
    r.start();
    r.setFragmentSource(TRAILS);
    runFrame(0);
    runFrame(16);
    r.pause();
    const steps = r.feedback.steps;
    expect(steps).toBe(2);
    const sceneDraws = scene().length;
    const move = new MouseEvent("pointermove", { clientX: 10, clientY: 10 });
    Object.assign(move, { pointerId: 1, isPrimary: true });
    canvas.dispatchEvent(move);
    canvas.toBlob = (cb) => cb(new Blob(["x"]));
    await r.captureFrame();
    await r.captureFrame();
    expect(r.feedback.steps).toBe(steps);
    expect(scene().length).toBe(sceneDraws);
    expect(toScreen().length).toBeGreaterThanOrEqual(4); // but the canvas was repainted each time
  });

  it("a photo of a fresh program (nothing drawn yet) still gets one frame", async () => {
    const r = make();
    r.pause();
    r.setFragmentSource(TRAILS); // idle: one frame is drawn so the new program shows
    expect(r.feedback.steps).toBe(1);
    canvas.toBlob = (cb) => cb(new Blob(["x"]));
    expect(await r.captureFrame()).toBeInstanceOf(Blob);
    expect(r.feedback.steps).toBe(1);
  });

  it("clears the history when the canvas size changes, and shows one fresh frame even while paused", () => {
    const r = make();
    r.start();
    r.setFragmentSource(TRAILS);
    runFrame(0);
    runFrame(16);
    r.pause();
    gl.createTexture.mockClear();
    size = { width: 120, height: 50 };
    r.setQuality(0.75); // the buffer size changes
    expect(gl.createTexture).toHaveBeenCalledTimes(2);
    expect(r.feedback.steps).toBe(3); // 2 frames, then one fresh frame for the new targets, with delta 0
    const deltas = gl.uniform1f.mock.calls.filter((c) => c[0].name === "iTimeDelta").map((c) => c[1]);
    expect(deltas.at(-1)).toBe(0);
  });

  it("a different program starts with a clean history; a change of numbers only keeps it", () => {
    const r = make();
    r.start();
    r.setFragmentSource(`${TRAILS} vec3(0.5)`);
    runFrame(0);
    runFrame(16);
    gl.clear.mockClear();
    r.setFragmentSource(`${TRAILS} vec3(0.75)`); // slider drag
    runFrame(32);
    expect(gl.clear).not.toHaveBeenCalled();
    r.setFragmentSource(`${TRAILS} vec4(0.75)`); // structure changed
    runFrame(48);
    expect(gl.clear).toHaveBeenCalledTimes(2);
    gl.clear.mockClear();
    r.setFragmentSource(`${TRAILS} vec4(0.75)`);
    r.setFragmentSource(`${TRAILS} vec4(0.75) + 1.0`);
    runFrame(56);
    expect(gl.clear).toHaveBeenCalledTimes(2); // two compiles before a frame: cleared once, not twice
    gl.failCompile = true;
    gl.clear.mockClear();
    expect(r.setFragmentSource("broken").ok).toBe(false);
    runFrame(64);
    expect(gl.clear).not.toHaveBeenCalled(); // a failed compile keeps the old program and its trail
  });

  it("goes back to drawing straight to the canvas, and frees the textures, when the trail is removed", () => {
    const r = make();
    r.start();
    r.setFragmentSource(TRAILS);
    runFrame(0);
    r.setFragmentSource(PLAIN);
    expect(gl.deleteTexture).toHaveBeenCalledTimes(2);
    expect(r.feedback.active).toBe(false);
    gl.log.length = 0;
    gl.bindFramebuffer.mockClear();
    runFrame(16);
    expect(gl.log.filter((e) => e[0] === "draw")).toHaveLength(1); // the program, straight to the canvas
    expect(gl.bindFramebuffer).not.toHaveBeenCalled();
  });

  it("starts from nothing after the graphics card was reset", () => {
    const r = make();
    r.start();
    r.setFragmentSource(TRAILS);
    runFrame(0);
    runFrame(16);
    for (let i = 0; i < 30; i++) runFrame(32 + i * 16); // proven stable
    gl.createTexture.mockClear();
    canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    expect(r.feedback.active).toBe(false);
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    runFrame(1000);
    expect(gl.createTexture).toHaveBeenCalledTimes(2);
    expect(r.feedback.steps).toBe(2); // the recompile's first picture, and the loop's first frame
  });

  it("releases the textures on dispose", () => {
    const r = make();
    r.start();
    r.setFragmentSource(TRAILS);
    runFrame(0);
    r.dispose();
    expect(gl.deleteTexture).toHaveBeenCalledTimes(2);
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(2);
  });
});
