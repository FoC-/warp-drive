/**
 * Debounced autosave that is safe across several open tabs.
 *
 * The browser fires a `storage` event in the *other* tabs when one tab saves. If that happens
 * to this tab, someone else has saved a different program; carrying on would silently overwrite
 * their work, so this tab stops autosaving ("paused") and tells the user via `onConflict`.
 * `takeOver()` resumes saving here (and overwrites the other tab's save on the next change).
 * Reloading the page also resolves it: the newest save is restored.
 *
 * @param {object} options
 * @param {{ save: (state: object) => { ok: true } | { ok: false, error: string } }} options.storage autosave slot (see storage.js)
 * @param {string} options.key localStorage key to watch for changes from other tabs
 * @param {() => object} options.getState current program
 * @param {EventTarget} [options.events] where `storage` events arrive (window)
 * @param {Storage} [options.area] the storage area the events must refer to
 * @param {number} [options.delayMs]
 * @param {(error: string) => void} [options.onError] a save failed (e.g. quota)
 * @param {() => void} [options.onConflict] another tab saved; autosave is now paused
 */
export function createAutosave({
  storage,
  key,
  getState,
  events = globalThis.window,
  area = globalThis.localStorage,
  delayMs = 400,
  onError = () => {},
  onConflict = () => {},
}) {
  let timer = null;
  let paused = false;

  const flush = () => {
    timer = null;
    if (paused) return;
    const result = storage.save(getState());
    if (!result.ok) onError(result.error);
  };

  const onStorage = (event) => {
    const e = /** @type {StorageEvent} */ (event);
    if (e.key !== key || (area && e.storageArea && e.storageArea !== area) || paused) return;
    paused = true;
    clearTimeout(timer);
    timer = null;
    onConflict();
  };
  events?.addEventListener("storage", onStorage);

  return {
    /** Save soon (restarts the quiet period). */
    schedule() {
      if (paused) return;
      clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    /** Resume saving from this tab after a conflict. */
    takeOver() {
      paused = false;
    },
    get paused() {
      return paused;
    },
    dispose() {
      clearTimeout(timer);
      events?.removeEventListener("storage", onStorage);
    },
  };
}
