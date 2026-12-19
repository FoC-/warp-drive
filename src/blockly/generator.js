import { CodegenContext } from "../glsl/codegen.js";
import { SHADER } from "../blocks/advanced.js";
import { ROOT_BLOCK_TYPES, collectGenerators, modules } from "../blocks/index.js";

const AUDIO_UNIFORM = /\biAudio\b/;
const PREV_UNIFORM = /\biPrev\b/;

/** Used when the workspace has no `final color` block yet. */
export const DEFAULT_MAIN_IMAGE = `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  fragColor = vec4(uv, 0.5 + 0.5 * sin(iTime), 1.0);
}`;

/**
 * @typedef {object} Program
 * @property {string} glsl the `mainImage` code (plus helpers)
 * @property {Map<string, string>} diagnostics block id -> a problem the user should see on that block
 * @property {(string | null)[]} lineMap source map: entry `i` is the id of the block that wrote line `i + 1` of
 *   `glsl.trim()` (the text the graphics card sees), or null for lines no block owns (helpers, braces).
 *   A raw shader block owns every line, and its line numbers are the user's own.
 * @property {{ blockId: string, text: string }[]} claims pieces of GLSL typed by the user inside a block
 *   (e.g. a raw expression), to point an error at the right block when a line has several
 * @property {boolean} usesAudio the program reads `iAudio` (sound blocks, or a raw shader that mentions it)
 * @property {boolean} usesFeedback the program reads `iPrev`, the previous frame (trail blocks, or raw GLSL that
 *   mentions it): the renderer then draws it through a pair of textures
 */

const EMPTY = Object.freeze({ lineMap: [], claims: [], usesAudio: false, usesFeedback: false });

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
  if (!root) return { glsl: DEFAULT_MAIN_IMAGE, diagnostics: new Map(), ...EMPTY };

  const ctx = new CodegenContext(collectGenerators(mods));
  const result = ctx.evalBlock(root);
  warnAboutUnusedSteps(workspace, ctx);
  // A raw shader is a complete program: pass it through untouched so error line numbers match.
  if (result.type === SHADER) {
    const lineMap = result.code
      .trim()
      .split("\n")
      .map(() => root.id);
    return {
      glsl: result.code,
      diagnostics: ctx.diagnostics,
      lineMap,
      claims: [],
      usesAudio: AUDIO_UNIFORM.test(result.code),
      usesFeedback: PREV_UNIFORM.test(result.code),
    };
  }
  const helpers = ctx.helperSource();
  const prefix = helpers ? `${helpers}\n\n` : "";
  const glsl = `${prefix}void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  ${result.code}
}`;
  const codeLines = result.code.split("\n");
  const owners = result.owners ?? codeLines.map(() => root.id);
  const lineMap = [
    ...Array(prefix.split("\n").length - 1).fill(null), // helper functions
    null, // the "void mainImage(...) {" line
    ...codeLines.map((_, i) => owners[i] ?? null),
    null, // the closing brace
  ];
  return {
    glsl,
    diagnostics: ctx.diagnostics,
    lineMap,
    claims: ctx.claims,
    usesAudio: ctx.uniforms.has("iAudio"),
    usesFeedback: ctx.uniforms.has("iPrev"),
  };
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
