import { blocks as blockHelp } from "../help/content.js";

/** CSS class put on the SVG of the block a compile error points at (see styles.css: red pulsing outline). */
export const ERROR_CLASS = "wd-error-block";

/**
 * What to call a block in a message: a `set` block by the name it sets, everything else by its help name.
 * @param {{ type: string, getFieldValue?: (name: string) => any } | null | undefined} block
 * @returns {{ name: string, raw: boolean } | null}
 */
export function describeBlock(block) {
  if (!block) return null;
  const raw = block.type === "raw_glsl_expr" || block.type === "raw_glsl_shader";
  const given = block.type === "name_set" ? String(block.getFieldValue?.("NAME") ?? "").trim() : "";
  return { name: given || blockHelp[block.type]?.name || block.type, raw };
}

/**
 * Marks the block a compile error comes from: selects it, gives it a red pulsing outline and scrolls it into
 * view. At most one block is marked at a time; `clear()` (called when the program compiles again) removes it.
 * Works with a Blockly workspace or anything shaped like one, and never throws.
 *
 * @returns {{
 *   show: (workspace: any, blockId: string) => boolean,
 *   clear: () => void,
 *   readonly current: string | null
 * }}
 */
export function createErrorHighlight() {
  /** @type {{ workspace: any, id: string } | null} */
  let shown = null;

  const remove = () => {
    if (!shown) return;
    const { workspace, id } = shown;
    shown = null;
    try {
      const block = workspace.getBlockById?.(id);
      block?.getSvgRoot?.()?.classList.remove(ERROR_CLASS);
      block?.unselect?.();
    } catch {
      // the block or the whole editor is already gone
    }
  };

  return {
    show(workspace, blockId) {
      const same = shown?.id === blockId && shown.workspace === workspace;
      if (!same) remove();
      try {
        const block = workspace.getBlockById?.(blockId);
        if (!block) {
          remove();
          return false;
        }
        block.getSvgRoot?.()?.classList.add(ERROR_CLASS);
        if (!same) {
          // Scroll only when the blame moves to a new block, not on every keystroke while fixing it.
          block.select?.();
          workspace.centerOnBlock?.(blockId, true);
        }
        shown = { workspace, id: blockId };
        return true;
      } catch (err) {
        console.warn("Could not highlight the block:", err);
        return false;
      }
    },
    clear: remove,
    get current() {
      return shown?.id ?? null;
    },
  };
}
