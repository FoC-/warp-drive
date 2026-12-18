import { listen } from "./dom.js";

/**
 * A dismissible message banner for things the user should notice (more prominent than the status line).
 * Expected markup: an element containing `[data-notice-text]` and a `[data-notice-close]` button.
 *
 * @param {HTMLElement} element
 * @returns {{
 *   show: (message: string, options?: { label?: string, onDismiss?: () => void }) => void,
 *   hide: () => void,
 *   dispose: () => void
 * }} `label` renames the button; `onDismiss` runs when the user presses it.
 */
export function createNotice(element) {
  const text = element.querySelector("[data-notice-text]");
  const close = element.querySelector("[data-notice-close]");
  let onDismiss = null;
  const hide = () => {
    element.hidden = true;
    onDismiss = null;
  };
  const off = listen(close, "click", () => {
    const callback = onDismiss;
    hide();
    callback?.();
  });
  return {
    show(message, options = {}) {
      text.textContent = message;
      close.textContent = options.label ?? "OK";
      onDismiss = options.onDismiss ?? null;
      element.hidden = false;
    },
    hide,
    dispose: off,
  };
}
