import "../fields/code-text.js";
import { VEC3 } from "../glsl/types.js";
import { categoryStyleOf, STYLE, typed } from "./def.js";

/** Marker type for a block that is a complete shader. */
export const SHADER = "Shader";

export const RAW_EXPR_DEFAULT = "vec3(fragCoord / iResolution.xy, 0.5 + 0.5 * sin(iTime))";

export const RAW_SHADER_DEFAULT = `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord * 2.0 - iResolution.xy) / iResolution.y;
  float wave = 0.5 + 0.5 * sin(length(p) * 10.0 - iTime * 3.0);
  fragColor = vec4(wave, 0.3, 1.0 - wave, 1.0);
}`;

const SAFE_FALLBACK = "vec3(0.0)";

/** True if every "(" has a matching ")" and no ")" comes first. */
function parenthesesBalanced(text) {
  let depth = 0;
  for (const ch of text) {
    if (ch === "(") depth++;
    else if (ch === ")" && --depth < 0) return false;
  }
  return depth === 0;
}

/**
 * Turn a one-line GLSL expression typed by the user into something safe to embed in
 * parentheses: drop comments (a `//` would swallow the closing paren, a `/*` the rest of the
 * program), newlines, and characters that could break out of an expression (`;`, braces, `#`).
 * Unbalanced parentheses fall back to `vec3(0.0)`. (A raw *shader* block is not cleaned at all.)
 * @param {string} text
 * @returns {string}
 */
export function cleanExpression(text) {
  const cleaned = String(text ?? "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\*[\s\S]*$/, " ") // unterminated block comment
    .replace(/\/\/.*$/gm, "")
    .replace(/[;{}#]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned === "" || !parenthesesBalanced(cleaned) ? SAFE_FALLBACK : cleaned;
}

/**
 * Escape hatches for pasting Shadertoy code. Errors in these blocks are
 * reported in the status strip (with line numbers relative to the user's code) and the block is highlighted.
 * Raw code may also read `iAudio` (vec4: loudness, bass, middle, treble) like the sound blocks do, and `iPrev` (the
 * previous frame, a sampler2D) and `iTimeDelta` like the trail blocks do.
 * @type {import("./def.js").BlockModule}
 */
export const advanced = {
  definitions: [
    {
      type: "raw_glsl_expr",
      message0: "GLSL vec3 %1",
      args0: [{ type: "field_input", name: "EXPR", text: RAW_EXPR_DEFAULT }],
      output: VEC3,
      style: STYLE.advanced,
      tooltip:
        "Advanced: a GLSL expression that gives a vec3. You can use fragCoord, iTime, iResolution and iMouse. Comments, semicolons and braces are removed. Raw code goes to the graphics card as typed.",
    },
    {
      type: "raw_glsl_shader",
      message0: "raw shader %1",
      args0: [{ type: "field_code_text", name: "CODE", text: RAW_SHADER_DEFAULT }],
      style: STYLE.advanced,
      tooltip:
        "ADVANCED, CAN FREEZE YOUR COMPUTER: a whole Shadertoy mainImage function, sent to the graphics card exactly as typed. A mistake such as an endless loop can freeze this page or your screen. Replaces the other blocks as the program (like Final color).",
    },
  ],
  generators: {
    raw_glsl_expr: (block, ctx) => {
      const text = cleanExpression(block.getFieldValue("EXPR"));
      ctx.claim(block, text);
      if (/\biAudio\b/.test(text)) ctx.useUniform("iAudio");
      if (/\biPrev\b/.test(text)) ctx.useUniform("iPrev"); // the previous frame (trails): needs the feedback renderer
      return typed(`(${text})`, VEC3);
    },
    raw_glsl_shader: (block) => ({ code: String(block.getFieldValue("CODE") ?? ""), type: SHADER }),
  },
  category: {
    kind: "category",
    name: "Advanced",
    categorystyle: categoryStyleOf(STYLE.advanced),
    contents: [
      { kind: "block", type: "raw_glsl_expr" },
      { kind: "block", type: "raw_glsl_shader" },
    ],
  },
};
