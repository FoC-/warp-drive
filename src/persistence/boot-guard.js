import { MAX_STORED_LENGTH } from "./storage.js";
import { validateWorkspaceState } from "./validate.js";

export const BOOTING_KEY = "warp-drive:booting:v1";
export const RECOVERY_KEY = "warp-drive:recovery:v1";

/** Name shown for the quarantined program (e.g. in the Examples menu). */
export const RECOVERY_NAME = "Recovered program";

/**
 * "Safe boot": a program that freezes the graphics card (an endless loop in raw GLSL) would
 * freeze the page again on every reload, because the autosave or share link brings it back.
 *
 * Before a program is first run the guard writes a *booting* flag (including the program itself);
 * once it has rendered a few frames the flag is cleared. If the flag is still there at the next
 * start, the last run never got going: the program is moved to a separate recovery slot (never
 * deleted) and the caller loads the starter instead.
 *
 * Storage and clock are injected so this is testable. Never throws.
 *
 * @param {{ storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">, now?: () => number }} [options]
 */
export function createBootGuard({ storage = globalThis.localStorage, now = Date.now } = {}) {
  const read = (key) => {
    try {
      const text = storage.getItem(key);
      if (typeof text !== "string" || text.length > 2 * MAX_STORED_LENGTH + 1000) return null;
      const data = JSON.parse(text);
      return typeof data === "object" && data !== null ? data : null;
    } catch {
      return null;
    }
  };
  const write = (key, data) => {
    try {
      const text = JSON.stringify(data);
      if (text.length > 2 * MAX_STORED_LENGTH + 1000) return false;
      storage.setItem(key, text);
      return true;
    } catch {
      return false;
    }
  };
  const remove = (key) => {
    try {
      storage.removeItem(key);
    } catch {
      // ignore
    }
  };
  const usable = (state) => (validateWorkspaceState(state).ok ? state : null);

  return {
    /**
     * Was the previous run interrupted before its program proved it could draw?
     * Call once at startup, before `arm`.
     * @returns {null | { at: number, state: object | null }} the suspect program (if it was recorded)
     */
    interrupted() {
      let raw;
      try {
        raw = storage.getItem(BOOTING_KEY);
      } catch {
        return null;
      }
      if (raw === null || raw === undefined) return null;
      const data = read(BOOTING_KEY);
      return { at: Number(data?.at) || 0, state: usable(data?.state) };
    },

    /**
     * Mark that `state` is about to run for the first time. Call before compiling it.
     * @param {object} state the program that is about to run
     */
    arm(state) {
      const ok = write(BOOTING_KEY, { at: now(), state });
      // Too big to record alongside? Still record that a boot is in progress.
      if (!ok) write(BOOTING_KEY, { at: now() });
    },

    /** The program rendered fine: clear the flag. */
    disarm() {
      remove(BOOTING_KEY);
    },

    /**
     * Move a program into the recovery slot (replacing any older recovery).
     * @param {object | null} suspect program that did not start
     * @param {object | null} [previous] the autosave it replaced, so a good older save is not lost
     */
    quarantine(suspect, previous = null) {
      write(RECOVERY_KEY, { at: now(), suspect: usable(suspect), previous: usable(previous) });
    },

    /** @returns {null | { at: number, suspect: object | null, previous: object | null }} */
    recovery() {
      const data = read(RECOVERY_KEY);
      if (!data) return null;
      const result = { at: Number(data.at) || 0, suspect: usable(data.suspect), previous: usable(data.previous) };
      return result.suspect || result.previous ? result : null;
    },

    /** Forget the recovery slot. */
    clearRecovery() {
      remove(RECOVERY_KEY);
    },
  };
}
