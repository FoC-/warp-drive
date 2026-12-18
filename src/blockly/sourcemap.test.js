// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { generateProgram } from "./generator.js";
import { registerBlocks } from "../blocks/index.js";
import { buggyProgram } from "../dev/buggy-program.js";
import { diagnoseCompileError } from "../glsl/diagnose.js";
import { describeBlock } from "./error-highlight.js";

registerBlocks(Blockly);

const load = (blocks) => {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks } }, ws);
  return ws;
};
const num = (v) => ({ type: "val_number", fields: { VALUE: v } });
const set = (name, value, next) => ({
  type: "name_set",
  fields: { NAME: name },
  inputs: { VALUE: { block: value } },
  ...(next ? { next: { block: next } } : {}),
});
const lineOf = (glsl, text) =>
  glsl
    .trim()
    .split("\n")
    .findIndex((l) => l.includes(text));

describe("source map (lineMap)", () => {
  it("has one entry per line of the trimmed GLSL, and owns each step line and the colour line", () => {
    const ws = load([
      {
        type: "out_final",
        inputs: {
          STEPS: { block: set("size", num(0.3), set("depth", num(2), set("tint", num(3)))) },
          COLOR: {
            block: {
              type: "math_fn1",
              fields: { FN: "sin" },
              inputs: { A: { block: { type: "name_get", fields: { NAME: "size" } } } },
            },
          },
        },
      },
    ]);
    const { glsl, lineMap } = generateProgram(ws);
    expect(lineMap).toHaveLength(glsl.trim().split("\n").length);
    const ids = Object.fromEntries(ws.getBlocksByType("name_set").map((b) => [b.getFieldValue("NAME"), b.id]));
    const final = ws.getBlocksByType("out_final")[0].id;
    expect(lineMap[lineOf(glsl, "wd_size =")]).toBe(ids.size);
    expect(lineMap[lineOf(glsl, "wd_depth =")]).toBe(ids.depth);
    expect(lineMap[lineOf(glsl, "wd_tint =")]).toBe(ids.tint);
    expect(lineMap[lineOf(glsl, "fragColor =")]).toBe(final);
    expect(lineMap[lineOf(glsl, "void mainImage")]).toBeNull();
    expect(lineMap.at(-1)).toBeNull(); // closing brace
    ws.dispose();
  });

  it("shifts by the helper functions that come first, so the numbers still line up", () => {
    const ws = load([
      {
        type: "out_final",
        inputs: {
          STEPS: { block: set("a", num(1)) },
          COLOR: {
            block: { type: "math_op", fields: { OP: "DIV" }, inputs: { A: { block: num(1) }, B: { block: num(2) } } },
          },
        },
      },
    ]);
    const { glsl, lineMap } = generateProgram(ws);
    expect(glsl).toContain("wdDiv");
    expect(lineOf(glsl, "float wdDiv")).toBeGreaterThanOrEqual(0);
    const final = ws.getBlocksByType("out_final")[0].id;
    expect(lineMap[lineOf(glsl, "fragColor =")]).toBe(final);
    expect(lineMap[lineOf(glsl, "float wdDiv")]).toBeNull();
    ws.dispose();
  });

  it("skips a duplicate set that produced no code instead of shifting the lines", () => {
    const ws = load([
      {
        type: "out_final",
        inputs: { STEPS: { block: set("a", num(1), set("a", num(2), set("b", num(3)))) } },
      },
    ]);
    const { glsl, lineMap } = generateProgram(ws);
    const b = ws.getBlocksByType("name_set").find((x) => x.getFieldValue("NAME") === "b");
    expect(lineMap[lineOf(glsl, "wd_b =")]).toBe(b.id);
    expect(glsl.match(/wd_a =/g)).toHaveLength(1);
    ws.dispose();
  });

  it("gives a raw shader every line, relative to the user's own text", () => {
    const ws = load([
      {
        type: "raw_glsl_shader",
        fields: { CODE: "\n\nvoid mainImage(out vec4 c, in vec2 p) {\n  c = vec4(1.0);\n}\n" },
      },
    ]);
    const { glsl, lineMap } = generateProgram(ws);
    const root = ws.getTopBlocks(true)[0].id;
    expect(lineMap).toEqual(
      glsl
        .trim()
        .split("\n")
        .map(() => root)
    );
    expect(lineMap).toHaveLength(3);
    ws.dispose();
  });

  it("has an empty map for the default program (no blocks)", () => {
    const { lineMap, claims, usesAudio } = generateProgram(new Blockly.Workspace());
    expect(lineMap).toEqual([]);
    expect(claims).toEqual([]);
    expect(usesAudio).toBe(false);
  });
});

describe("error to block, end to end", () => {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(buggyProgram("undeclared"), ws);
  const program = generateProgram(ws);
  const raw = ws.getBlocksByType("raw_glsl_expr")[0];

  it("the buggy dev program compiles to code with the bug on the colour line", () => {
    expect(program.glsl).toContain("oops");
    expect(program.claims.map((c) => c.blockId)).toEqual([raw.id]);
  });

  it("an undeclared-identifier error on that line points at the raw block nested inside fill, add and final", () => {
    const line = lineOf(program.glsl, "oops") + 1;
    const d = diagnoseCompileError(`ERROR: line ${line}: 'oops' : undeclared identifier`, program, (id) =>
      describeBlock(ws.getBlockById(id))
    );
    expect(d.blockId).toBe(raw.id);
    expect(d.friendly).toContain("“oops”");
    expect(d.friendly).toContain("code you typed");
  });

  it("an error on a step line points at that set block, named by what it sets", () => {
    const depth = ws.getBlocksByType("name_set").find((b) => b.getFieldValue("NAME") === "depth");
    const line = lineOf(program.glsl, "wd_depth =") + 1;
    const d = diagnoseCompileError(`ERROR: line ${line}: '=' : cannot convert from 'float' to 'vec3'`, program, (id) =>
      describeBlock(ws.getBlockById(id))
    );
    expect(d.blockId).toBe(depth.id);
    expect(d.friendly).toContain("Something in the block “depth” doesn't fit.");
    expect(d.friendly).toContain("Check its sockets.");
  });

  it("the fixed program has no raw bug", () => {
    const fixed = new Blockly.Workspace();
    Blockly.serialization.workspaces.load(buggyProgram("fixed"), fixed);
    expect(generateProgram(fixed).glsl).not.toContain("oops");
    fixed.dispose();
  });
});

describe("describeBlock", () => {
  it("uses the set name, the help name, and flags raw blocks", () => {
    expect(describeBlock({ type: "name_set", getFieldValue: () => " depth " })).toEqual({ name: "depth", raw: false });
    expect(describeBlock({ type: "out_final" })?.name).toMatch(/final/i);
    expect(describeBlock({ type: "raw_glsl_expr" })?.raw).toBe(true);
    expect(describeBlock({ type: "mystery" })).toEqual({ name: "mystery", raw: false });
    expect(describeBlock(null)).toBeNull();
  });
});
