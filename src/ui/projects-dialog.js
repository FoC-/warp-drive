import { closeDialog, h, listen, openDialog } from "./dom.js";
import { safeFileName } from "../capture/download.js";

/** @param {number} time ms @param {number} [now] @returns {string} e.g. "just now", "5 min ago", "yesterday" */
export function formatWhen(time, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 45) return "just now";
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} min ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h ago`;
  const days = Math.round(seconds / 86400);
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(time).toLocaleDateString();
}

/** A pleasant, stable colour pair for a project without a picture. @param {string} id */
export function gradientFor(id) {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = hash % 360;
  return `linear-gradient(135deg, hsl(${hue} 70% 38%), hsl(${(hue + 70) % 360} 80% 24%))`;
}

/**
 * The "My projects" dialog: save the current blocks under a name, then open, rename, copy, export or delete
 * saved projects, or import one from a file. All data work happens in the injected project store.
 *
 * Expected markup: a `<dialog>` with `[data-projects-close]`, `[data-projects-save]`, `[data-projects-import]`,
 * `[data-projects-file]` (file input), `[data-projects-message]`, `[data-projects-list]` and `[data-projects-empty]`.
 *
 * @param {HTMLDialogElement} dialog
 * @param {object} options
 * @param {ReturnType<import("../persistence/projects.js").createProjectStore>} options.store
 * @param {ReturnType<import("./prompt-dialog.js").createPromptDialog>} options.prompt
 * @param {() => object} options.getState the program on screen, to save
 * @param {(project: import("../persistence/projects.js").Project) => boolean} options.onOpen load it; false if it failed
 * @param {(example: { id: string, workspace: object }) => Promise<string | null>} [options.thumbnail]
 * @param {(blob: Blob, filename: string) => void} options.download
 * @param {(message: string) => void} [options.say] short message for the status line
 * @param {() => boolean} [options.confirmRaw] ask before keeping/running a program with raw GLSL
 * @param {() => number} [options.now]
 * @returns {{ show: () => void, hide: () => void, refresh: () => void, dispose: () => void }}
 */
export function createProjectsDialog(
  dialog,
  {
    store,
    prompt,
    getState,
    onOpen,
    thumbnail = async () => null,
    download,
    say = () => {},
    confirmRaw = () => true,
    now = Date.now,
  }
) {
  const $ = (selector) => /** @type {HTMLElement} */ (dialog.querySelector(selector));
  const list = $("[data-projects-list]");
  const empty = $("[data-projects-empty]");
  const message = $("[data-projects-message]");
  const file = /** @type {HTMLInputElement} */ ($("[data-projects-file]"));
  let generation = 0;
  let disposed = false;

  const tell = (text, isError = false) => {
    message.textContent = text;
    message.dataset.state = isError ? "error" : "ok";
  };

  function card(info) {
    const picture = h("div", { class: "project-thumb", "aria-hidden": "true" });
    picture.style.background = gradientFor(info.id);
    if (!info.hasRaw) {
      // Programs with raw GLSL are never run just to make a picture (it could freeze the page).
      const mine = generation;
      const found = store.get(info.id);
      if (found.ok) {
        thumbnail({ id: `${info.id}:${info.modified}`, workspace: found.project.state }).then((url) => {
          if (url && mine === generation && !disposed) {
            picture.style.background = `center / cover url(${url})`;
          }
        });
      }
    }
    const button = (text, label, onclick, extra = "") =>
      h(
        "button",
        {
          type: "button",
          class: `btn btn-quiet project-action ${extra}`.trim(),
          "aria-label": `${label} “${info.name}”`,
          title: label,
          onclick,
        },
        text
      );
    return h(
      "li",
      { class: "project-card", dataset: { id: info.id } },
      h(
        "button",
        {
          type: "button",
          class: "project-open",
          "aria-label": `Open “${info.name}”`,
          title: "Open this project (replaces your blocks)",
          onclick: () => open(info.id),
        },
        picture,
        h("span", { class: "project-name" }, info.name),
        h("span", { class: "project-when" }, `${info.hasRaw ? "⚠ raw code · " : ""}${formatWhen(info.modified, now())}`)
      ),
      h(
        "div",
        { class: "project-actions" },
        button("✏️", "Rename", () => rename(info)),
        button("⧉", "Copy", () => duplicate(info)),
        button("⬇", "Download", () => exportOne(info)),
        button("🗑", "Delete", () => remove(info), "btn-danger")
      )
    );
  }

  function refresh() {
    generation++;
    const result = store.list();
    if (!result.ok) {
      list.replaceChildren();
      empty.hidden = true;
      tell(result.error, true);
      return;
    }
    list.replaceChildren(...result.projects.map(card));
    empty.hidden = result.projects.length > 0;
  }

  function open(id) {
    const found = store.get(id);
    if (!found.ok) return tell(found.error, true);
    if (found.project.hasRaw && !confirmRaw()) return;
    if (!onOpen(found.project)) return tell("That project couldn't be opened. It may be damaged.", true);
    hide();
    say(`Opened “${found.project.name}”`);
  }

  async function saveCurrent() {
    const name = await prompt.askName({
      title: "Save as…",
      label: "Give your project a name",
      value: "My project",
      confirmLabel: "Save",
    });
    if (name === null) return;
    const saved = store.saveAs(name, getState());
    if (!saved.ok) return tell(saved.error, true);
    refresh();
    tell(`Saved “${saved.project.name}”.`);
  }

  async function rename(info) {
    const name = await prompt.askName({
      title: "Rename project",
      label: "New name",
      value: info.name,
      confirmLabel: "Rename",
    });
    if (name === null) return;
    const done = store.rename(info.id, name);
    if (!done.ok) return tell(done.error, true);
    refresh();
    tell(`Renamed to “${done.project.name}”.`);
  }

  function duplicate(info) {
    const done = store.duplicate(info.id);
    if (!done.ok) return tell(done.error, true);
    refresh();
    tell(`Made “${done.project.name}”.`);
  }

  async function remove(info) {
    const sure = await prompt.confirm({
      title: `Delete “${info.name}”?`,
      message: "It will be gone for good. (Download it first if you might want it back.)",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!sure) return;
    const done = store.remove(info.id);
    if (!done.ok) return tell(done.error, true);
    refresh();
    tell(`Deleted “${info.name}”.`);
  }

  function exportOne(info) {
    const done = store.exportJson(info.id);
    if (!done.ok) return tell(done.error, true);
    download(new Blob([done.text], { type: "application/json" }), `${safeFileName(done.name)}.json`);
    tell(`Downloaded “${done.name}”.`);
  }

  async function importFile() {
    const chosen = file.files?.[0];
    file.value = ""; // so choosing the same file again still triggers a change
    if (!chosen) return;
    let text;
    try {
      text = await chosen.text();
    } catch {
      return tell("That file couldn't be read.", true);
    }
    const done = store.importJson(text, chosen.name.replace(/\.json$/i, ""));
    if (!done.ok) return tell(done.error, true);
    if (done.project.hasRaw && !confirmRaw()) {
      store.remove(done.project.id);
      return tell("That project was not imported.");
    }
    refresh();
    tell(`Imported “${done.project.name}”.`);
  }

  const offs = [
    listen($("[data-projects-close]"), "click", hide),
    listen($("[data-projects-save]"), "click", saveCurrent),
    listen($("[data-projects-import]"), "click", () => file.click()),
    listen(file, "change", importFile),
  ];

  function show() {
    tell("");
    refresh();
    openDialog(dialog);
    $("[data-projects-save]").focus();
  }
  function hide() {
    generation++;
    closeDialog(dialog);
  }

  return {
    show,
    hide,
    refresh,
    dispose() {
      disposed = true;
      offs.forEach((off) => off());
    },
  };
}
