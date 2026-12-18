import { h, listen } from "./dom.js";

/**
 * Which checklist items a workspace event completes. Pure, so it can be tested without Blockly.
 * Randomize edits fields too, so events from its own undo group are ignored here.
 *
 * @param {{ type: string, isUiEvent?: boolean, recordUndo?: boolean, group?: string, element?: string, name?: string, blockId?: string }} event
 * @param {(id: string) => ({ type: string } | null | undefined)} getBlock
 * @returns {string[]}
 */
export function idsForEvent(event, getBlock) {
  if (event.isUiEvent || event.recordUndo === false) return []; // undo/redo replays are not "doing" something
  if (String(event.group ?? "").startsWith("randomize-")) return [];
  if (event.type === "create") return ["block"];
  if (event.type === "change" && event.element === "field" && event.blockId) {
    const type = getBlock(event.blockId)?.type;
    if (event.name === "COLOUR") return ["colour"];
    if (type === "val_number") return ["number"];
  }
  return [];
}

/**
 * A small dismissible "first flight" checklist. Items are ticked by `complete(id)`; the state is kept
 * in `flags` so it survives reloads. When everything is ticked a light CSS burst plays.
 *
 * Expected markup in `root`: `[data-checklist-list]`, `[data-checklist-close]`, `[data-checklist-toggle]`
 * (expands the list; it starts collapsed so it never covers the blocks) and `[data-checklist-count]`.
 *
 * @param {HTMLElement} root
 * @param {object} options
 * @param {{ id: string, label: string }[]} options.items
 * @param {{ get: (key: string, fallback?: any) => any, set: (key: string, value: any) => void }} options.flags
 * @param {string} options.key
 * @returns {{ complete: (id: string) => void, done: () => string[], dispose: () => void }}
 */
export function createChecklist(root, { items, flags, key }) {
  const list = /** @type {HTMLElement} */ (root.querySelector("[data-checklist-list]"));
  const close = /** @type {HTMLElement} */ (root.querySelector("[data-checklist-close]"));
  const toggle = /** @type {HTMLElement} */ (root.querySelector("[data-checklist-toggle]"));
  const setExpanded = (on) => {
    root.toggleAttribute("data-collapsed", !on);
    toggle.setAttribute("aria-expanded", String(on));
  };
  setExpanded(false);
  const saved = flags.get(key, { done: [], dismissed: false });
  const done = new Set(Array.isArray(saved.done) ? saved.done.filter((id) => items.some((i) => i.id === id)) : []);
  let timer = 0;

  const save = (dismissed = saved.dismissed) => flags.set(key, { done: [...done], dismissed });
  const rows = new Map(
    items.map((item) => [
      item.id,
      h("li", { "data-id": item.id }, h("span", { class: "check", "aria-hidden": "true" }), item.label),
    ])
  );
  list.replaceChildren(...rows.values());

  const sync = () => {
    for (const [id, row] of rows) {
      const on = done.has(id);
      row.classList.toggle("done", on);
      row.setAttribute("aria-label", `${items.find((i) => i.id === id)?.label}${on ? " (done)" : ""}`);
    }
    root.dataset.progress = `${done.size}/${items.length}`;
    root.querySelector("[data-checklist-count]")?.replaceChildren(`${done.size}/${items.length}`);
  };
  sync();
  root.hidden = Boolean(saved.dismissed);

  const celebrate = () => {
    setExpanded(true);
    root.classList.add("celebrate");
    root.querySelector("[data-checklist-title]")?.replaceChildren("All done, captain! 🎉");
    clearTimeout(timer);
    timer = setTimeout(() => root.classList.remove("celebrate"), 2600);
  };

  const offs = [
    listen(toggle, "click", () => setExpanded(root.hasAttribute("data-collapsed"))),
    listen(close, "click", () => {
      root.hidden = true;
      save(true);
    }),
  ];

  return {
    complete(id) {
      if (!rows.has(id) || done.has(id)) return;
      done.add(id);
      sync();
      save();
      if (done.size === items.length) celebrate();
    },
    done: () => [...done],
    dispose() {
      clearTimeout(timer);
      offs.forEach((off) => off());
    },
  };
}
