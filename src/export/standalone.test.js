// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { CREDIT_URL, buildStandaloneHtml } from "./standalone.js";
import { buildFragmentSource } from "../glsl/template.js";
import { centreUntouched, createMouseState, createPointerTracker, toCanvasCoords } from "../renderer/mouse.js";
import { bufferSize } from "../renderer/quality.js";
import { fakeGl } from "../renderer/fake-gl.js";

const MAIN = `void mainImage(out vec4 c, in vec2 p) { c = vec4(p / iResolution.xy, 0.5 + 0.5 * sin(iTime), 1.0); } // </script>`;

const parse = (html) => new DOMParser().parseFromString(html, "text/html");
const dataOf = (doc) => JSON.parse(doc.getElementById("warp-data").textContent);

afterEach(() => vi.restoreAllMocks());

describe("buildStandaloneHtml", () => {
  const html = buildStandaloneHtml(MAIN, { title: "Fish <&> chips" });
  const doc = parse(html);

  it("is one complete page", () => {
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(doc.title).toBe("Fish <&> chips");
    expect(doc.querySelector("canvas#view")).not.toBeNull();
    expect(doc.getElementById("pause")).not.toBeNull();
  });

  it("carries exactly the shader the app would compile, even with a </script> in a comment", () => {
    const { fragment, vertex } = dataOf(doc);
    expect(fragment).toBe(buildFragmentSource(MAIN));
    expect(fragment).toContain("sin(iTime)");
    expect(vertex.startsWith("#version 300 es")).toBe(true);
    expect(doc.querySelectorAll("script")).toHaveLength(2); // data + runtime, nothing was cut short
  });

  it("makes no network requests: no resource URLs, only the credit link", () => {
    expect(doc.querySelectorAll("[src], link, img, iframe, source, video, audio, object, embed")).toHaveLength(0);
    expect(html).not.toMatch(/@import|url\(|<link|fetch\(|XMLHttpRequest|import\(/);
    const hrefs = [...doc.querySelectorAll("[href]")].map((e) => e.getAttribute("href"));
    expect(hrefs).toEqual([CREDIT_URL]);
    expect(doc.getElementById("credit").textContent).toBe("Made with Warp Drive");
    // The only http(s) text anywhere is that link.
    expect(html.match(/https?:\/\/[^\s"'<>]+/g)).toEqual([CREDIT_URL]);
  });

  it("has a runtime script that parses", () => {
    const runtime = [...doc.querySelectorAll("script")].find((s) => !s.type).textContent;
    expect(() => new Function(runtime)).not.toThrow();
  });
});

/** Run the exported page's script against a pretend GL so we can watch what it draws. */
function runPage({ supported = true, width = 400, height = 200, reduced = false, source = MAIN, fake = null } = {}) {
  document.documentElement.innerHTML = parse(buildStandaloneHtml(source)).documentElement.innerHTML;
  const canvas = document.getElementById("view");
  canvas.getBoundingClientRect = () => ({ left: 10, top: 20, width, height });
  canvas.setPointerCapture = () => {};
  const mouseCalls = [];
  const audioCalls = [];
  const calls = { draws: 0, time: [], res: [] };
  const gl = new Proxy(
    {
      COMPILE_STATUS: 1,
      LINK_STATUS: 2,
      getShaderParameter: () => true,
      getProgramParameter: () => true,
      // Like a real card, a uniform the shader never uses has no location.
      getUniformLocation: (_p, name) =>
        ["iTime", "iResolution", "iMouse"].includes(name) || source.includes(name) ? name : null,
      isContextLost: () => false,
      uniform1f: (_n, v) => calls.time.push(v),
      uniform3f: (_n, ...v) => calls.res.push(v),
      uniform4f: (name, ...v) => (name === "iAudio" ? audioCalls : mouseCalls).push(v),
      drawArrays: () => calls.draws++,
    },
    { get: (t, k) => (k in t ? t[k] : () => ({})) }
  );
  vi.spyOn(canvas, "getContext").mockReturnValue(supported ? (fake ?? gl) : null);
  const frames = [];
  let nextId = 0;
  vi.stubGlobal("requestAnimationFrame", (cb) => {
    frames.push({ id: ++nextId, cb });
    return nextId;
  });
  vi.stubGlobal("cancelAnimationFrame", (id) => {
    const i = frames.findIndex((f) => f.id === id);
    if (i >= 0) frames.splice(i, 1);
  });
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
  vi.stubGlobal("devicePixelRatio", 1);
  new Function([...document.querySelectorAll("script")].find((s) => !s.type).textContent)();
  const frame = (t) => frames.splice(0).forEach((f) => f.cb(t));
  return { canvas, mouseCalls, audioCalls, calls, frame, frames };
}

const pointer = (type, init) => {
  const e = new MouseEvent(type, { bubbles: true, clientX: init.x, clientY: init.y });
  Object.assign(e, { pointerId: init.id ?? 1, isPrimary: init.primary ?? true });
  return e;
};

describe("exported page behaviour", () => {
  it("shows a friendly message when WebGL2 is missing", () => {
    runPage({ supported: false });
    const problem = document.getElementById("problem");
    expect(problem.hidden).toBe(false);
    expect(problem.textContent).toMatch(/WebGL2/);
  });

  it("draws frames with a growing time and pauses on the button and on Space", () => {
    const page = runPage();
    page.frame(0);
    page.frame(50);
    expect(page.calls.time.at(-1)).toBeCloseTo(0.05);
    document.getElementById("pause").click();
    expect(page.frames).toHaveLength(0); // the loop stopped
    expect(document.getElementById("pause").getAttribute("aria-pressed")).toBe("true");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    expect(document.getElementById("pause").getAttribute("aria-pressed")).toBe("false");
    expect(page.frames).toHaveLength(1);
  });

  it("starts still when the person prefers reduced motion", () => {
    const page = runPage({ reduced: true });
    expect(page.frames).toHaveLength(0);
    expect(page.calls.draws).toBeGreaterThan(0); // one picture is drawn
    expect(document.getElementById("pause").getAttribute("aria-pressed")).toBe("true");
  });

  it("feeds iMouse exactly like the app does (hover, press, release, second finger)", () => {
    const page = runPage();
    const rect = { left: 10, top: 20, width: 400, height: 200 };
    const reference = createMouseState();
    const tracker = createPointerTracker(reference);
    const { width, height } = page.canvas;
    expect({ width, height }).toEqual(bufferSize(400, 200, 1, 1));

    const steps = [
      ["pointermove", { x: 110, y: 70 }],
      ["pointerdown", { x: 150, y: 90 }],
      ["pointermove", { x: 200, y: 120, id: 2, primary: false }],
      ["pointermove", { x: 250, y: 160 }],
      ["pointerup", { x: 250, y: 160, id: 9 }], // not the pointer that pressed: ignored
      ["pointerup", { x: 250, y: 160 }],
    ];
    const untouched = createMouseState();
    centreUntouched(untouched, width, height);
    page.frame(0);
    expect(page.mouseCalls.at(-1)).toEqual([untouched.x, untouched.y, 0, 0]);
    for (const [type, init] of steps) {
      page.canvas.dispatchEvent(pointer(type, init));
      const { x, y } = toCanvasCoords(init.x, init.y, rect, { width, height });
      tracker.handle(type, { pointerId: init.id ?? 1, isPrimary: init.primary ?? true }, x, y);
      page.frame(16);
      expect(page.mouseCalls.at(-1), type).toEqual([reference.x, reference.y, reference.z, reference.w]);
    }
    expect(reference.z).toBeLessThan(0); // released at the end
  });
});

const SOUND = `void mainImage(out vec4 c, in vec2 p) { c = vec4(vec3(iAudio.y), 1.0); }`;

describe("sound in exported pages", () => {
  it("declares iAudio and shows the microphone button only for shaders that use sound", () => {
    const withSound = parse(buildStandaloneHtml(SOUND));
    expect(dataOf(withSound).audio).toBe(true);
    expect(dataOf(withSound).fragment).toContain("uniform vec4 iAudio;");
    expect(withSound.getElementById("mic")).not.toBeNull();
    const quiet = parse(buildStandaloneHtml(MAIN));
    expect(dataOf(quiet).audio).toBe(false);
    expect(dataOf(quiet).fragment).not.toContain("iAudio");
  });

  it("plays a demo beat until the microphone is turned on, and never asks by itself", () => {
    const getUserMedia = vi.fn(() => new Promise(() => {}));
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    vi.stubGlobal("AudioContext", class {});
    const page = runPage({ source: SOUND });
    expect(document.getElementById("mic").hidden).toBe(false);
    page.frame(0);
    page.frame(100);
    expect(page.audioCalls.length).toBeGreaterThan(0);
    for (const v of page.audioCalls.flat()) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(getUserMedia).not.toHaveBeenCalled();
    document.getElementById("mic").click();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it("does not touch audio at all for shaders without sound blocks", () => {
    const page = runPage();
    page.frame(0);
    expect(page.audioCalls).toHaveLength(0);
    expect(document.getElementById("mic").hidden).toBe(true);
  });
});

const TRAILS = `void mainImage(out vec4 c, in vec2 p) { c = vec4(texelFetch(iPrev, ivec2(p), 0).rgb * iTimeDelta - iPrevBias, 1.0); }`;

describe("trails in exported pages", () => {
  const plain = buildStandaloneHtml(MAIN);
  const trails = buildStandaloneHtml(TRAILS);

  it("carries the ping-pong player only when the shader reads the previous frame", () => {
    expect(dataOf(parse(trails)).feedback).toBe(true);
    expect(dataOf(parse(plain)).feedback).toBe(false);
    for (const word of ["framebufferTexture2D", "EXT_color_buffer_float", "texImage2D", "feedback:begin"]) {
      expect(trails, word).toMatch(word === "feedback:begin" ? /feedback:begin/ : new RegExp(word));
      expect(plain, word).not.toMatch(new RegExp(word));
    }
    expect(plain.length).toBeLessThan(trails.length);
  });

  it("declares the same uniforms the app declares, and both players parse", () => {
    expect(dataOf(parse(trails)).fragment).toBe(buildFragmentSource(TRAILS));
    expect(dataOf(parse(trails)).fragment).toContain("uniform sampler2D iPrev;");
    expect(dataOf(parse(plain)).fragment).not.toContain("iPrev");
    for (const html of [plain, trails]) {
      const runtime = [...parse(html).querySelectorAll("script")].find((el) => !el.type).textContent;
      expect(() => new Function(runtime)).not.toThrow();
    }
  });

  it("still makes no network requests: the credit link is the only URL", () => {
    const doc = parse(trails);
    expect(trails.match(/https?:\/\/[^\s"'<>]+/g)).toEqual([CREDIT_URL]);
    expect(doc.querySelectorAll("[src], link, img, iframe")).toHaveLength(0);
    expect(trails).not.toMatch(/@import|url\(|<link|fetch\(|XMLHttpRequest|import\(/);
  });

  it("draws into two textures in turn, copies the newest to the screen, and starts at 16 bits", () => {
    const gl = fakeGl();
    gl.isContextLost = () => false;
    const page = runPage({ source: TRAILS, fake: gl });
    expect(gl.createTexture).not.toHaveBeenCalled(); // nothing is allocated before the first frame
    page.frame(0);
    expect(gl.createTexture).toHaveBeenCalledTimes(2);
    expect(gl.formats).toEqual(["rgba16f", "rgba16f"]);
    page.frame(16);
    page.frame(32);
    const scene = gl.log.filter((e) => e[0] === "draw" && e[2] !== "screen").map((e) => e[2]);
    expect(scene).toHaveLength(3);
    expect(scene[0]).toBe(scene[2]);
    expect(scene[0]).not.toBe(scene[1]);
    expect(gl.log.filter((e) => e[0] === "draw" && e[2] === "screen")).toHaveLength(3);
    const deltas = gl.uniform1f.mock.calls.filter((c) => c[0].name === "iTimeDelta").map((c) => c[1]);
    expect(deltas[0]).toBe(0);
    expect(deltas[1]).toBeCloseTo(0.016, 6);
    page.frame(32 + 5000); // a hidden tab: never more than a tenth of a second
    expect(gl.uniform1f.mock.calls.filter((c) => c[0].name === "iTimeDelta").at(-1)[1]).toBe(0.1);
  });

  it("uses 8-bit targets and a one-step fade floor when the card cannot render to float", () => {
    const gl = fakeGl({ float: false });
    gl.isContextLost = () => false;
    const page = runPage({ source: TRAILS, fake: gl });
    page.frame(0);
    expect(gl.formats).toEqual(["rgba8", "rgba8"]);
    expect(gl.uniform1f.mock.calls.find((c) => c[0].name === "iPrevBias")[1]).toBeCloseTo(1 / 255, 10);
  });

  it("does not advance while paused (mouse, repeated paints), and clears on resize", () => {
    const gl = fakeGl();
    gl.isContextLost = () => false;
    const page = runPage({ source: TRAILS, fake: gl });
    page.frame(0);
    page.frame(16);
    document.getElementById("pause").click(); // paused: one repaint
    const sceneDraws = () => gl.log.filter((e) => e[0] === "draw" && e[2] !== "screen").length;
    const before = sceneDraws();
    page.canvas.dispatchEvent(pointer("pointermove", { x: 100, y: 100 }));
    page.canvas.dispatchEvent(pointer("pointermove", { x: 120, y: 100 }));
    expect(sceneDraws()).toBe(before);
    expect(gl.log.filter((e) => e[0] === "draw" && e[2] === "screen").length).toBeGreaterThanOrEqual(3);
    // Resizing: new, empty targets, and one fresh frame so the picture is not blank.
    gl.createTexture.mockClear();
    gl.clear.mockClear();
    page.canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 200 });
    window.dispatchEvent(new Event("resize"));
    expect(gl.createTexture).toHaveBeenCalledTimes(2);
    expect(gl.clear).toHaveBeenCalled();
    expect(sceneDraws()).toBe(before + 1);
  });
});
