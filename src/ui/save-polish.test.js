// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPromptDialog } from "./prompt-dialog.js";
import { createProjectsDialog } from "./projects-dialog.js";
import { createProjectStore } from "../persistence/projects.js";

beforeEach(() => {
  document.body.innerHTML = "";
});
afterEach(() => vi.restoreAllMocks());

const tick = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
const state = (v) => ({
  blocks: {
    languageVersion: 0,
    blocks: [{ type: "out_final", inputs: { COLOR: { block: { type: "val_number", fields: { VALUE: v } } } } }],
  },
});
const memoryStorage = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
};

function make() {
  document.body.innerHTML = `<dialog id="d">
    <button data-projects-close></button><button data-projects-save-as></button><button data-projects-save disabled></button>
    <button data-projects-import></button><input data-projects-file type="file"><p data-projects-current></p>
    <p data-projects-message></p><ul data-projects-list></ul><p data-projects-empty hidden></p></dialog>
    <dialog id="p"><form><h2 data-prompt-title></h2><p data-prompt-message></p><label data-prompt-field><span data-prompt-label></span>
    <input data-prompt-input></label><button type="button" data-prompt-cancel></button><button type="submit" data-prompt-ok></button></form></dialog>`;
  const store = createProjectStore({ storage: memoryStorage() });
  let current = state(1);
  const said = [];
  const changes = [];
  const api = createProjectsDialog(document.getElementById("d"), {
    store,
    prompt: createPromptDialog(document.getElementById("p")),
    getState: () => current,
    onOpen: () => true,
    download: () => {},
    say: (m) => said.push(m),
    onCurrentChange: (c) => changes.push(c),
  });
  const $ = (s) => document.getElementById("d").querySelector(s);
  const answer = async (text) => {
    await tick();
    const p = document.getElementById("p");
    p.querySelector("input").value = text;
    p.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));
    await tick();
  };
  return { store, api, $, answer, said, changes, setState: (s) => (current = s) };
}

describe("project store update", () => {
  it("replaces the program, keeps name and creation date, bumps the modified time", () => {
    let t = 100;
    const store = createProjectStore({ storage: memoryStorage(), now: () => (t += 1), makeId: () => "a" });
    const saved = store.saveAs("Mine", state(1));
    const done = store.update("a", state(2));
    expect(done.ok).toBe(true);
    expect(done.project.name).toBe("Mine");
    expect(done.project.created).toBe(saved.project.created);
    expect(done.project.modified).toBeGreaterThan(saved.project.modified);
    expect(store.get("a").project.state).toEqual(state(2));
    expect(store.list().projects).toHaveLength(1);
  });

  it("explains when the project is gone or the program is no good", () => {
    const store = createProjectStore({ storage: memoryStorage(), makeId: () => "a" });
    expect(store.update("nope", state(1)).ok).toBe(false);
    store.saveAs("Mine", state(1));
    expect(store.update("a", { nonsense: true }).ok).toBe(false);
    expect(store.get("a").project.state).toEqual(state(1));
  });
});

describe("current project in the dialog", () => {
  it("starts with nothing to overwrite", () => {
    const { api, $ } = make();
    expect(api.current()).toBeNull();
    expect($("[data-projects-save]").disabled).toBe(true);
    expect($("[data-projects-current]").textContent).toMatch(/Not saved/);
  });

  it("Save as… makes the new project the current one, and Save then overwrites it", async () => {
    const { api, $, answer, store, said, changes, setState } = make();
    api.show();
    $("[data-projects-save-as]").click();
    await answer("Space cat");
    expect(api.current().name).toBe("Space cat");
    expect(changes.at(-1).name).toBe("Space cat");
    expect($("[data-projects-save]").disabled).toBe(false);
    expect($("[data-projects-current]").textContent).toContain("Space cat");

    setState(state(7));
    $("[data-projects-save]").click();
    await tick();
    const projects = store.list().projects;
    expect(projects).toHaveLength(1);
    expect(store.get(projects[0].id).project.state).toEqual(state(7));
    expect(said.at(-1)).toMatch(/Saved “Space cat”/);
  });

  it("save() without a current project falls back to Save as…", async () => {
    const { api, answer, store } = make();
    const saving = api.save();
    await answer("First");
    expect(await saving).toBe(true);
    expect(store.list().projects.map((p) => p.name)).toEqual(["First"]);
    expect(api.current().name).toBe("First");
  });

  it("opening a project makes it current; clearCurrent (New, examples) detaches it", () => {
    const { api, store, $, changes } = make();
    store.saveAs("A", state(1));
    api.show();
    $(".project-open").click();
    expect(api.current().name).toBe("A");
    api.clearCurrent();
    expect(api.current()).toBeNull();
    expect(changes.at(-1)).toBeNull();
    expect($("[data-projects-save]").disabled).toBe(true);
  });

  it("forgets the current project when it is deleted, and follows a rename", async () => {
    const { api, store, $, answer } = make();
    store.saveAs("A", state(1));
    api.show();
    $(".project-open").click();
    api.show();
    $("[aria-label='Rename “A”']").click();
    await answer("B");
    expect(api.current().name).toBe("B");
    $("[aria-label='Delete “B”']").click();
    await tick();
    document
      .getElementById("p")
      .querySelector("form")
      .dispatchEvent(new Event("submit", { cancelable: true }));
    await tick();
    expect(api.current()).toBeNull();
  });

  it("setCurrent restores a project by id after a reload, and says false for a missing one", () => {
    const { api, store } = make();
    const { project } = store.saveAs("A", state(1));
    expect(api.setCurrent(project.id)).toBe(true);
    expect(api.current().id).toBe(project.id);
    expect(api.setCurrent("gone")).toBe(false);
    expect(api.setCurrent(null)).toBe(true);
    expect(api.current()).toBeNull();
  });
});
