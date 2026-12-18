import { listen } from "./dom.js";

/**
 * Fullscreen toggle for an element (the canvas container). Hidden where unsupported.
 * @param {HTMLButtonElement} button
 * @param {HTMLElement} target
 * @returns {{ dispose: () => void }}
 */
export function createFullscreenButton(button, target) {
  if (!document.fullscreenEnabled) {
    button.hidden = true;
    return { dispose() {} };
  }
  const sync = () => {
    const on = document.fullscreenElement === target;
    button.textContent = on ? "🗗" : "⛶";
    button.setAttribute("aria-label", on ? "Exit fullscreen" : "Fullscreen");
    button.title = on ? "Exit fullscreen (F)" : "Fullscreen (F)";
  };
  sync();
  const offs = [
    listen(button, "click", () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else target.requestFullscreen().catch(() => {});
    }),
    listen(document, "fullscreenchange", sync),
  ];
  return { dispose: () => offs.forEach((off) => off()) };
}
