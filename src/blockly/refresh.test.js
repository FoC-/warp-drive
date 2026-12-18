// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createWorkspace } from "./workspace.js";
import { generateGlsl } from "./generator.js";
import { examples } from "../examples/index.js";
import { createHistoryButtons } from "../ui/history.js";

/** Deliver Blockly's queued events and the debounced onChange, without real waiting. */
const flush = () => vi.advanceTimersByTime(1000);

const state = (value) => ({
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: "out_final",
        inputs: { COLOR: { block: { type: "val_number", fields: { VALUE: value } } } },
      },
    ],
  },
});

/** Small deterministic random source. */
const seeded = (seed) => {
  let a = seed * 2654435761;
  return () => (a = (a * 1664525 + 1013904223) >>> 0) / 2 ** 32;
};

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
});

let editor;
const mount = (onChange, debounceMs = 5) =>
  createWorkspace(document.body.appendChild(document.createElement("div")), onChange, { debounceMs });

beforeAll(() => {
  vi.useFakeTimers();
  // Blockly fetches its sound files from the network when injected; keep tests offline and instant.
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(new ArrayBuffer(0))));
});
afterEach(() => editor?.dispose());

/**
 * Regression for "Randomize, Undo and Redo do not update the code": every way the
 * program changes must reach `onChange`, and the GLSL must differ each time.
 * Fake timers: Blockly delivers events on a timer, the editor debounces onChange.
 */
describe("the editor reports every kind of change", () => {
  it("edits, randomize, undo and redo each produce new GLSL", () => {
    const seen = [];
    editor = mount((ws) => seen.push(generateGlsl(ws)));
    editor.loadState(state(0.25));
    flush();
    const latest = () => seen[seen.length - 1];
    expect(latest()).toContain("vec3(0.25)");

    editor.randomize(seeded(1));
    flush();
    const randomized = latest();
    expect(randomized).not.toContain("vec3(0.25)");

    editor.undo(false);
    flush();
    expect(latest()).toContain("vec3(0.25)");

    editor.undo(true);
    flush();
    expect(latest()).toBe(randomized);
  });

  it.each(["rings", "kaleidoscope"])(
    "%s: randomize x3 then undo x3 and redo x3 walk exactly through every state",
    (id) => {
      const gl = [];
      editor = mount((ws) => gl.push(generateGlsl(ws)));
      editor.loadState(examples.find((e) => e.id === id).workspace);
      flush();
      const states = [generateGlsl(editor.workspace)];
      for (let i = 1; i <= 3; i++) {
        editor.randomize(seeded(i));
        flush();
        states.push(generateGlsl(editor.workspace));
        expect(gl[gl.length - 1], "callback saw the new GLSL").toBe(states[i]);
      }
      expect(new Set(states).size).toBe(4);
      for (let i = 2; i >= 0; i--) {
        editor.undo(false);
        flush();
        expect(generateGlsl(editor.workspace), `undo -> state ${i}`).toBe(states[i]);
        expect(gl[gl.length - 1]).toBe(states[i]);
      }
      for (let i = 1; i <= 3; i++) {
        editor.undo(true);
        flush();
        expect(generateGlsl(editor.workspace), `redo -> state ${i}`).toBe(states[i]);
        expect(gl[gl.length - 1]).toBe(states[i]);
      }
    },
    20_000 // heavy (real editor, 3 randomize/undo/redo rounds): generous so a loaded machine does not flake
  );

  it("tidy (cleanUp) and loading examples also notify", () => {
    let calls = 0;
    editor = mount(() => calls++);
    editor.loadState(state(1));
    flush();
    const afterLoad = calls;
    expect(afterLoad).toBeGreaterThan(0);
    editor.workspace.cleanUp();
    editor.loadState(state(2));
    flush();
    expect(calls).toBeGreaterThan(afterLoad);
  });
});
/**
 * Background tabs throttle timers heavily, so the buttons must not depend on Blockly's
 * async events or the debounce: the debounce here is an hour, i.e. it never fires.
 */
describe("button-driven refresh does not wait for timers (everything is synchronous)", () => {
  it.each(["autosave", "example"])("randomize x3, undo x3, redo x3 after loading from %s", (source) => {
    editor = mount(() => {}, 3_600_000);
    const undo = document.body.appendChild(document.createElement("button"));
    const redo = document.body.appendChild(document.createElement("button"));
    /** What main.js's compile() does with the blocks. */
    let shown = "";
    const compile = () => (shown = generateGlsl(editor.workspace));
    const rings = examples.find((e) => e.id === "rings").workspace;
    // Autosave round trip: serialize, JSON, load, exactly like storage + restoreInitialWorkspace.
    editor.loadState(source === "autosave" ? JSON.parse(JSON.stringify(rings)) : rings);
    compile();
    const history = createHistoryButtons({ undo, redo }, editor, compile);

    const states = [shown];
    for (let i = 1; i <= 3; i++) {
      editor.randomize(seeded(i));
      compile();
      states.push(shown);
    }
    expect(new Set(states).size).toBe(4);
    for (let i = 2; i >= 0; i--) {
      undo.click();
      expect(shown, `undo -> ${i}`).toBe(states[i]);
    }
    for (let i = 1; i <= 3; i++) {
      redo.click();
      expect(shown, `redo -> ${i}`).toBe(states[i]);
    }
    history.dispose();
  });
});
