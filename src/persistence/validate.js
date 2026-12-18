/** Most blocks (shadows included) a loaded program may contain. */
export const MAX_BLOCKS = 2000;
/** Deepest nesting of value inputs a loaded program may have. */
export const MAX_DEPTH = 64;

/** Block types that carry raw, unchecked GLSL (see src/blocks/advanced.js). */
const RAW_PREFIX = "raw_glsl_";

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Walk a serialized state without recursion (hostile data cannot overflow the stack).
 * @param {unknown[]} roots top-level block objects
 * @returns {{ blocks: number, depth: number, hasRaw: boolean }}
 */
function measure(roots) {
  let blocks = 0;
  let depth = 0;
  let hasRaw = false;
  /** @type {{ block: any, depth: number }[]} */
  const stack = roots.map((block) => ({ block, depth: 1 }));
  while (stack.length > 0) {
    const { block, depth: d } = /** @type {any} */ (stack.pop());
    if (!isObject(block)) continue;
    blocks++;
    if (d > depth) depth = d;
    if (typeof block.type === "string" && block.type.startsWith(RAW_PREFIX)) hasRaw = true;
    // Early exit: no need to keep counting once a limit is blown.
    if (blocks > MAX_BLOCKS || depth > MAX_DEPTH) break;
    if (isObject(block.inputs)) {
      for (const input of Object.values(block.inputs)) {
        if (!isObject(input)) continue;
        if (input.block) stack.push({ block: input.block, depth: d + 1 });
        if (input.shadow) stack.push({ block: input.shadow, depth: d + 1 });
      }
    }
    if (isObject(block.next)) {
      // A `next` chain is a stack of statements: same depth, but each one counts as a block.
      if (block.next.block) stack.push({ block: block.next.block, depth: d });
      if (block.next.shadow) stack.push({ block: block.next.shadow, depth: d });
    }
  }
  return { blocks, depth, hasRaw };
}

/**
 * Check a Blockly workspace state (`Blockly.serialization` format) before handing it to Blockly:
 * shape, number of blocks and nesting depth. Real block-type validation happens when Blockly loads it.
 * @param {unknown} state
 * @returns {{ ok: true, hasRaw: boolean } | { ok: false, error: string }}
 */
export function validateWorkspaceState(state) {
  if (!isObject(state) || !isObject(state.blocks) || !Array.isArray(state.blocks.blocks)) {
    return { ok: false, error: "Not a valid workspace" };
  }
  const { blocks, depth, hasRaw } = measure(state.blocks.blocks);
  if (blocks > MAX_BLOCKS) return { ok: false, error: `Too many blocks (limit ${MAX_BLOCKS})` };
  if (depth > MAX_DEPTH) return { ok: false, error: `Blocks are nested too deeply (limit ${MAX_DEPTH})` };
  return { ok: true, hasRaw };
}

/**
 * @param {unknown} state
 * @returns {boolean} true if `validateWorkspaceState` accepts it
 */
export function isWorkspaceState(state) {
  return validateWorkspaceState(state).ok;
}

/**
 * Does this (already validated) state contain raw GLSL blocks, i.e. code that is passed to the
 * graphics card as-is and could freeze it?
 * @param {unknown} state
 * @returns {boolean}
 */
export function containsRawGlsl(state) {
  const result = validateWorkspaceState(state);
  return result.ok && result.hasRaw;
}
