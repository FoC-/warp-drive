// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createWorkspace } from "./workspace.js";
import { generateGlsl } from "./generator.js";

/** Small on purpose: injecting Blockly is the slow part of these tests. */
const small = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: "out_final",
        inputs: {
          COLOR: {
            block: {
              type: "math_op",
              fields: { OP: "ADD" },
              inputs: {
                A: { block: { type: "val_number", fields: { VALUE: 0.25 } } },
                B: { block: { type: "val_number", fields: { VALUE: 0.5 } } },
              },
            },
          },
        },
      },
    ],
  },
};

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
  vi.useFakeTimers();
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(new ArrayBuffer(0))));
});

/** A pretend media query we can flip. */
function fakeQuery(matches) {
  const listeners = new Set();
  return {
    matches,
    addEventListener: (_t, cb) => listeners.add(cb),
    removeEventListener: (_t, cb) => listeners.delete(cb),
    set(value) {
      this.matches = value;
      for (const cb of listeners) cb({ matches: value });
    },
    count: () => listeners.size,
  };
}

let editor;
afterEach(() => editor?.dispose());

describe("toolbox layout follows the screen width", () => {
  it("re-creates the editor with the other toolbox layout and keeps the blocks", () => {
    const query = fakeQuery(false);
    const changes = [];
    const container = document.body.appendChild(document.createElement("div"));
    editor = createWorkspace(container, (ws) => changes.push(ws), { debounceMs: 5, mediaQuery: query });
    editor.loadState(small);
    vi.advanceTimersByTime(1000);

    const before = editor.workspace;
    const glsl = generateGlsl(before);
    expect(before.options.horizontalLayout).toBe(false);
    const seen = [];
    const off = editor.onReinject((ws) => seen.push(ws));

    query.set(true); // phone
    const phone = editor.workspace;
    expect(phone).not.toBe(before);
    expect(phone.options.horizontalLayout).toBe(true);
    expect(seen).toEqual([phone]);
    vi.advanceTimersByTime(1000);
    expect(generateGlsl(phone)).toBe(glsl);
    expect(container.querySelectorAll(".injectionDiv")).toHaveLength(1); // the old editor is gone
    expect(changes.at(-1)).toBe(phone); // later changes are reported for the new editor

    query.set(true); // no change: nothing happens
    expect(editor.workspace).toBe(phone);

    query.set(false); // back to desktop
    expect(editor.workspace.options.horizontalLayout).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(generateGlsl(editor.workspace)).toBe(glsl);
    expect(editor.serialize()).toEqual(editor.serialize());

    off();
    query.set(true);
    expect(seen).toHaveLength(2); // phone, desktop; nothing after `off`
  });

  it("randomize and undo still work after switching", () => {
    const query = fakeQuery(false);
    editor = createWorkspace(document.body.appendChild(document.createElement("div")), () => {}, {
      debounceMs: 5,
      mediaQuery: query,
    });
    editor.loadState(small);
    query.set(true);
    const start = generateGlsl(editor.workspace);
    editor.randomize(() => 0.37);
    vi.advanceTimersByTime(1000);
    expect(generateGlsl(editor.workspace)).not.toBe(start);
    editor.undo();
    expect(generateGlsl(editor.workspace)).toBe(start);
  });

  it("stops listening when disposed", () => {
    const query = fakeQuery(false);
    editor = createWorkspace(document.body.appendChild(document.createElement("div")), () => {}, { mediaQuery: query });
    expect(query.count()).toBe(1);
    editor.dispose();
    expect(query.count()).toBe(0);
    editor = undefined;
  });
});
