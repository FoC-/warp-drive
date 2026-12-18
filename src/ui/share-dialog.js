import { copyText } from "./clipboard.js";
import { listen } from "./dom.js";

/**
 * Small modal that shows a share link in a read-only box with a Copy button. Used when the
 * browser would not let us copy the link automatically.
 *
 * Expected markup: a `<dialog>` containing `[data-share-url]` (textarea), `[data-share-copy]`
 * and `[data-share-close]` buttons.
 *
 * @param {HTMLDialogElement} dialog
 * @returns {{ show: (url: string) => void, hide: () => void, dispose: () => void }}
 */
export function createShareDialog(dialog) {
  const area = /** @type {HTMLTextAreaElement} */ (dialog.querySelector("[data-share-url]"));
  const copy = /** @type {HTMLButtonElement} */ (dialog.querySelector("[data-share-copy]"));
  const close = /** @type {HTMLButtonElement} */ (dialog.querySelector("[data-share-close]"));
  let timer = 0;

  const hide = () => {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  };

  const offs = [
    listen(close, "click", hide),
    listen(area, "focus", () => area.select()),
    listen(copy, "click", async () => {
      area.select();
      const label = copy.dataset.label ?? copy.textContent;
      copy.dataset.label = label;
      copy.textContent = (await copyText(area.value)) ? "Copied!" : "Press Ctrl+C to copy";
      clearTimeout(timer);
      timer = setTimeout(() => (copy.textContent = label), 1500);
    }),
  ];

  return {
    show(url) {
      area.value = url;
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute("open", ""); // very old browsers: plain (non-modal) dialog
      }
      area.focus();
      area.select();
    },
    hide,
    dispose() {
      clearTimeout(timer);
      offs.forEach((off) => off());
    },
  };
}
