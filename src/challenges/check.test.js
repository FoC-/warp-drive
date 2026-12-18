import { describe, expect, it } from "vitest";
import { evaluateCheck, fieldsByPath, matchesType, validateCheck, walk } from "./check.js";

const b = (type, fields, inputs, extra) => ({
  type,
  ...(fields ? { fields } : {}),
  ...(inputs ? { inputs } : {}),
  ...extra,
});
const w = (block) => ({ block });
const program = (...children) => ({
  blocks: { languageVersion: 0, blocks: [b("out_final", null, { COLOR: w(children[0]) })] },
});

describe("block type matching", () => {
  it("matches names, lists and prefix wildcards", () => {
    expect(matchesType("shape_circle", "shape_circle")).toBe(true);
    expect(matchesType("shape_*", "shape_star")).toBe(true);
    expect(matchesType("shape_*", "tf_rotate")).toBe(false);
    expect(matchesType(["a", "b"], "b")).toBe(true);
    expect(matchesType(["a", "b"], "c")).toBe(false);
  });
});

describe("rules", () => {
  const state = program(
    b(
      "math_op",
      { OP: "ADD" },
      {
        A: w(b("shape_circle", null, { R: w(b("in_time")) })),
        B: w(b("val_number", { VALUE: 3 })),
      }
    )
  );

  it("has / count", () => {
    expect(evaluateCheck({ has: "in_time" }, { state })).toBe(true);
    expect(evaluateCheck({ has: ["nope", "in_time"] }, { state })).toBe(true);
    expect(evaluateCheck({ has: "nope" }, { state })).toBe(false);
    expect(evaluateCheck({ count: { type: "val_number", min: 1 } }, { state })).toBe(true);
    expect(evaluateCheck({ count: { type: "val_number", min: 2 } }, { state })).toBe(false);
  });

  it("within looks inside the right input at any depth", () => {
    expect(evaluateCheck({ within: { type: "shape_circle", input: "R", has: "in_time" } }, { state })).toBe(true);
    expect(evaluateCheck({ within: { type: "shape_circle", input: "P", has: "in_time" } }, { state })).toBe(false);
    expect(evaluateCheck({ within: { type: "shape_*", has: "in_time" } }, { state })).toBe(true);
    expect(evaluateCheck({ within: { type: "math_op", has: "in_time" } }, { state })).toBe(true); // deep
    expect(evaluateCheck({ within: { type: "val_number", has: "in_time" } }, { state })).toBe(false);
  });

  it("a real block hides its shadow", () => {
    const s = program(b("shape_circle", null, { R: { shadow: b("val_number", { VALUE: 1 }), block: b("in_time") } }));
    expect(evaluateCheck({ within: { type: "shape_circle", input: "R", has: "val_number" } }, { state: s })).toBe(
      false
    );
    const only = program(b("shape_circle", null, { R: { shadow: b("val_number", { VALUE: 1 }) } }));
    expect(evaluateCheck({ within: { type: "shape_circle", input: "R", has: "val_number" } }, { state: only })).toBe(
      true
    );
  });

  it("all / any / not", () => {
    const yes = { has: "in_time" };
    const no = { has: "nope" };
    expect(evaluateCheck({ all: [yes, yes] }, { state })).toBe(true);
    expect(evaluateCheck({ all: [yes, no] }, { state })).toBe(false);
    expect(evaluateCheck({ any: [no, yes] }, { state })).toBe(true);
    expect(evaluateCheck({ any: [no, no] }, { state })).toBe(false);
    expect(evaluateCheck({ not: no }, { state })).toBe(true);
  });

  it("glsl matches the generated code", () => {
    expect(evaluateCheck({ glsl: "iMouse" }, { state, glsl: "x = iMouse.xy;" })).toBe(true);
    expect(evaluateCheck({ glsl: "iMouse" }, { state, glsl: "x = 1.0;" })).toBe(false);
    expect(evaluateCheck({ glsl: "(" }, { state, glsl: "(" })).toBe(false); // bad pattern is "not yet", not a crash
  });

  it("only the program counts: loose blocks and a second final color are ignored", () => {
    const loose = { blocks: { languageVersion: 0, blocks: [b("out_final"), b("in_time")] } };
    expect(evaluateCheck({ has: "in_time" }, { state: loose })).toBe(false);
    const none = { blocks: { languageVersion: 0, blocks: [b("in_time")] } };
    expect(evaluateCheck({ has: "in_time" }, { state: none })).toBe(false);
  });

  it("statement stacks (set blocks) are part of the program", () => {
    const s = {
      blocks: {
        languageVersion: 0,
        blocks: [
          b("out_final", null, {
            STEPS: w(
              b("name_set", { NAME: "a" }, { VALUE: w(b("in_time")) }, { next: w(b("name_set", { NAME: "b" })) })
            ),
          }),
        ],
      },
    };
    expect(evaluateCheck({ count: { type: "name_set", min: 2 } }, { state: s })).toBe(true);
    expect(evaluateCheck({ has: "in_time" }, { state: s })).toBe(true);
  });

  it("garbage in, false out, never a throw", () => {
    for (const bad of [
      null,
      undefined,
      5,
      "x",
      [],
      {},
      { unknown: 1 },
      { has: "a", all: [] },
      { within: null },
      { count: 1 },
    ]) {
      expect(() => evaluateCheck(bad, { state })).not.toThrow();
      expect(evaluateCheck(bad, { state })).toBe(false);
    }
    expect(evaluateCheck({ has: "x" }, { state: null })).toBe(false);
  });
});

describe("changed", () => {
  const start = program(
    b("math_op", null, { A: w(b("val_number", { VALUE: 1 })), B: w(b("val_number", { VALUE: 2 })) })
  );
  const edited = (a, bb) =>
    program(b("math_op", null, { A: w(b("val_number", { VALUE: a })), B: w(b("val_number", { VALUE: bb })) }));

  it("counts fields that differ at the same place", () => {
    expect(evaluateCheck({ changed: { field: "VALUE", min: 1 } }, { state: start, start })).toBe(false);
    expect(evaluateCheck({ changed: { field: "VALUE", min: 2 } }, { state: edited(5, 6), start })).toBe(true);
    expect(evaluateCheck({ changed: { field: "VALUE", min: 2 } }, { state: edited(5, 2), start })).toBe(false);
    expect(evaluateCheck({ changed: { field: "VALUE" } }, { state: edited(5, 2), start })).toBe(true);
  });

  it("ignores new blocks, replaced blocks of another type, and compares colours case-insensitively", () => {
    const added = program(b("math_op", null, { A: w(b("val_number", { VALUE: 1 })), B: w(b("in_time")) }));
    expect(evaluateCheck({ changed: { field: "VALUE" } }, { state: added, start })).toBe(false);
    const c1 = program(b("color_picker", { COLOUR: "#FF8800" }));
    const c2 = program(b("color_picker", { COLOUR: "#ff8800" }));
    expect(evaluateCheck({ changed: { field: "COLOUR" } }, { state: c2, start: c1 })).toBe(false);
  });

  it("is not fooled by moving a block elsewhere in the tree", () => {
    const moved = program(b("math_op", null, { B: w(b("val_number", { VALUE: 1 })) }));
    expect(fieldsByPath(moved, "VALUE").size).toBe(1);
    expect(evaluateCheck({ changed: { field: "VALUE", min: 1 } }, { state: moved, start })).toBe(true); // B was 2, now 1: that IS a change
  });
});

describe("walk and validateCheck", () => {
  it("walk is iterative: a very deep program does not overflow the stack", () => {
    let node = b("val_number", { VALUE: 1 });
    for (let i = 0; i < 20000; i++) node = b("math_fn1", null, { A: w(node) });
    expect(walk(node)).toHaveLength(20001);
  });

  it("reports malformed checks", () => {
    expect(validateCheck({ has: "a" })).toEqual([]);
    expect(validateCheck({ all: [{ has: "a" }, { glsl: "x" }] })).toEqual([]);
    expect(validateCheck({ nope: 1 })[0]).toMatch(/unknown rule/);
    expect(validateCheck({ all: [] })[0]).toMatch(/needs a list/);
    expect(validateCheck({ has: "a", glsl: "b" })[0]).toMatch(/exactly one/);
    expect(validateCheck({ within: { type: "x" } })[0]).toMatch(/within/);
    expect(validateCheck("x")[0]).toMatch(/not an object/);
  });
});
