/**
 * A small message that appears for a moment (e.g. "Photo saved") and then goes away by itself.
 * Expected markup: an element with `role="status"`, initially `hidden`.
 *
 * @param {HTMLElement} element
 * @param {{ durationMs?: number }} [options]
 * @returns {{ show: (message: string, options?: { error?: boolean }) => void, hide: () => void, dispose: () => void }}
 */
export function createToast(element, { durationMs = 3500 } = {}) {
  let timer = 0;
  const hide = () => {
    clearTimeout(timer);
    element.hidden = true;
  };
  return {
    show(message, { error = false } = {}) {
      clearTimeout(timer);
      element.textContent = message;
      element.dataset.state = error ? "error" : "ok";
      element.hidden = false;
      timer = setTimeout(hide, error ? durationMs * 2 : durationMs);
    },
    hide,
    dispose: hide,
  };
}
