import * as Blockly from "blockly/core";
import { ROOT_BLOCK_TYPES } from "../blocks/index.js";

/** Gap between several recipes added in a row, so they do not hide each other (workspace units). */
const STAGGER = 28;

/** All block types used inside a serialized block tree. @param {object} state @returns {string[]} */
export function blockTypesIn(state) {
  const types = new Set();
  const visit = (b) => {
    if (!b || typeof b !== "object") return;
    types.add(b.type);
    for (const input of Object.values(b.inputs ?? {})) {
      visit(input.block);
      visit(input.shadow);
    }
    visit(b.next?.block);
  };
  visit(state);
  return [...types];
}

/** Top-left of where a new fragment goes: the middle of what the user currently sees. */
function viewCentre(workspace, count) {
  const metrics = workspace.getMetricsManager?.().getViewMetrics(true);
  const x = metrics ? metrics.left + metrics.width / 2 - 120 : 40;
  const y = metrics ? metrics.top + metrics.height / 2 - 60 : 40;
  return { x: x + count * STAGGER, y: y + count * STAGGER };
}

/**
 * Add a recipe's blocks to a workspace without touching what is already there.
 * Everything is one undoable step. If the program has a Final color whose color socket is empty and
 * the fragment fits, it is plugged in; otherwise it is left loose near the middle of the view.
 *
 * @param {Blockly.Workspace} workspace
 * @param {import("../recipes/index.js").Recipe} recipe
 * @returns {{ blocks: Blockly.Block[], attached: boolean }}
 */
export function insertRecipe(workspace, recipe) {
  const blocks = [];
  let attached = false;
  const group = Blockly.Events.getGroup();
  Blockly.Events.setGroup(true);
  try {
    const loose = workspace.getTopBlocks(false).length;
    for (const [i, state] of recipe.blocks.entries()) {
      if (ROOT_BLOCK_TYPES.includes(state.type)) continue; // never add a second Final color
      const { x, y } = viewCentre(workspace, loose + i);
      const block = Blockly.serialization.blocks.append({ ...state, x, y }, workspace, { recordUndo: true });
      blocks.push(block);
      if (i === 0) attached = plugIntoFinal(workspace, block);
    }
    if (blocks[0] && "select" in blocks[0]) /** @type {any} */ (blocks[0]).select();
  } finally {
    Blockly.Events.setGroup(group || false);
  }
  return { blocks, attached };
}

/** Plug `block` into the first Final color if its color socket is empty and the types fit. */
function plugIntoFinal(workspace, block) {
  const final = workspace.getTopBlocks(true).find((b) => b.type === "out_final");
  const input = final?.getInput("COLOR");
  if (!input?.connection || input.connection.targetBlock() || !block.outputConnection) return false;
  if (!workspace.connectionChecker.canConnect(input.connection, block.outputConnection, false)) return false;
  input.connection.connect(block.outputConnection);
  return true;
}
