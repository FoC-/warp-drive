import { listen } from "./dom.js";
import { nextQuality, qualityLabel } from "../renderer/quality.js";

/**
 * "Quality" button: cycles the render scale (1x -> 0.75x -> 0.5x -> 1x).
 * @param {HTMLButtonElement} button
 * @param {{ quality: number, setQuality: (scale: number) => void }} renderer
 * @returns {{ sync: () => void, dispose: () => void }} call `sync` after the renderer changes quality by itself
 */
export function createQualityButton(button, renderer) {
  const sync = () => {
    const label = qualityLabel(renderer.quality);
    button.textContent = label;
    button.setAttribute("aria-label", `Quality ${label}`);
    button.title = `Picture sharpness ${label}: lower is faster`;
  };
  sync();
  const off = listen(button, "click", () => {
    renderer.setQuality(nextQuality(renderer.quality));
    sync();
  });
  return { sync, dispose: off };
}
