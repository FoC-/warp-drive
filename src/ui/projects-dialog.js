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
 * It also remembers the "current project": the one opened or saved last. "Save" writes the blocks over it,
 * "Save as…" makes a new one (and it becomes the current one), and loading something else (see
 * `clearCurrent`) detaches it so a stray Save can't overwrite a project with unrelated blocks.
 *
 * Expected markup: a `<dialog>` with `[data-projects-close]`, `[data-projects-save-as]`, `[data-projects-save]`,
 * `[data-projects-import]`, `[data-projects-file]` (file input), `[data-projects-current]`,
 * `[data-projects-message]`, `[data-projects-list]` and `[data-projects-empty]`.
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
 * @param {(current: { id: string, name: string } | null) => void} [options.onCurrentChange] the current project changed
 * @returns {{
 *   show: () => void, hide: () => void, refresh: () => void, dispose: () => void,
 *   current: () => { id: string, name: string } | null,
 *   setCurrent: (id: string | null) => boolean,
 *   clearCurrent: () => void,
 *   save: () => Promise<boolean>,
 *   saveAs: () => Promise<boolean>
 * }}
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
    onCurrentChange = () => {},
  }
) {
  const $ = (selector) => /** @type {HTMLElement} */ (dialog.querySelector(selector));
  const list = $("[data-projects-list]");
  const empty = $("[data-projects-empty]");
  const message = $("[data-projects-message]");
  const currentLine = $("[data-projects-current]");
  const overwriteButton = $("[data-projects-save]");
  /** @type {{ id: string, name: string } | null} */
  let current = null;
  const file = /** @type {HTMLInputElement} */ ($("[data-projects-file]"));
  let generation = 0;
  let disposed = false;

  const tell = (text, isError = false) => {
    message.textContent = text;
    message.dataset.state = isError ? "error" : "ok";
  };

  function setCurrentProject(project) {
    const next = project ? { id: project.id, name: project.name } : null;
    if (next?.id === current?.id && next?.name === current?.name) return;
    current = next;
    showCurrent();
    onCurrentChange(current);
  }

  function showCurrent() {
    currentLine.textContent = current ? `Working on: “${current.name}”` : "Not saved as a project yet.";
    currentLine.dataset.state = current ? "on" : "off";
    overwriteButton.disabled = !current;
    overwriteButton.title = current
      ? `Save your blocks over “${current.name}”`
      : "Open a project, or use “Save as…” first";
  }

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
    // The current project may have been deleted (or renamed) in another tab.
    if (current) {
      const mine = result.projects.find((p) => p.id === current?.id);
      setCurrentProject(mine ?? null);
    }
  }

  function open(id) {
    const found = store.get(id);
    if (!found.ok) return tell(found.error, true);
    if (found.project.hasRaw && !confirmRaw()) return;
    if (!onOpen(found.project)) return tell("That project couldn't be opened. It may be damaged.", true);
    setCurrentProject(found.project);
    hide();
    say(`Opened “${found.project.name}”`);
  }

  /** "Save as…": a new project with a name the person picks. @returns {Promise<boolean>} saved */
  async function saveAs() {
    const name = await prompt.askName({
      title: "Save as…",
      label: "Give your project a name",
      value: current ? `${current.name} 2` : "My project",
      confirmLabel: "Save",
    });
    if (name === null) return false;
    const saved = store.saveAs(name, getState());
    if (!saved.ok) {
      tell(saved.error, true);
      say(saved.error);
      return false;
    }
    setCurrentProject(saved.project);
    refresh();
    tell(`Saved “${saved.project.name}”.`);
    say(`Saved “${saved.project.name}” 💾`);
    return true;
  }

  /** "Save": overwrite the current project (or fall back to "Save as…" when there is none). @returns {Promise<boolean>} */
  async function save() {
    if (!current) return saveAs();
    const done = store.update(current.id, getState());
    if (!done.ok) {
      tell(done.error, true);
      say(done.error);
      return false;
    }
    refresh();
    tell(`Saved “${done.project.name}”.`);
    say(`Saved “${done.project.name}” 💾`);
    return true;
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
    if (current?.id === done.project.id) setCurrentProject(done.project);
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
    if (current?.id === info.id) setCurrentProject(null);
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
    listen($("[data-projects-save-as]"), "click", saveAs),
    listen(overwriteButton, "click", save),
    listen($("[data-projects-import]"), "click", () => file.click()),
    listen(file, "change", importFile),
  ];

  function show() {
    tell("");
    refresh();
    openDialog(dialog);
    $("[data-projects-save-as]").focus();
  }
  function hide() {
    generation++;
    closeDialog(dialog);
  }

  showCurrent();

  return {
    show,
    hide,
    refresh,
    current: () => current,
    /** Make a saved project the current one (e.g. after a reload). @returns {boolean} false if it is gone */
    setCurrent(id) {
      if (!id) {
        setCurrentProject(null);
        return true;
      }
      const found = store.get(id);
      if (!found.ok) return false;
      setCurrentProject(found.project);
      return true;
    },
    /** The blocks on screen are no longer that project (New, an example, a challenge …). */
    clearCurrent: () => setCurrentProject(null),
    save,
    saveAs,
    dispose() {
      disposed = true;
      offs.forEach((off) => off());
    },
  };
}
