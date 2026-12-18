import { listen } from "./dom.js";

/**
 * Pause / Play button for the renderer.
 * @param {HTMLButtonElement} button
 * @param {{ pause: () => void, resume: () => void, paused: boolean }} renderer
 * @returns {{ toggle: () => void, sync: () => void, dispose: () => void }}
 */
export function createPlaybackButton(button, renderer) {
  const sync = () => {
    const label = renderer.paused ? "Play" : "Pause";
    button.textContent = renderer.paused ? "▶" : "⏸";
    button.setAttribute("aria-label", label);
    button.title = `${label} (Space)`;
    button.setAttribute("aria-pressed", String(renderer.paused));
  };
  sync();
  const toggle = () => {
    if (renderer.paused) renderer.resume();
    else renderer.pause();
    sync();
  };
  const off = listen(button, "click", toggle);
  return { toggle, sync, dispose: off };
}
