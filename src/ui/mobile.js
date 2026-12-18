import { listen } from "./dom.js";

/** The three screens of the phone layout. */
export const VIEWS = ["blocks", "preview", "code"];

/**
 * Phone layout helpers: the bottom tab bar (Blocks | Preview | Code) and the toolbar's overflow menu.
 * The layout itself is CSS (`body[data-view]`, `.topbar[data-menu]`); this only flips attributes.
 *
 * Expected markup: `tabs` contains buttons with `data-view`; `more` is the "⋯" button and `topbar`
 * the header whose `data-menu` it toggles.
 *
 * @param {object} els
 * @param {HTMLElement} els.tabs
 * @param {HTMLButtonElement} els.more
 * @param {HTMLElement} els.topbar
 * @param {(view: string) => void} [els.onView] called with the new view (e.g. to open the code panel)
 * @returns {{ setView: (view: string) => void, closeMenu: () => void, dispose: () => void }}
 */
export function createMobileNav({ tabs, more, topbar, onView = () => {} }) {
  const buttons = [...tabs.querySelectorAll("button[data-view]")];
  const setView = (view) => {
    if (!VIEWS.includes(view)) return;
    document.body.dataset.view = view;
    for (const b of buttons) b.setAttribute("aria-selected", String(b.dataset.view === view));
    onView(view);
  };
  const setMenu = (open) => {
    if (open) topbar.dataset.menu = "open";
    else delete topbar.dataset.menu;
    more.setAttribute("aria-expanded", String(open));
  };
  const offs = [
    ...buttons.map((b) => listen(b, "click", () => setView(b.dataset.view ?? "blocks"))),
    listen(more, "click", () => setMenu(topbar.dataset.menu !== "open")),
    // Choosing something inside the open menu closes it.
    listen(topbar, "click", (e) => {
      const target = /** @type {HTMLElement} */ (e.target);
      if (topbar.dataset.menu === "open" && target.closest("#toolbar-overflow button, #toolbar-overflow select"))
        setMenu(false);
    }),
  ];
  setView("blocks");
  return { setView, closeMenu: () => setMenu(false), dispose: () => offs.forEach((off) => off()) };
}
