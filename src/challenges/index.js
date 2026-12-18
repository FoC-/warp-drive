/**
 * Challenges ("missions"). To add one, drop a `<id>.json` file in this folder:
 *
 * {
 *   "title": "Wake it up",
 *   "goal": "One sentence: what the player should achieve.",
 *   "hint": "A few words of help, shown only when the player asks.",
 *   "difficulty": 1,            // 1..3 stars
 *   "order": 2,
 *   "workspace": <Blockly serialization state to start from>,
 *   "check": <declarative rule, see check.js>
 * }
 *
 * Then add a "known good solution" to challenges.test.js: that test starts from each workspace, applies the
 * solution and asserts the check passes (and that it does not pass on the untouched start).
 */
const files = import.meta.glob("./*.json", { eager: true, import: "default" });

/**
 * @typedef {object} Challenge
 * @property {string} id
 * @property {string} title
 * @property {string} goal
 * @property {string} hint
 * @property {1 | 2 | 3} difficulty
 * @property {number} order
 * @property {object} workspace
 * @property {object} check
 */

/** @type {Challenge[]} Sorted by `order`, then title. */
export const challenges = Object.entries(files)
  .map(([path, data]) => ({
    id: path.replace(/^\.\//, "").replace(/\.json$/, ""),
    title: data.title,
    goal: data.goal,
    hint: data.hint ?? "",
    difficulty: Math.min(3, Math.max(1, Number(data.difficulty) || 1)),
    order: data.order ?? 1000,
    workspace: data.workspace,
    check: data.check,
  }))
  .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

/** @param {string | null | undefined} id @returns {Challenge | undefined} */
export const challengeById = (id) => challenges.find((c) => c.id === id);

/** The challenge after `id` in order, or undefined at the end. @param {string} id */
export function nextChallenge(id) {
  const i = challenges.findIndex((c) => c.id === id);
  return i >= 0 ? challenges[i + 1] : undefined;
}
