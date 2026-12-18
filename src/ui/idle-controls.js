import { listen } from "./dom.js";

/** How long the pointer must be still over the canvas before its buttons fade out. */
export const IDLE_MS = 2500;

/**
 * Fades out the canvas buttons when the pointer has been idle over the canvas. They stay reachable:
 * keyboard focus, touch and any pointer movement bring them back, and they never hide while paused
 * or while one of them has focus. The "idle" state is the `data-idle` attribute on `wrap`.
 *
 * @param {HTMLElement} wrap the canvas container
 * @param {{ idleMs?: number }} [options]
 * @returns {{ wake: () => void, dispose: () => void }}
 */
export function createIdleControls(wrap, { idleMs = IDLE_MS } = {}) {
  let timer = 0;
  const sleep = () => {
    if (wrap.matches(":focus-within") || !wrap.matches(":hover")) return; // only idle *while hovering the canvas*
    wrap.dataset.idle = "true";
  };
  const wake = () => {
    delete wrap.dataset.idle;
    clearTimeout(timer);
    timer = setTimeout(sleep, idleMs);
  };
  const offs = [
    listen(wrap, "pointermove", wake),
    listen(wrap, "pointerdown", wake),
    listen(wrap, "focusin", wake),
    listen(wrap, "pointerleave", () => {
      clearTimeout(timer);
      delete wrap.dataset.idle;
    }),
  ];
  return {
    wake,
    dispose() {
      clearTimeout(timer);
      offs.forEach((off) => off());
    },
  };
}
