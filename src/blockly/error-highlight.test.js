import { describe, expect, it, vi } from "vitest";
import { ERROR_CLASS, createErrorHighlight } from "./error-highlight.js";

function fakeWorkspace(ids) {
  const blocks = Object.fromEntries(
    ids.map((id) => {
      const classes = new Set();
      return [
        id,
        {
          classes,
          selected: false,
          getSvgRoot: () => ({ classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } }),
          select() {
            this.selected = true;
          },
          unselect() {
            this.selected = false;
          },
        },
      ];
    })
  );
  return { blocks, getBlockById: (id) => blocks[id] ?? null, centerOnBlock: vi.fn() };
}

describe("createErrorHighlight", () => {
  it("outlines, selects and scrolls to the block", () => {
    const ws = fakeWorkspace(["a"]);
    const h = createErrorHighlight();
    expect(h.show(ws, "a")).toBe(true);
    expect(ws.blocks.a.classes.has(ERROR_CLASS)).toBe(true);
    expect(ws.blocks.a.selected).toBe(true);
    expect(ws.centerOnBlock).toHaveBeenCalledWith("a", true);
    expect(h.current).toBe("a");
  });

  it("clear() removes the outline, and moving to another block clears the first", () => {
    const ws = fakeWorkspace(["a", "b"]);
    const h = createErrorHighlight();
    h.show(ws, "a");
    h.show(ws, "b");
    expect(ws.blocks.a.classes.size).toBe(0);
    expect(ws.blocks.b.classes.has(ERROR_CLASS)).toBe(true);
    h.clear();
    expect(ws.blocks.b.classes.size).toBe(0);
    expect(ws.blocks.b.selected).toBe(false);
    expect(h.current).toBeNull();
  });

  it("does not scroll again while the same block stays to blame (the person is typing a fix)", () => {
    const ws = fakeWorkspace(["a"]);
    const h = createErrorHighlight();
    h.show(ws, "a");
    h.show(ws, "a");
    expect(ws.centerOnBlock).toHaveBeenCalledTimes(1);
  });

  it("returns false (and shows nothing) for a block that is gone, and never throws", () => {
    const ws = fakeWorkspace(["a"]);
    const h = createErrorHighlight();
    expect(h.show(ws, "missing")).toBe(false);
    h.show(ws, "a");
    delete ws.blocks.a;
    expect(() => h.clear()).not.toThrow();
    expect(
      h.show(
        {
          getBlockById: () => ({
            getSvgRoot: () => {
              throw new Error("boom");
            },
          }),
        },
        "x"
      )
    ).toBe(false);
  });
});
