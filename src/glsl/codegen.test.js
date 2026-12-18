import { describe, expect, it } from "vitest";
import { CodegenContext } from "./codegen.js";

const ctx = (helpers, deps = {}) => new CodegenContext({}, { helpers, deps });

describe("helper emission order", () => {
  it("follows declaration order, not alphabetical or request order", () => {
    const c = ctx({ wdZeta: "Z", wdAlpha: "A", wdMid: "M" });
    c.useHelper("wdMid");
    c.useHelper("wdAlpha");
    c.useHelper("wdZeta");
    expect(c.helperSource()).toBe("Z\nA\nM");
  });

  it("emits a dependency before the helper that calls it, even if declared later", () => {
    const c = ctx(
      { wdOuter: "float wdOuter() { return wdInner(); }", wdInner: "float wdInner() { return 1.0; }" },
      { wdOuter: ["wdInner"] }
    );
    c.useHelper("wdOuter"); // the block only asks for the outer helper
    const source = c.helperSource();
    expect(source.indexOf("wdInner() {")).toBeLessThan(source.indexOf("wdOuter() {"));
    expect(source.match(/float wdInner\(\)/g)).toHaveLength(1);
  });

  it("handles chains, shared dependencies and cycles", () => {
    const c = ctx({ a: "A", b: "B", c: "C" }, { a: ["b"], b: ["c"], c: ["a"] });
    c.useHelper("a");
    expect(c.helperSource().split("\n").sort()).toEqual(["A", "B", "C"]);
  });

  it("rejects unknown helpers, including unknown dependencies", () => {
    const c = ctx({ a: "A" }, { a: ["missing"] });
    expect(() => c.useHelper("nope")).toThrow(/Unknown GLSL helper/);
    c.useHelper("a");
    expect(() => c.helperSource()).toThrow(/Unknown GLSL helper/);
  });
});
