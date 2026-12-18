import { ROOT_BLOCK_TYPES } from "../blocks/index.js";

export const EXTRA_FINAL_WARNING = "Only the first Final color is used";

/** Per workspace: ids of the blocks that currently show a warning, so stale ones can be cleared. */
const shown = new WeakMap();

/**
 * Make the warning icons on the blocks match the latest generation:
 *  - every `final color` except the first (the one the generator uses) gets a warning;
 *  - blocks the generator complained about (`diagnostics`: block id -> message) get that message;
 *  - blocks that were warned earlier but are fine now are cleared.
 *
 * @param {{ getTopBlocks: (ordered: boolean) => any[], getBlockById: (id: string) => any }} workspace
 * @param {Map<string, string>} [diagnostics]
 */
export function updateWarnings(workspace, diagnostics = new Map()) {
  /** @type {Map<string, string>} */
  const wanted = new Map(diagnostics);
  workspace
    .getTopBlocks(true)
    .filter((b) => ROOT_BLOCK_TYPES.includes(b.type))
    .slice(1)
    .forEach((block) => wanted.set(block.id, EXTRA_FINAL_WARNING));

  const before = shown.get(workspace) ?? new Set();
  for (const id of before) {
    if (!wanted.has(id)) workspace.getBlockById(id)?.setWarningText(null);
  }
  for (const [id, text] of wanted) workspace.getBlockById(id)?.setWarningText(text);
  shown.set(workspace, new Set(wanted.keys()));
}
