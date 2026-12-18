import { validateWorkspaceState } from "./validate.js";

/** Versioned: a new format gets a new key, so old data is never misread. */
export const PROJECTS_KEY = "warp-drive:projects:v1";
/** Most projects a person can keep. */
export const MAX_PROJECTS = 50;
/** Longest saved program, as JSON characters (the autosave allows more; a project is a "named" save). */
export const MAX_PROJECT_CHARS = 200_000;
/** All projects together must stay below this, well under the usual 5 MB browser limit. */
export const MAX_TOTAL_CHARS = 2_000_000;
/** Biggest file Import will even try to read. */
export const MAX_IMPORT_CHARS = 1_000_000;
export const MAX_NAME_LENGTH = 60;
export const DEFAULT_NAME = "My project";
/** Marker inside exported `.json` files. */
export const EXPORT_APP = "warp-drive";

/**
 * @typedef {{ id: string, name: string, created: number, modified: number, hasRaw: boolean, state: object }} Project
 * @typedef {Omit<Project, "state">} ProjectInfo
 * @typedef {{ ok: false, error: string }} Failure
 */

/** Trim, collapse spaces, cap the length, never empty. @param {unknown} name @param {string} [fallback] */
export function cleanName(name, fallback = DEFAULT_NAME) {
  const text = String(name ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME_LENGTH)
    .trim();
  return text || fallback;
}

const isQuotaError = (err) =>
  err?.name === "QuotaExceededError" || err?.name === "NS_ERROR_DOM_QUOTA_REACHED" || err?.code === 22;

function newId() {
  const random = globalThis.crypto?.randomUUID?.();
  return random ?? `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Named local saves ("My projects"), all kept as one JSON document under one key of a Storage-like
 * object. Every call re-reads the storage, so several tabs stay consistent. Nothing here throws:
 * failures come back as `{ ok: false, error }` with a friendly message.
 *
 * @param {object} [options]
 * @param {Pick<Storage, "getItem" | "setItem" | "removeItem">} [options.storage]
 * @param {string} [options.key]
 * @param {() => number} [options.now] clock, for tests
 * @param {() => string} [options.makeId] id source, for tests
 * @param {number} [options.maxProjects]
 * @param {number} [options.maxProjectChars]
 * @param {number} [options.maxTotalChars]
 */
export function createProjectStore({
  storage = globalThis.localStorage,
  key = PROJECTS_KEY,
  now = Date.now,
  makeId = newId,
  maxProjects = MAX_PROJECTS,
  maxProjectChars = MAX_PROJECT_CHARS,
  maxTotalChars = MAX_TOTAL_CHARS,
} = {}) {
  /** @returns {{ ok: true, projects: Project[] } | Failure} */
  function read() {
    let text;
    try {
      text = storage.getItem(key);
    } catch (err) {
      return { ok: false, error: `Your projects could not be read (${err.message}).` };
    }
    if (text === null || text === undefined) return { ok: true, projects: [] };
    try {
      const data = JSON.parse(text);
      if (data?.version !== 1 || !Array.isArray(data.projects)) throw new Error("unknown format");
      const projects = data.projects.filter(
        (p) => p && typeof p.id === "string" && typeof p.name === "string" && p.state && typeof p.state === "object"
      );
      return {
        ok: true,
        projects: projects.map((p) => ({
          id: p.id,
          name: cleanName(p.name),
          created: Number(p.created) || 0,
          modified: Number(p.modified) || 0,
          hasRaw: p.hasRaw === true,
          state: p.state,
        })),
      };
    } catch {
      // Keep the unreadable text next to the new data instead of silently destroying it.
      try {
        storage.setItem(`${key}:damaged`, text);
        storage.removeItem(key);
      } catch {
        return { ok: false, error: "Your saved projects look damaged and could not be set aside." };
      }
      return { ok: true, projects: [] };
    }
  }

  /** @param {Project[]} projects @returns {{ ok: true } | Failure} */
  function write(projects) {
    const text = JSON.stringify({ version: 1, projects });
    if (text.length > maxTotalChars) {
      return { ok: false, error: "Your projects are taking up too much room. Delete a few and try again." };
    }
    try {
      storage.setItem(key, text);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: isQuotaError(err)
          ? "This browser has no room left to save projects. Delete some projects (or export them first) and try again."
          : `Your project could not be saved (${err.message}).`,
      };
    }
  }

  /** @param {object} state @returns {{ ok: true, hasRaw: boolean } | Failure} */
  function check(state) {
    const result = validateWorkspaceState(state);
    if (!result.ok) return { ok: false, error: `That program can't be used: ${result.error}.` };
    if (JSON.stringify(state).length > maxProjectChars) {
      return { ok: false, error: "That program is too big to keep as a project." };
    }
    return { ok: true, hasRaw: result.hasRaw };
  }

  /** Add a new project made from `state`. */
  function add(name, state, fallbackName) {
    const valid = check(state);
    if (!valid.ok) return valid;
    const all = read();
    if (!all.ok) return all;
    if (all.projects.length >= maxProjects) {
      return { ok: false, error: `You already have ${maxProjects} projects. Delete one to make room.` };
    }
    const time = now();
    const project = {
      id: makeId(),
      name: cleanName(name, fallbackName),
      created: time,
      modified: time,
      hasRaw: valid.hasRaw,
      state,
    };
    const saved = write([...all.projects, project]);
    return saved.ok ? { ok: true, project } : saved;
  }

  /** Apply a change to one project and save. */
  function change(id, edit) {
    const all = read();
    if (!all.ok) return all;
    const found = all.projects.find((p) => p.id === id);
    if (!found) return { ok: false, error: "That project is gone (maybe you deleted it in another tab)." };
    const updated = edit(found);
    if (!updated.ok) return updated;
    const saved = write(all.projects.map((p) => (p.id === id ? updated.project : p)));
    return saved.ok ? { ok: true, project: updated.project } : saved;
  }

  /** @param {string} id @returns {{ ok: true, project: Project } | Failure} the program is re-checked on the way out */
  function get(id) {
    const all = read();
    if (!all.ok) return all;
    const project = all.projects.find((p) => p.id === id);
    if (!project) return { ok: false, error: "That project is gone (maybe you deleted it in another tab)." };
    const valid = validateWorkspaceState(project.state);
    if (!valid.ok) return { ok: false, error: `That project can't be opened: ${valid.error}.` };
    return { ok: true, project: { ...project, hasRaw: valid.hasRaw } };
  }

  return {
    /** @returns {{ ok: true, projects: ProjectInfo[] } | Failure} newest change first (no program data) */
    list() {
      const all = read();
      if (!all.ok) return all;
      const projects = all.projects
        .map(({ state: _state, ...info }) => info)
        .sort((a, b) => b.modified - a.modified || a.name.localeCompare(b.name));
      return { ok: true, projects };
    },

    get,

    /** "Save as…": keep `state` as a new project. @param {string} name @param {object} state */
    saveAs: (name, state) => add(name, state),

    /**
     * "Save": replace the program of an existing project (name and creation date stay), e.g. after more work.
     * @param {string} id @param {object} state
     */
    update: (id, state) =>
      change(id, (p) => {
        const valid = check(state);
        if (!valid.ok) return valid;
        return { ok: true, project: { ...p, state, hasRaw: valid.hasRaw, modified: now() } };
      }),

    /** @param {string} id @param {string} name */
    rename: (id, name) =>
      change(id, (p) => ({ ok: true, project: { ...p, name: cleanName(name, p.name), modified: now() } })),

    /** A copy named "Copy of …". @param {string} id */
    duplicate(id) {
      const found = get(id);
      if (!found.ok) return found;
      return add(cleanName(`Copy of ${found.project.name}`), found.project.state);
    },

    /** @param {string} id */
    remove(id) {
      const all = read();
      if (!all.ok) return all;
      const projects = all.projects.filter((p) => p.id !== id);
      if (projects.length === all.projects.length) return { ok: true }; // already gone
      return write(projects);
    },

    /**
     * The text of a downloadable `.json` file for one project.
     * @param {string} id
     * @returns {{ ok: true, text: string, name: string } | Failure}
     */
    exportJson(id) {
      const found = get(id);
      if (!found.ok) return found;
      const { name, state } = found.project;
      return {
        ok: true,
        name,
        text: JSON.stringify({ app: EXPORT_APP, kind: "project", version: 1, name, workspace: state }, null, 2),
      };
    },

    /**
     * Read the text of an exported project file (or a bare Blockly workspace) and keep it as a new project.
     * @param {string} text
     * @param {string} [fallbackName] used when the file has no name (e.g. its file name)
     * @returns {{ ok: true, project: Project } | Failure}
     */
    importJson(text, fallbackName = "Imported project") {
      if (typeof text !== "string" || text.length > MAX_IMPORT_CHARS) {
        return { ok: false, error: "That file is too big to be a Warp Drive project." };
      }
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        return { ok: false, error: "That file isn't a Warp Drive project (it isn't valid JSON)." };
      }
      const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
      const state = isObject(data) && isObject(data.workspace) ? data.workspace : data;
      if (!isObject(state) || !isObject(state.blocks)) {
        return { ok: false, error: "That file isn't a Warp Drive project." };
      }
      const name = isObject(data) && typeof data.name === "string" ? data.name : fallbackName;
      return add(name, state, fallbackName);
    },
  };
}
