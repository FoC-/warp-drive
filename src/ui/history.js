import { listen } from "./dom.js";

/**
 * Undo / Redo buttons (Ctrl+Z / Ctrl+Y also work inside the editor).
 * @param {{ undo: HTMLButtonElement, redo: HTMLButtonElement }} buttons
 * @param {{ undo: (redo: boolean) => void }} workspace
 * @param {() => void} [afterChange] Called right after each undo/redo. Blockly reports changes
 *   through timers, which browsers throttle in background tabs; refreshing here keeps the
 *   code, canvas and status in step with the blocks immediately.
 * @returns {{ dispose: () => void }}
 */
export function createHistoryButtons({ undo, redo }, workspace, afterChange = () => {}) {
  const step = (isRedo) => () => {
    workspace.undo(isRedo);
    afterChange();
  };
  const offs = [listen(undo, "click", step(false)), listen(redo, "click", step(true))];
  return { dispose: () => offs.forEach((off) => off()) };
}
