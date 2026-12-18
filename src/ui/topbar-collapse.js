/** Number of collapse levels above 0 (see the `.topbar[data-collapse]` rules in styles.css). */
export const MAX_LEVEL = 4;

/**
 * The lowest collapse level at which the top bar fits.
 * @param {(level: number) => boolean} fits applies `level` and reports whether nothing overflows
 * @param {number} [min] lowest level allowed (phones start in the menu level)
 * @param {number} [max]
 * @returns {number} the first level that fits, or `max` when none does
 */
export function pickLevel(fits, min = 0, max = MAX_LEVEL) {
  for (let level = min; level < max; level += 1) if (fits(level)) return level;
  return max;
}

/**
 * Keep the top bar inside the window at every width: on each size change, try levels from "everything
 * with labels" up to "secondary actions in the ⋯ menu" and keep the first one that does not overflow.
 * On phones (`phoneQuery`) the menu level is used straight away and the Examples picker moves into the menu.
 *
 * @param {object} els
 * @param {HTMLElement} els.topbar
 * @param {HTMLElement} els.toolbar
 * @param {HTMLElement} els.overflow the menu container (`#toolbar-overflow`)
 * @param {HTMLElement | null} els.examples the Examples picker (`.select-wrap`), which is visible on desktop
 * @param {MediaQueryList | null} [els.phoneQuery]
 * @param {(level: number) => void} [els.onLevel] called when the level changes
 * @returns {{ update: () => void, level: () => number, dispose: () => void }}
 */
export function createTopbarCollapse({ topbar, toolbar, overflow, examples, phoneQuery = null, onLevel = () => {} }) {
  let current = -1;
  const overflows = () => topbar.scrollWidth > topbar.clientWidth + 1 || toolbar.scrollWidth > toolbar.clientWidth + 1;

  function place(inMenu) {
    if (!examples) return;
    if (inMenu) overflow.prepend(examples);
    else if (examples.parentElement !== toolbar) toolbar.insertBefore(examples, overflow);
  }

  function update() {
    const phone = Boolean(phoneQuery?.matches);
    place(phone);
    const level = pickLevel(
      (candidate) => {
        topbar.dataset.collapse = String(candidate);
        return !overflows();
      },
      phone ? MAX_LEVEL : 0
    );
    topbar.dataset.collapse = String(level);
    if (level !== current) {
      current = level;
      onLevel(level);
    }
  }

  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
  observer?.observe(topbar);
  observer?.observe(toolbar);
  phoneQuery?.addEventListener?.("change", update);
  // Web fonts change the text widths once loaded.
  globalThis.document?.fonts?.ready?.then(update);
  update();

  return {
    update,
    level: () => current,
    dispose() {
      observer?.disconnect();
      phoneQuery?.removeEventListener?.("change", update);
    },
  };
}
