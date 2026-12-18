/**
 * Which challenges are done, and which one is being played. Kept in a small flag store (localStorage), so it
 * survives reloads. Anything unreadable is treated as "no progress yet".
 *
 * @param {{ get: (key: string, fallback?: any) => any, set: (key: string, value: any) => void }} flags
 * @param {string} key
 * @param {(id: string) => boolean} isKnown only ids that still exist count (a challenge may be removed later)
 */
export function createChallengeProgress(flags, key, isKnown) {
  const read = () => {
    const saved = flags.get(key, null);
    const done = Array.isArray(saved?.done) ? saved.done.filter((id) => typeof id === "string" && isKnown(id)) : [];
    const active = typeof saved?.active === "string" && isKnown(saved.active) ? saved.active : null;
    return { done: [...new Set(done)], active };
  };
  let state = read();
  const save = () => flags.set(key, state);
  return {
    /** @returns {string[]} ids of finished challenges */
    done: () => [...state.done],
    isDone: (id) => state.done.includes(id),
    /** @returns {string | null} the challenge being played */
    active: () => state.active,
    /** @param {string | null} id */
    setActive(id) {
      if (state.active === id) return;
      state = { ...state, active: id };
      save();
    },
    /** Mark done. @returns {boolean} true the first time */
    complete(id) {
      if (state.done.includes(id)) return false;
      state = { ...state, done: [...state.done, id] };
      save();
      return true;
    },
  };
}
