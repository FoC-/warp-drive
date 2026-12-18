import { describe, expect, it } from "vitest";
import { blameBlock, diagnoseCompileError, explainError, parseGlslError } from "./diagnose.js";

describe("parseGlslError", () => {
  it("reads line, token and message from the mapped log", () => {
    expect(parseGlslError("ERROR: line 3: 'oops' : undeclared identifier")).toEqual({
      line: 3,
      token: "oops",
      text: "undeclared identifier",
      raw: "ERROR: line 3: 'oops' : undeclared identifier",
    });
  });

  it("copes with messages that have no token, extra lines and no line number at all", () => {
    const multi = "WARNING: line 1: 'x' : unused\nERROR: line 9: syntax error\nERROR: line 10: 'y' : redefinition";
    expect(parseGlslError(multi)).toMatchObject({ line: 9, token: "", text: "syntax error" });
    expect(parseGlslError("ERROR: 0:4: 'x' : in the header")).toBeNull();
    expect(parseGlslError("")).toBeNull();
    expect(parseGlslError(undefined)).toBeNull();
  });
});

describe("explainError: the five most common shapes", () => {
  const shape = (log) => explainError(parseGlslError(log)).shape;
  it.each([
    ["ERROR: line 2: 'oops' : undeclared identifier", "undeclared"],
    ["ERROR: line 2: '=' : cannot convert from 'highp float' to 'highp 3-component vector of float'", "type"],
    [
      "ERROR: line 2: '+' : wrong operand types - no operation '+' exists that takes a left-hand operand of type 'float' and a right operand of type 'bool'",
      "type",
    ],
    ["ERROR: line 2: 'vec3' : not enough data provided for construction", "arguments"],
    ["ERROR: line 2: 'sin' : wrong number of arguments", "arguments"],
    ["ERROR: line 2: 'constructor' : too many arguments", "arguments"],
    ["ERROR: line 2: '}' : syntax error", "syntax"],
    ["ERROR: line 2: 'x' : syntax error: unexpected token", "syntax"],
    ["ERROR: line 2: 'a' : redefinition", "redefinition"],
    ["ERROR: line 2: 'a' : 'a' : redeclaration of a function", "redefinition"],
    ["ERROR: line 2: 'frobnicate' : something odd", "other"],
  ])("%s -> %s", (log, expected) => expect(shape(log)).toBe(expected));

  it("says it in plain words, naming the token", () => {
    expect(explainError(parseGlslError("ERROR: line 1: 'oops' : undeclared identifier")).plain).toContain("“oops”");
    expect(explainError(null)).toEqual({ shape: "other", plain: "" });
  });
});

describe("blameBlock", () => {
  const program = {
    glsl: "float helper() { return 1.0; }\n\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  float wd_a = 1.0;\n  fragColor = vec4((vec3(1.0, oops, 0.2)), 1.0);\n}",
    lineMap: [null, null, null, "set-a", "final", null],
    claims: [{ blockId: "raw", text: "vec3(1.0, oops, 0.2)" }],
  };

  it("prefers the raw block whose own text is on the failing line", () => {
    const e = parseGlslError("ERROR: line 5: 'oops' : undeclared identifier");
    expect(blameBlock(e, program)).toMatchObject({ blockId: "raw" });
  });

  it("falls back to the step or final color that owns the line", () => {
    expect(blameBlock(parseGlslError("ERROR: line 4: 'x' : syntax error"), program).blockId).toBe("set-a");
    expect(blameBlock(parseGlslError("ERROR: line 6: 'x' : syntax error"), program).blockId).toBeNull();
    expect(blameBlock(null, program).blockId).toBeNull();
  });

  it("when several raw blocks share a line, picks the one that mentions the token", () => {
    const two = {
      ...program,
      claims: [
        { blockId: "r1", text: "vec3(1.0, oops, 0.2)" },
        { blockId: "r2", text: "vec3(1.0" },
      ],
    };
    expect(blameBlock(parseGlslError("ERROR: line 5: 'oops' : x"), two).blockId).toBe("r1");
  });
});

describe("diagnoseCompileError", () => {
  const program = { glsl: "void mainImage() {\n  x;\n}", lineMap: [null, "b1", null], claims: [] };
  const log = "ERROR: line 2: 'x' : undeclared identifier";

  it("builds a friendly sentence with the block's name, and keeps the technical text for Details", () => {
    const d = diagnoseCompileError(log, program, () => ({ name: "depth" }));
    expect(d.blockId).toBe("b1");
    expect(d.friendly).toContain("Something in the block “depth” doesn't fit.");
    expect(d.friendly).toContain("Check its sockets.");
    expect(d.details).toBe(log);
    expect(d.line).toBe(2);
    expect(d.shape).toBe("undeclared");
  });

  it("talks about typed code for raw blocks, and stays generic without a name or a block", () => {
    expect(diagnoseCompileError(log, program, () => ({ name: "Raw color", raw: true })).friendly).toContain(
      "code you typed"
    );
    expect(diagnoseCompileError(log, program).friendly).toContain("one of your blocks");
    const none = diagnoseCompileError("ERROR: line 9: 'x' : syntax error", program);
    expect(none.blockId).toBeNull();
    expect(none.friendly).toContain("Something in the program doesn't fit.");
  });
});

describe("plain words for constructors", () => {
  it("does not say 'constructor' to a child", () => {
    const e = parseGlslError("ERROR: line 1: 'constructor' : not enough data provided for construction");
    expect(explainError(e).plain).not.toMatch(/constructor/);
    expect(explainError(e).plain).toMatch(/too many or too few values/);
    const f = parseGlslError("ERROR: line 1: 'sin' : wrong number of arguments");
    expect(explainError(f).plain).toContain("“sin”");
  });
});
