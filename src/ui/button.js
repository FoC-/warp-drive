import { listen } from "./dom.js";

/**
 * Wire a button to a handler (sync or async). Errors in the handler are passed to `onError`.
 * @param {HTMLButtonElement} button
 * @param {() => void | Promise<void>} handler
 * @param {(error: Error) => void} [onError]
 * @returns {{ dispose: () => void }}
 */
export function bindButton(button, handler, onError = console.error) {
  const off = listen(button, "click", async () => {
    try {
      await handler();
    } catch (err) {
      onError(err);
    }
  });
  return { dispose: off };
}
