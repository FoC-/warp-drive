import { validateWorkspaceState } from "./validate.js";

export const STORAGE_KEY = "warp-drive:workspace:v1";
/** Refuse to store or load anything larger than this many characters. */
export const MAX_STORED_LENGTH = 1_000_000;

/**
 * Autosave slot in a `Storage`-like object (localStorage by default). Never throws.
 *
 * @param {Pick<Storage, "getItem" | "setItem" | "removeItem">} [storage]
 * @param {string} [key]
 */
export function createStorage(storage = globalThis.localStorage, key = STORAGE_KEY) {
  return {
    /**
     * @param {object} state
     * @returns {{ ok: true } | { ok: false, error: string }}
     */
    save(state) {
      try {
        const text = JSON.stringify(state);
        if (text.length > MAX_STORED_LENGTH) return { ok: false, error: "Workspace too large to autosave" };
        storage.setItem(key, text);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: `Autosave failed: ${err.message}` };
      }
    },

    /**
     * @returns {{ ok: true, state: object, hasRaw: boolean } | { ok: false, error: string } | null}
     *   null when nothing is saved; `ok: false` when the saved data is unusable.
     */
    load() {
      let text;
      try {
        text = storage.getItem(key);
      } catch (err) {
        return { ok: false, error: `Could not read saved work: ${err.message}` };
      }
      if (text === null || text === undefined) return null;
      if (text.length > MAX_STORED_LENGTH) return { ok: false, error: "Saved work is too large" };
      try {
        const state = JSON.parse(text);
        const check = validateWorkspaceState(state);
        return check.ok
          ? { ok: true, state, hasRaw: check.hasRaw }
          : { ok: false, error: `Saved work is not usable: ${check.error}` };
      } catch {
        return { ok: false, error: "Saved work is corrupt" };
      }
    },

    /** Forget the autosave. */
    clear() {
      try {
        storage.removeItem(key);
      } catch {
        // ignore
      }
    },
  };
}
