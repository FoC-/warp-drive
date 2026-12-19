// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { THUMBNAIL_TIME, createThumbnails } from "./thumbnails.js";
import { WARMUP_FRAMES } from "../renderer/feedback.js";
import { fakeGl } from "../renderer/fake-gl.js";

const PLAIN = "void mainImage(out vec4 c, in vec2 p) { c = vec4(1.0); }";
const TRAILS = "void mainImage(out vec4 c, in vec2 p) { c = texture(iPrev, p / iResolution.xy) * iTimeDelta; }";

function make(glsl, options = {}) {
  const gl = fakeGl(options);
  gl.nullUniforms = glsl === TRAILS ? [] : ["iTimeDelta", "iPrev", "iPrevBias"];
  const canvas = { getContext: () => gl, toDataURL: vi.fn(() => "data:image/png;base64,AA") };
  const thumbs = createThumbnails({ createCanvas: () => canvas, toGlsl: () => glsl });
  return { gl, canvas, thumbs };
}
const resolve = async (thumbs, id = "x") => {
  const p = thumbs.thumbnail({ id, workspace: {} });
  await vi.advanceTimersByTimeAsync(5);
  return p;
};
const sceneDraws = (gl) => gl.log.filter((e) => e[0] === "draw" && e[2] !== "screen");

afterEach(() => vi.useRealTimers());

describe("thumbnails of trail programs", () => {
  it("warm up with 40 simulated frames ending at the thumbnail time, then copy to the canvas", async () => {
    vi.useFakeTimers();
    const { gl, canvas, thumbs } = make(TRAILS);
    expect(await resolve(thumbs)).toBe("data:image/png;base64,AA");
    expect(sceneDraws(gl)).toHaveLength(WARMUP_FRAMES);
    expect(gl.log.filter((e) => e[0] === "draw" && e[2] === "screen")).toHaveLength(1);
    expect(canvas.toDataURL).toHaveBeenCalledTimes(1);
    const times = gl.uniform1f.mock.calls.filter((c) => c[0].name === "iTime").map((c) => c[1]);
    expect(times.at(-1)).toBe(THUMBNAIL_TIME);
    expect(times[1] - times[0]).toBeCloseTo(1 / 60);
    const deltas = gl.uniform1f.mock.calls.filter((c) => c[0].name === "iTimeDelta").map((c) => c[1]);
    expect(deltas.slice(1).every((d) => Math.abs(d - 1 / 60) < 1e-9)).toBe(true);
    const mouse = gl.uniform4f.mock.calls.map((c) => c.slice(1));
    expect(new Set(mouse.map((m) => m.join())).size).toBeGreaterThan(10); // the mouse moves
    expect(mouse.every((m) => m[3] > 0)).toBe(true); // with the button held
  });

  it("starts every example from an empty picture (nothing leaks from the one before)", async () => {
    vi.useFakeTimers();
    const { gl, thumbs } = make(TRAILS);
    await resolve(thumbs, "a");
    gl.clear.mockClear();
    await resolve(thumbs, "b");
    expect(gl.clear).toHaveBeenCalledTimes(2);
    expect(gl.createTexture).toHaveBeenCalledTimes(2); // the same two textures are reused
  });

  it("programs without trails are drawn once, like before, with no extra buffers", async () => {
    vi.useFakeTimers();
    const { gl, thumbs } = make(PLAIN);
    expect(await resolve(thumbs)).toBe("data:image/png;base64,AA");
    expect(gl.drawArrays).toHaveBeenCalledTimes(1);
    expect(gl.createTexture).not.toHaveBeenCalled();
    expect(gl.createFramebuffer).not.toHaveBeenCalled();
  });

  it("works on cards without float targets (8-bit with the fade floor)", async () => {
    vi.useFakeTimers();
    const { gl, thumbs } = make(TRAILS, { float: false });
    expect(await resolve(thumbs)).toBe("data:image/png;base64,AA");
    expect(gl.formats.at(-1)).toBe("rgba8");
    expect(gl.uniform1f.mock.calls.some((c) => c[0].name === "iPrevBias" && c[1] > 0)).toBe(true);
  });

  it("releases the buffers on dispose", async () => {
    vi.useFakeTimers();
    const { gl, thumbs } = make(TRAILS);
    await resolve(thumbs);
    thumbs.dispose();
    expect(gl.deleteTexture).toHaveBeenCalledTimes(2);
  });
});
