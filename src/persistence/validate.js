/**
 * Cheap structural check of a Blockly workspace state (`Blockly.serialization` format)
 * before handing it to Blockly. Real block-type validation happens when Blockly loads it.
 * @param {unknown} state
 * @returns {boolean}
 */
export function isWorkspaceState(state) {
  if (typeof state !== "object" || state === null) return false;
  const blocks = /** @type {any} */ (state).blocks;
  return typeof blocks === "object" && blocks !== null && Array.isArray(blocks.blocks);
}
