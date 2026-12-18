import { listen } from "./dom.js";

/**
 * Pause / Play button for the renderer.
 * @param {HTMLButtonElement} button
 * @param {{ pause: () => void, resume: () => void, paused: boolean }} renderer
 * @returns {{ dispose: () => void }}
 */
export function createPlaybackButton(button, renderer) {
  const sync = () => {
    button.textContent = renderer.paused ? "Play" : "Pause";
    button.setAttribute("aria-pressed", String(renderer.paused));
  };
  sync();
  const off = listen(button, "click", () => {
    if (renderer.paused) renderer.resume();
    else renderer.pause();
    sync();
  });
  return { dispose: off };
}
