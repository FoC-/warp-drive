/** Length of the "jump to lightspeed" flash (keep in sync with `.lightspeed` in styles.css). */
export const LIGHTSPEED_MS = 450;

/**
 * Plays a short radial flash over the canvas, used when a new example is loaded.
 * Does nothing under "reduce motion".
 * @param {HTMLElement} element the overlay element inside the canvas container
 * @returns {{ play: () => void, dispose: () => void }}
 */
export function createLightspeed(element) {
  let timer = 0;
  return {
    play() {
      if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      element.classList.remove("go");
      void element.offsetWidth; // restart the animation
      element.classList.add("go");
      clearTimeout(timer);
      timer = setTimeout(() => element.classList.remove("go"), LIGHTSPEED_MS + 50);
    },
    dispose: () => clearTimeout(timer),
  };
}
