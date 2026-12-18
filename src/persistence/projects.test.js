import { describe, expect, it } from "vitest";
import { MAX_NAME_LENGTH, PROJECTS_KEY, cleanName, createProjectStore } from "./projects.js";

const state = (value = 1) => ({
  blocks: {
    languageVersion: 0,
    blocks: [{ type: "out_final", inputs: { COLOR: { block: { type: "val_number", fields: { VALUE: value } } } } }],
  },
});
const rawState = () => ({ blocks: { languageVersion: 0, blocks: [{ type: "raw_glsl_expr" }] } });

function memoryStorage({ quota = Infinity } = {}) {
  const data = new Map();
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem(k, v) {
      if (v.length > quota) throw Object.assign(new Error("full"), { name: "QuotaExceededError" });
      data.set(k, String(v));
    },
    removeItem: (k) => data.delete(k),
  };
}

function make(options = {}) {
  const storage = options.storage ?? memoryStorage();
  let time = 1000;
  let n = 0;
  const store = createProjectStore({
    storage,
    now: () => (time += 10),
    makeId: () => `id${++n}`,
    ...options,
  });
  return { store, storage };
}

describe("cleanName", () => {
  it("trims, collapses spaces, strips control characters and caps the length", () => {
    expect(cleanName("  a   b\n c ")).toBe("a b c");
    expect(cleanName("   ")).toBe("My project");
    expect(cleanName("x".repeat(500))).toHaveLength(MAX_NAME_LENGTH);
  });
});

describe("project store", () => {
  it("saves, lists newest first and reads a project back", () => {
    const { store } = make();
    const a = store.saveAs("First", state(1));
    const b = store.saveAs("Second", state(2));
    expect(a.ok && b.ok).toBe(true);
    const list = store.list();
    expect(list.projects.map((p) => p.name)).toEqual(["Second", "First"]);
    expect(list.projects[0]).not.toHaveProperty("state");
    expect(store.get(a.project.id).project.state).toEqual(state(1));
  });

  it("uses a versioned key", () => {
    const { store, storage } = make();
    store.saveAs("x", state());
    expect([...storage.data.keys()]).toEqual([PROJECTS_KEY]);
    expect(PROJECTS_KEY).toMatch(/:v1$/);
  });

  it("renames (moving it to the top), duplicates and deletes", () => {
    const { store } = make();
    const a = store.saveAs("A", state(1)).project;
    store.saveAs("B", state(2));
    store.rename(a.id, "  Renamed  ");
    expect(store.list().projects.map((p) => p.name)).toEqual(["Renamed", "B"]);
    const copy = store.duplicate(a.id).project;
    expect(copy.name).toBe("Copy of Renamed");
    expect(copy.id).not.toBe(a.id);
    expect(store.get(copy.id).project.state).toEqual(state(1));
    expect(store.remove(a.id)).toEqual({ ok: true });
    expect(store.list().projects).toHaveLength(2);
    expect(store.remove("nope")).toEqual({ ok: true });
    expect(store.rename("nope", "x").ok).toBe(false);
    expect(store.get("nope").ok).toBe(false);
  });

  it("refuses broken or oversized programs", () => {
    const { store } = make({ maxProjectChars: 500 });
    expect(store.saveAs("bad", { nope: 1 }).ok).toBe(false);
    const big = state();
    big.blocks.blocks[0].extra = "x".repeat(600);
    expect(store.saveAs("big", big)).toMatchObject({ ok: false, error: expect.stringMatching(/too big/) });
  });

  it("stops at the project limit with a friendly message", () => {
    const { store } = make({ maxProjects: 2 });
    store.saveAs("1", state());
    store.saveAs("2", state());
    const third = store.saveAs("3", state());
    expect(third).toMatchObject({ ok: false, error: expect.stringMatching(/2 projects/) });
    expect(store.duplicate(store.list().projects[0].id).ok).toBe(false);
  });

  it("turns a full browser storage into a friendly error and keeps what was saved", () => {
    const storage = memoryStorage({ quota: 400 });
    const { store } = make({ storage });
    expect(store.saveAs("fits", state()).ok).toBe(true);
    const full = store.saveAs("second", state());
    expect(full).toMatchObject({ ok: false, error: expect.stringMatching(/no room/) });
    expect(store.list().projects).toHaveLength(1);
  });

  it("enforces the total size cap", () => {
    const { store } = make({ maxTotalChars: 400 });
    expect(store.saveAs("a", state()).ok).toBe(true);
    expect(store.saveAs("b", state())).toMatchObject({ ok: false, error: expect.stringMatching(/too much room/) });
  });

  it("flags raw GLSL programs", () => {
    const { store } = make();
    const saved = store.saveAs("raw", rawState());
    expect(saved.project.hasRaw).toBe(true);
    expect(store.list().projects[0].hasRaw).toBe(true);
    expect(store.get(saved.project.id).project.hasRaw).toBe(true);
  });

  it("sets damaged data aside instead of destroying it", () => {
    const storage = memoryStorage();
    storage.setItem(PROJECTS_KEY, "{not json");
    const { store } = make({ storage });
    expect(store.list()).toEqual({ ok: true, projects: [] });
    expect(storage.getItem(`${PROJECTS_KEY}:damaged`)).toBe("{not json");
    expect(store.saveAs("fresh", state()).ok).toBe(true);
  });

  it("skips malformed entries but keeps the good ones", () => {
    const storage = memoryStorage();
    storage.setItem(
      PROJECTS_KEY,
      JSON.stringify({
        version: 1,
        projects: [null, { id: 1 }, { id: "ok", name: "Good", state: state(), modified: 5 }],
      })
    );
    const { store } = make({ storage });
    expect(store.list().projects.map((p) => p.name)).toEqual(["Good"]);
  });

  it("reports a project whose saved program no longer validates", () => {
    const storage = memoryStorage();
    storage.setItem(
      PROJECTS_KEY,
      JSON.stringify({ version: 1, projects: [{ id: "x", name: "Odd", state: { blocks: { blocks: "no" } } }] })
    );
    expect(make({ storage }).store.get("x").ok).toBe(false);
  });

  it("copes with a storage that throws", () => {
    const broken = {
      getItem() {
        throw new Error("denied");
      },
      setItem() {
        throw new Error("denied");
      },
      removeItem() {},
    };
    const { store } = make({ storage: broken });
    expect(store.list().ok).toBe(false);
    expect(store.saveAs("x", state()).ok).toBe(false);
  });
});

describe("export and import", () => {
  it("round-trips a project through its file", () => {
    const { store } = make();
    const original = store.saveAs("Space cat", state(7)).project;
    const file = store.exportJson(original.id);
    expect(JSON.parse(file.text)).toMatchObject({ app: "warp-drive", kind: "project", name: "Space cat" });
    const { store: other } = make();
    const imported = other.importJson(file.text);
    expect(imported.ok).toBe(true);
    expect(imported.project.name).toBe("Space cat");
    expect(other.get(imported.project.id).project.state).toEqual(state(7));
  });

  it("accepts a bare Blockly workspace, named after the file", () => {
    const { store } = make();
    const imported = store.importJson(JSON.stringify(state(3)), "my-file");
    expect(imported.project.name).toBe("my-file");
  });

  it("rejects things that are not projects", () => {
    const { store } = make();
    for (const text of ["", "nope", "[]", "42", '{"hello":1}', '{"workspace":{"blocks":{"blocks":"x"}}}']) {
      expect(store.importJson(text).ok, text).toBe(false);
    }
    expect(store.importJson("x".repeat(2_000_000)).ok).toBe(false);
    expect(store.list().projects).toHaveLength(0);
  });

  it("runs imports through the same limits as everything else", () => {
    const { store } = make();
    let deep = { type: "val_number" };
    for (let i = 0; i < 100; i++) deep = { type: "math_op", inputs: { A: { block: deep } } };
    const text = JSON.stringify({ workspace: { blocks: { languageVersion: 0, blocks: [deep] } } });
    expect(store.importJson(text)).toMatchObject({ ok: false, error: expect.stringMatching(/nested/) });
  });

  it("marks imported raw GLSL so the app can ask first", () => {
    const { store } = make();
    expect(store.importJson(JSON.stringify(rawState())).project.hasRaw).toBe(true);
  });
});
