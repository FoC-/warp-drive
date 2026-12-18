// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { DEFAULT_MAIN_IMAGE, generateGlsl, generateProgram } from "./generator.js";
import { modules, registerBlocks } from "../blocks/index.js";
import { examples } from "../examples/index.js";
import { hexToVec3 } from "../blocks/color.js";

registerBlocks(Blockly);

/** Build a headless workspace from serialized blocks. */
function workspaceFrom(blocks) {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks } }, ws);
  return ws;
}
const num = (v) => ({ type: "val_number", fields: { VALUE: v } });
const final = (COLOR) => ({ type: "out_final", inputs: COLOR ? { COLOR: { block: COLOR } } : {} });
const body = (ws) => generateGlsl(ws).replace(/\s+/g, " ");

describe("generateGlsl", () => {
  it("falls back to the default shader without a final block", () => {
    expect(generateGlsl(workspaceFrom([num(1)]))).toBe(DEFAULT_MAIN_IMAGE);
  });

  it("empty final color renders opaque black", () => {
    expect(body(workspaceFrom([final()]))).toContain("fragColor = vec4(vec3(0.0), 1.0);");
  });

  it("promotes a float to a grey color", () => {
    expect(body(workspaceFrom([final(num(0.5))]))).toContain("fragColor = vec4(vec3(0.5), 1.0);");
  });

  it("gives vec3 alpha 1 and passes vec4 through", () => {
    const v3 = { type: "val_vec3", inputs: { X: { block: num(1) } } };
    expect(body(workspaceFrom([final(v3)]))).toContain("fragColor = vec4(vec3(1.0, 0.0, 0.0), 1.0);");
    const v4 = { type: "val_vec4", inputs: { W: { block: num(0.5) } } };
    expect(body(workspaceFrom([final(v4)]))).toContain("fragColor = vec4(0.0, 0.0, 0.0, 0.5);");
  });

  it("builds nested expressions: sin(time) -> color", () => {
    const sin = { type: "math_fn1", fields: { FN: "sin" }, inputs: { A: { block: { type: "in_time" } } } };
    expect(body(workspaceFrom([final(sin)]))).toContain("fragColor = vec4(vec3(sin(iTime)), 1.0);");
  });

  it("unifies mixed types in arithmetic (float * vec2)", () => {
    const mul = {
      type: "math_op",
      fields: { OP: "MUL" },
      inputs: { A: { block: num(2) }, B: { block: { type: "in_uv" } } },
    };
    const out = body(workspaceFrom([final(mul)]));
    expect(out).toContain("(vec2(2.0) * ((fragCoord * 2.0 - iResolution.xy) / iResolution.y))");
  });

  it("guards division and only emits helpers that are used", () => {
    const div = {
      type: "math_op",
      fields: { OP: "DIV" },
      inputs: { A: { block: num(1) }, B: { block: num(0) } },
    };
    const out = generateGlsl(workspaceFrom([final(div)]));
    expect(out).toContain("wdDiv(1.0, 0.0)");
    expect(out).toContain("float wdDiv(float a, float b)");
    expect(out).not.toContain("wdHsv");
  });

  it("is deterministic", () => {
    const blocks = [final({ type: "color_palette", inputs: { T: { block: { type: "in_time" } } } })];
    expect(generateGlsl(workspaceFrom(blocks))).toBe(generateGlsl(workspaceFrom(blocks)));
  });

  it("generates clean code for every bundled example", () => {
    expect(examples.length).toBeGreaterThanOrEqual(3);
    for (const ex of examples) {
      const ws = new Blockly.Workspace();
      Blockly.serialization.workspaces.load(ex.workspace, ws);
      const code = generateGlsl(ws);
      expect(code, ex.id).toContain("void mainImage");
      expect(code, ex.id).not.toMatch(/undefined|NaN|\[object/);
      expect(code, ex.id).not.toBe(DEFAULT_MAIN_IMAGE);
    }
  });

  it("bundled examples have no block warnings, and the mouse ones use the mouse", () => {
    for (const ex of examples) {
      const ws = new Blockly.Workspace();
      Blockly.serialization.workspaces.load(ex.workspace, ws);
      expect([...generateProgram(ws).diagnostics.values()], ex.id).toEqual([]);
      if (/mouse|drag/i.test(ex.name)) expect(generateGlsl(ws), ex.id).toContain("iMouse");
    }
  });

  it("every block can be created headless with all of its declared fields", () => {
    // Regression: field_colour used to be silently dropped (it is a plugin in Blockly 13),
    // which made colour blocks read as black.
    const ws = new Blockly.Workspace();
    for (const def of modules.flatMap((m) => m.definitions)) {
      const block = ws.newBlock(def.type);
      const declared = (def.args0 ?? []).filter((a) => a.name && !a.type.startsWith("input_"));
      for (const arg of declared) expect(block.getField(arg.name), `${def.type}.${arg.name}`).not.toBeNull();
    }
  });

  it("rings example: colour pickers become real colours (regression: was black)", () => {
    const rings = examples.find((e) => e.id === "rings");
    const ws = new Blockly.Workspace();
    Blockly.serialization.workspaces.load(rings.workspace, ws);
    expect(body(ws)).toBe(
      "void mainImage(out vec4 fragColor, in vec2 fragCoord) { fragColor = vec4(mix(vec3(0.106, 0.059, 0.361), vec3(1.0, 0.702, 0.278), vec3(((sin(((length(((fragCoord * 2.0 - iResolution.xy) / iResolution.y)) * 20.0) - (iTime * 3.0))) * 0.5) + 0.5))), 1.0); }"
    );
  });
});

describe("hexToVec3", () => {
  it("converts hex to 0..1 floats", () => {
    expect(hexToVec3("#ff0000")).toBe("vec3(1.0, 0.0, 0.0)");
    expect(hexToVec3("#808080")).toBe("vec3(0.502, 0.502, 0.502)");
  });
  it("falls back to black", () => expect(hexToVec3("nope")).toBe("vec3(0.0, 0.0, 0.0)"));
});
