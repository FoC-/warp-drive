import { closeDialog, listen, openDialog } from "./dom.js";

/**
 * An accessible stand-in for `window.prompt` / `window.confirm`: a modal `<dialog>` with a title, an
 * optional text box and Cancel / OK buttons. Focus goes to the box (or the safest button) on open, Esc
 * and Cancel answer "no", Enter in the box answers "yes", and the browser puts focus back where it was.
 *
 * Expected markup: a `<dialog>` with a `<form>` holding `[data-prompt-title]`, `[data-prompt-message]`,
 * `[data-prompt-field]` (wrapper) containing `[data-prompt-label]` and `[data-prompt-input]`,
 * `[data-prompt-cancel]` and `[data-prompt-ok]`.
 *
 * @param {HTMLDialogElement} dialog
 * @returns {{
 *   askName: (options: { title: string, label?: string, value?: string, confirmLabel?: string, maxLength?: number }) => Promise<string | null>,
 *   confirm: (options: { title: string, message?: string, confirmLabel?: string, danger?: boolean }) => Promise<boolean>,
 *   dispose: () => void
 * }}
 */
export function createPromptDialog(dialog) {
  const $ = (selector) => /** @type {HTMLElement} */ (dialog.querySelector(selector));
  const form = /** @type {HTMLFormElement} */ (dialog.querySelector("form"));
  const title = $("[data-prompt-title]");
  const message = $("[data-prompt-message]");
  const field = $("[data-prompt-field]");
  const label = $("[data-prompt-label]");
  const input = /** @type {HTMLInputElement} */ ($("[data-prompt-input]"));
  const cancel = $("[data-prompt-cancel]");
  const ok = $("[data-prompt-ok]");

  /** @type {((answer: string | boolean | null) => void) | null} */
  let settle = null;
  let withInput = false;

  const finish = (answer) => {
    const done = settle;
    settle = null;
    closeDialog(dialog);
    done?.(answer);
  };

  function open({ heading, text = "", askForText, okLabel, danger = false }) {
    settle?.(withInput ? null : false); // a new question replaces an unanswered one
    title.textContent = heading;
    message.textContent = text;
    message.hidden = !text;
    field.hidden = !askForText;
    withInput = askForText;
    ok.textContent = okLabel;
    ok.classList.toggle("btn-danger-solid", danger);
    return new Promise((resolve) => {
      settle = resolve;
      openDialog(dialog);
      // Text box: ready to type. Questions: land on the harmless answer.
      (askForText ? input : cancel).focus();
      if (askForText) input.select();
    });
  }

  const offs = [
    listen(form, "submit", (e) => {
      e.preventDefault();
      finish(withInput ? input.value : true);
    }),
    listen(cancel, "click", () => finish(withInput ? null : false)),
    // Esc closes a modal dialog without any of our buttons.
    listen(dialog, "cancel", (e) => {
      e.preventDefault();
      finish(withInput ? null : false);
    }),
  ];

  return {
    askName({ title: heading, label: text = "Name", value = "", confirmLabel = "Save", maxLength = 60 }) {
      label.textContent = text;
      input.value = value;
      input.maxLength = maxLength;
      return /** @type {Promise<string | null>} */ (open({ heading, askForText: true, okLabel: confirmLabel }));
    },
    confirm({ title: heading, message: text = "", confirmLabel = "OK", danger = false }) {
      return /** @type {Promise<boolean>} */ (
        open({ heading, text, askForText: false, okLabel: confirmLabel, danger })
      );
    },
    dispose() {
      offs.forEach((off) => off());
      settle?.(withInput ? null : false);
      settle = null;
    },
  };
}
