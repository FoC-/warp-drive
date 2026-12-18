/** Keys for the small "have I shown this already?" memories. */
export const FLAG_KEYS = Object.freeze({
  welcomed: "warp-drive:welcomed:v1",
  hintsSeen: "warp-drive:hints-seen:v1",
  checklist: "warp-drive:checklist:v1",
  explain: "warp-drive:explain:v1",
  challenges: "warp-drive:challenges:v1",
  currentProject: "warp-drive:current-project:v1",
});

/**
 * Tiny JSON key/value memory on top of localStorage (or any Storage-like). Never throws.
 * @param {Pick<Storage, "getItem" | "setItem" | "removeItem">} [storage]
 */
export function createFlags(storage = globalThis.localStorage) {
  return {
    /** @param {string} key @param {any} [fallback] @returns {any} */
    get(key, fallback = null) {
      try {
        const text = storage.getItem(key);
        return text === null || text === undefined ? fallback : JSON.parse(text);
      } catch {
        return fallback;
      }
    },
    /** @param {string} key @param {any} value */
    set(key, value) {
      try {
        storage.setItem(key, JSON.stringify(value));
      } catch {
        // ignore (private mode, quota)
      }
    },
  };
}
