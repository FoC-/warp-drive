import { describe, expect, it } from "vitest";
import { toGlslFloat } from "./format.js";

describe("toGlslFloat", () => {
  it("adds a decimal point to integers", () => {
    expect(toGlslFloat(1)).toBe("1.0");
    expect(toGlslFloat(-3)).toBe("-3.0");
  });
  it("keeps fractions and exponents", () => {
    expect(toGlslFloat(0.25)).toBe("0.25");
    expect(toGlslFloat(1e-7)).toBe("1e-7");
  });
  it("falls back to 0.0 for non-finite input", () => {
    expect(toGlslFloat(NaN)).toBe("0.0");
    expect(toGlslFloat(Infinity)).toBe("0.0");
  });
});
