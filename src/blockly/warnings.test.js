import { describe, expect, it } from "vitest";
import { EXTRA_FINAL_WARNING, updateFinalColorWarnings } from "./warnings.js";

const fakeBlock = (type) => ({
  type,
  warning: "stale",
  setWarningText(text) {
    this.warning = text;
  },
});

describe("updateFinalColorWarnings", () => {
  it("warns on every final color except the first, and clears the first", () => {
    const [a, b, c] = ["out_final", "out_final", "out_final"].map(fakeBlock);
    const other = fakeBlock("val_number");
    updateFinalColorWarnings({ getTopBlocks: () => [a, other, b, c] });
    expect(a.warning).toBeNull();
    expect(b.warning).toBe(EXTRA_FINAL_WARNING);
    expect(c.warning).toBe(EXTRA_FINAL_WARNING);
    expect(other.warning).toBe("stale");
  });

  it("clears the warning when only one final remains", () => {
    const a = fakeBlock("out_final");
    updateFinalColorWarnings({ getTopBlocks: () => [a] });
    expect(a.warning).toBeNull();
  });
});
