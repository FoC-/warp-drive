import { describe, expect, it } from "vitest";
import { EXTRA_FINAL_WARNING, updateWarnings } from "./warnings.js";

const fakeBlock = (id, type) => ({
  id,
  type,
  warning: null,
  setWarningText(text) {
    this.warning = text;
  },
});

/** A minimal workspace over a list of blocks (all of them top-level). */
const fakeWorkspace = (blocks) => ({
  getTopBlocks: () => blocks,
  getBlockById: (id) => blocks.find((b) => b.id === id) ?? null,
});

describe("updateWarnings", () => {
  it("warns on every final color except the first", () => {
    const [a, b, c] = ["a", "b", "c"].map((id) => fakeBlock(id, "out_final"));
    const other = fakeBlock("o", "val_number");
    updateWarnings(fakeWorkspace([a, other, b, c]));
    expect(a.warning).toBeNull();
    expect(b.warning).toBe(EXTRA_FINAL_WARNING);
    expect(c.warning).toBe(EXTRA_FINAL_WARNING);
    expect(other.warning).toBeNull();
  });

  it("shows generator diagnostics and clears them once they are fixed", () => {
    const final = fakeBlock("f", "out_final");
    const get = fakeBlock("g", "name_get");
    const ws = fakeWorkspace([final, get]);
    updateWarnings(ws, new Map([["g", "Nothing called x"]]));
    expect(get.warning).toBe("Nothing called x");
    updateWarnings(ws, new Map());
    expect(get.warning).toBeNull();
  });

  it("clears the extra-final warning when only one final remains", () => {
    const [a, b] = ["a", "b"].map((id) => fakeBlock(id, "out_final"));
    const ws = fakeWorkspace([a, b]);
    updateWarnings(ws);
    expect(b.warning).toBe(EXTRA_FINAL_WARNING);
    ws.getTopBlocks = () => [b];
    updateWarnings(ws);
    expect(b.warning).toBeNull();
  });
});
