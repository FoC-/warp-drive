import "../fields/code-text.js";
import { VEC3 } from "../glsl/types.js";
import { COLOUR, typed } from "./def.js";

/** Marker type for a block that is a complete shader. */
export const SHADER = "Shader";

export const RAW_EXPR_DEFAULT = "0.5 + 0.5 * cos(iTime + fragCoord.xyx / iResolution.xyx + vec3(0.0, 2.0, 4.0))";

export const RAW_SHADER_DEFAULT = `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec3 col = 0.5 + 0.5 * cos(iTime + uv.xyx + vec3(0.0, 2.0, 4.0));
  fragColor = vec4(col, 1.0);
}`;

/**
 * Turn a one-line GLSL expression typed by the user into something safe to embed in
 * parentheses: drop // comments (they would swallow the closing paren) and newlines.
 * @param {string} text
 * @returns {string}
 */
export function cleanExpression(text) {
  const cleaned = String(text ?? "")
    .replace(/\/\/.*$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned === "" ? "vec3(0.0)" : cleaned;
}

/**
 * Escape hatches for pasting Shadertoy code. Errors in these blocks are
 * reported in the status strip with line numbers relative to the user's code.
 * @type {import("./def.js").BlockModule}
 */
export const advanced = {
  definitions: [
    {
      type: "raw_glsl_expr",
      message0: "GLSL vec3 %1",
      args0: [{ type: "field_input", name: "EXPR", text: RAW_EXPR_DEFAULT }],
      output: VEC3,
      colour: COLOUR.advanced,
      tooltip: "Advanced: a GLSL expression that gives a vec3. You can use fragCoord, iTime, iResolution and iMouse.",
    },
    {
      type: "raw_glsl_shader",
      message0: "raw shader %1",
      args0: [{ type: "field_code_text", name: "CODE", text: RAW_SHADER_DEFAULT }],
      colour: COLOUR.advanced,
      tooltip:
        "Advanced: a whole Shadertoy mainImage function. Replaces the other blocks as the program (like Final color).",
    },
  ],
  generators: {
    raw_glsl_expr: (block) => typed(`(${cleanExpression(block.getFieldValue("EXPR"))})`, VEC3),
    raw_glsl_shader: (block) => ({ code: String(block.getFieldValue("CODE") ?? ""), type: SHADER }),
  },
  category: {
    kind: "category",
    name: "Advanced",
    colour: COLOUR.advanced,
    contents: [
      { kind: "block", type: "raw_glsl_expr" },
      { kind: "block", type: "raw_glsl_shader" },
    ],
  },
};
