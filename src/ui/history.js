import { listen } from "./dom.js";

/**
 * Undo / Redo buttons (Ctrl+Z / Ctrl+Y also work inside the editor).
 * @param {{ undo: HTMLButtonElement, redo: HTMLButtonElement }} buttons
 * @param {{ undo: (redo: boolean) => void }} workspace
 * @returns {{ dispose: () => void }}
 */
export function createHistoryButtons({ undo, redo }, workspace) {
  const offs = [listen(undo, "click", () => workspace.undo(false)), listen(redo, "click", () => workspace.undo(true))];
  return { dispose: () => offs.forEach((off) => off()) };
}
