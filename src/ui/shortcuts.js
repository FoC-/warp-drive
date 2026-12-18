import { listen } from "./dom.js";

/**
 * Keyboard shortcuts that only apply while the canvas has focus (so typing in the editor or in a
 * text box never triggers them, and there are no clashes with browser shortcuts):
 *   Space  play / pause        R  randomize        F  fullscreen
 * Anything with Ctrl, Alt or Meta is left alone.
 *
 * @param {HTMLElement} canvas Needs `tabindex` so it can take focus.
 * @param {{ togglePause: () => void, randomize: () => void, fullscreen?: () => void }} actions
 * @returns {{ dispose: () => void }}
 */
export function createCanvasShortcuts(canvas, { togglePause, randomize, fullscreen }) {
  const off = listen(canvas, "keydown", (event) => {
    const e = /** @type {KeyboardEvent} */ (event);
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    const key = e.key.toLowerCase();
    if (e.key === " " || e.code === "Space") {
      e.preventDefault(); // do not scroll the page
      togglePause();
    } else if (key === "r") {
      e.preventDefault();
      randomize();
    } else if (key === "f" && fullscreen) {
      e.preventDefault();
      fullscreen();
    }
  });
  return { dispose: off };
}
