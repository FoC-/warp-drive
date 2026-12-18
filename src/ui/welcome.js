import { h, listen } from "./dom.js";

/** Hues for the gradient shown while a thumbnail is not ready (or WebGL is missing). */
const FALLBACK_HUES = [190, 300, 45, 150, 330, 260];

/**
 * The "Welcome, pilot!" dialog: a few starter cards (name, live thumbnail, one line). Picking one
 * calls `onPick(example)`. Closing (Skip, Esc, the backdrop) calls `onClose()`.
 *
 * @param {HTMLDialogElement} dialog An empty `<dialog>`; its content is built here.
 * @param {object} options
 * @param {() => { id: string, name: string, blurb: string, example: object }[]} options.cards what to show (read each time it opens)
 * @param {(example: object) => Promise<string | null>} options.thumbnail picture for an example (null: show the gradient)
 * @param {(example: object) => void} options.onPick
 * @param {() => void} [options.onClose]
 * @returns {{ show: () => void, hide: () => void, dispose: () => void }}
 */
export function createWelcomeDialog(dialog, { cards, thumbnail, onPick, onClose = () => {} }) {
  let offs = [];
  let open = false;

  function onDialogClose() {
    if (!open) return;
    open = false;
    onClose();
  }

  const close = () => {
    if (typeof dialog.close === "function" && dialog.open) dialog.close();
    else dialog.removeAttribute("open");
    onDialogClose(); // not every browser / test DOM fires "close" for us; this is idempotent
  };

  const build = () => {
    const grid = h("div", { class: "welcome-grid", role: "list" });
    cards().forEach((card, i) => {
      const thumb = h("div", {
        class: "welcome-thumb",
        style: `--hue: ${FALLBACK_HUES[i % FALLBACK_HUES.length]}`,
        "aria-hidden": "true",
      });
      const button = h(
        "button",
        {
          class: "welcome-card",
          type: "button",
          role: "listitem",
          onclick: () => {
            close();
            onPick(card.example);
          },
        },
        thumb,
        h("span", { class: "welcome-card-name" }, card.name),
        h("span", { class: "welcome-card-blurb" }, card.blurb)
      );
      grid.append(button);
      thumbnail(card.example)
        .then((url) => {
          if (url && thumb.isConnected) thumb.style.backgroundImage = `url("${url}")`;
          thumb.classList.toggle("has-image", Boolean(url));
        })
        .catch(() => {});
    });
    const skip = h(
      "button",
      { class: "btn btn-quiet", type: "button", "data-welcome-skip": "", onclick: close },
      "Skip, I'll explore myself"
    );
    dialog.replaceChildren(
      h("h2", { id: "welcome-title" }, "Welcome, pilot! 🚀"),
      h("p", { class: "welcome-lead" }, "Snap blocks together and watch a shader come alive. Pick a starter to begin:"),
      grid,
      h("div", { class: "dialog-buttons" }, skip)
    );
    dialog.setAttribute("aria-labelledby", "welcome-title");
  };

  offs.push(listen(dialog, "close", onDialogClose));
  // Click on the backdrop (the dialog element itself) closes it.
  offs.push(
    listen(dialog, "click", (e) => {
      if (e.target === dialog) close();
    })
  );

  return {
    show() {
      build();
      open = true;
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
      dialog.querySelector("button")?.focus();
    },
    hide: close,
    dispose() {
      offs.forEach((off) => off());
      offs = [];
    },
  };
}
