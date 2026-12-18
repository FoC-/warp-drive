import { CodegenContext } from "../glsl/codegen.js";
import { SHADER } from "../blocks/advanced.js";
import { ROOT_BLOCK_TYPES, collectGenerators, modules } from "../blocks/index.js";

/** Used when the workspace has no `final color` block yet. */
export const DEFAULT_MAIN_IMAGE = `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  fragColor = vec4(uv, 0.5 + 0.5 * sin(iTime), 1.0);
}`;

/**
 * Generate Shadertoy-style GLSL (`mainImage` plus any helper functions it
 * needs) from a workspace. Deterministic; only the first `final color` block
 * (top-most, left-most) is used (a `final color` or a `raw shader` block).
 *
 * @param {{ getTopBlocks: (ordered: boolean) => any[] }} workspace Blockly workspace (or anything shaped like one)
 * @param {import("../blocks/def.js").BlockModule[]} [mods]
 * @returns {string}
 */
export function generateGlsl(workspace, mods = modules) {
  const root = workspace.getTopBlocks(true).find((b) => ROOT_BLOCK_TYPES.includes(b.type));
  if (!root) return DEFAULT_MAIN_IMAGE;

  const ctx = new CodegenContext(collectGenerators(mods));
  const result = ctx.evalBlock(root);
  // A raw shader is a complete program: pass it through untouched so error line numbers match.
  if (result.type === SHADER) return result.code;
  const statement = result.code;
  const helpers = ctx.helperSource();
  return `${helpers ? `${helpers}\n\n` : ""}void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  ${statement}
}`;
}
