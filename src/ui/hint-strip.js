import { listen } from "./dom.js";

/**
 * The 3-step hint strip ("1 pick a block, 2 snap it in, 3 change a number"). Shown the first time
 * only; it goes away when closed, or as soon as `dismiss()` is called (e.g. on the first edit).
 *
 * @param {HTMLElement} root contains a `[data-hint-close]` button
 * @param {{ get: (key: string, fallback?: any) => any, set: (key: string, value: any) => void }} flags
 * @param {string} key
 * @returns {{ show: () => void, dismiss: () => void, dispose: () => void }}
 */
export function createHintStrip(root, flags, key) {
  const dismiss = () => {
    root.hidden = true;
    flags.set(key, true);
  };
  root.hidden = true;
  const off = listen(/** @type {HTMLElement} */ (root.querySelector("[data-hint-close]")), "click", dismiss);
  return {
    show() {
      if (!flags.get(key, false)) root.hidden = false;
    },
    dismiss,
    dispose: off,
  };
}
