// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { generateGlsl } from "../blockly/generator.js";
import { registerBlocks } from "./index.js";
import { RAW_SHADER_DEFAULT, cleanExpression } from "./advanced.js";
import { summarize } from "../fields/code-text.js";
import { normalizeHex } from "../fields/colour-picker.js";
import { sliderRange } from "../fields/slider-number.js";

registerBlocks(Blockly);

function gen(blocks) {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks } }, ws);
  return generateGlsl(ws);
}

describe("raw GLSL blocks", () => {
  it("an expression block embeds in parentheses as a vec3", () => {
    const out = gen([
      {
        type: "out_final",
        inputs: { COLOR: { block: { type: "raw_glsl_expr", fields: { EXPR: "vec3(1.0, 0.5, 0.0)" } } } },
      },
    ]);
    expect(out).toContain("fragColor = vec4((vec3(1.0, 0.5, 0.0)), 1.0);");
  });

  it("cleans comments, newlines and empty expressions", () => {
    expect(cleanExpression("vec3(1.0) // hi")).toBe("vec3(1.0)");
    expect(cleanExpression("a +\n b")).toBe("a + b");
    expect(cleanExpression("   ")).toBe("vec3(0.0)");
  });

  it("strips block comments and break-out characters from expressions", () => {
    expect(cleanExpression("vec3(1.0) /* hi */ * 2.0")).toBe("vec3(1.0) * 2.0");
    expect(cleanExpression("vec3(1.0) /* never closed")).toBe("vec3(1.0)");
    expect(cleanExpression("vec3(1.0); while(true){}")).toBe("vec3(1.0) while(true)");
    expect(cleanExpression("#define X 1 vec3(1.0)")).toBe("define X 1 vec3(1.0)");
    // Unbalanced parentheses could close the generated code's own parenthesis.
    expect(cleanExpression("vec3(1.0)) + (vec3(2.0)")).toBe("vec3(0.0)");
    expect(cleanExpression("vec3(1.0")).toBe("vec3(0.0)");
  });

  it("warns about the risk in the raw block tooltips", () => {
    const ws = new Blockly.Workspace();
    const tip = ws.newBlock("raw_glsl_shader").tooltip;
    expect(String(typeof tip === "function" ? tip() : tip)).toMatch(/FREEZE/);
    ws.dispose();
  });

  it("a raw shader block is passed through verbatim (so error lines match)", () => {
    const code = "void mainImage(out vec4 c, in vec2 p) {\n  c = vec4(1.0);\n}";
    expect(gen([{ type: "raw_glsl_shader", fields: { CODE: code } }])).toBe(code);
  });

  it("the default snippet defines mainImage", () => {
    expect(RAW_SHADER_DEFAULT).toContain("void mainImage(out vec4 fragColor, in vec2 fragCoord)");
  });
});

describe("field helpers", () => {
  it("sliderRange widens to a power of ten and honours limits", () => {
    expect(sliderRange(0.5)).toEqual({ lo: -1, hi: 1 });
    expect(sliderRange(3)).toEqual({ lo: -10, hi: 10 });
    expect(sliderRange(60)).toEqual({ lo: -1000, hi: 1000 });
    expect(sliderRange(3, 0, 5)).toEqual({ lo: 0, hi: 5 });
  });

  it("normalizeHex accepts #rgb and #rrggbb only", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("#1B0F5C")).toBe("#1b0f5c");
    for (const bad of ["red", "#12", "#gggggg", null, 5]) expect(normalizeHex(bad)).toBeNull();
  });

  it("summarize shows one short line", () => {
    expect(summarize("void main() {\n}")).toBe("void main() {…");
    expect(summarize("short")).toBe("short");
  });
});
