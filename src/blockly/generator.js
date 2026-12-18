import { CodegenContext } from "../glsl/codegen.js";
import { SHADER } from "../blocks/advanced.js";
import { ROOT_BLOCK_TYPES, collectGenerators, modules } from "../blocks/index.js";

/** Used when the workspace has no `final color` block yet. */
export const DEFAULT_MAIN_IMAGE = `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  fragColor = vec4(uv, 0.5 + 0.5 * sin(iTime), 1.0);
}`;

/**
 * @typedef {{ glsl: string, diagnostics: Map<string, string> }} Program
 *   `diagnostics` maps block ids to a problem the user should see on that block.
 */

/**
 * Generate Shadertoy-style GLSL (`mainImage` plus any helper functions it
 * needs) from a workspace, along with any problems found on the way.
 * Deterministic; only the first `final color` block (top-most, left-most) is
 * used (a `final color` or a `raw shader` block).
 *
 * @param {{ getTopBlocks: (ordered: boolean) => any[], getAllBlocks?: (ordered: boolean) => any[] }} workspace
 *   Blockly workspace (or anything shaped like one)
 * @param {import("../blocks/def.js").BlockModule[]} [mods]
 * @returns {Program}
 */
export function generateProgram(workspace, mods = modules) {
  const root = workspace.getTopBlocks(true).find((b) => ROOT_BLOCK_TYPES.includes(b.type));
  if (!root) return { glsl: DEFAULT_MAIN_IMAGE, diagnostics: new Map() };

  const ctx = new CodegenContext(collectGenerators(mods));
  const result = ctx.evalBlock(root);
  warnAboutUnusedSteps(workspace, ctx);
  // A raw shader is a complete program: pass it through untouched so error line numbers match.
  if (result.type === SHADER) return { glsl: result.code, diagnostics: ctx.diagnostics };
  const helpers = ctx.helperSource();
  const glsl = `${helpers ? `${helpers}\n\n` : ""}void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  ${result.code}
}`;
  return { glsl, diagnostics: ctx.diagnostics };
}

/** Convenience wrapper: just the GLSL text. @param {Parameters<typeof generateProgram>[0]} workspace */
export function generateGlsl(workspace, mods = modules) {
  return generateProgram(workspace, mods).glsl;
}

/** A `set` block that is not under the used `final color` does nothing; say so. */
function warnAboutUnusedSteps(workspace, ctx) {
  for (const block of workspace.getAllBlocks?.(false) ?? []) {
    if (block.type === "name_set" && !ctx.visited(block)) {
      ctx.warn(block, "This is not inside Final color, so it is not used.");
    }
  }
}
