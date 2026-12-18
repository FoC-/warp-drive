import { ROOT_BLOCK_TYPES } from "../blocks/index.js";

export const EXTRA_FINAL_WARNING = "Only the first Final color is used";

/**
 * Put a warning on every `final color` block except the first one (the one the
 * generator actually uses, chosen with the same ordering), and clear stale warnings.
 *
 * @param {{ getTopBlocks: (ordered: boolean) => any[] }} workspace
 */
export function updateFinalColorWarnings(workspace) {
  const finals = workspace.getTopBlocks(true).filter((b) => ROOT_BLOCK_TYPES.includes(b.type));
  finals.forEach((block, index) => {
    block.setWarningText(index === 0 ? null : EXTRA_FINAL_WARNING);
  });
}
