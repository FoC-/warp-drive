/**
 * Recipes: small groups of blocks that go well together (the "Recipes" tab of the help drawer).
 * To add one, drop a `<id>.json` file in this folder:
 * `{ "title", "summary": "circle + fill = a dot", "explain": "...", "order": 5, "workspace": <Blockly state> }`.
 *
 * THE RULE: a recipe is a reusable *fragment*. Its blocks must never include a root block
 * ("final color" or "raw shader"), so adding one can never create a second Final color. A fragment
 * is a loose value block; when the program's Final color has an empty color socket and the fragment
 * fits it, it is plugged in, otherwise it floats near the middle of the screen (see blockly/recipes.js).
 */
const files = import.meta.glob("./*.json", { eager: true, import: "default" });

/**
 * @typedef {{ id: string, title: string, summary: string, explain: string, order: number, blocks: object[] }} Recipe
 */

/** @type {Recipe[]} Sorted by `order`, then title. */
export const recipes = Object.entries(files)
  .map(([path, data]) => ({
    id: path.replace(/^\.\//, "").replace(/\.json$/, ""),
    title: data.title,
    summary: data.summary ?? data.title,
    explain: data.explain ?? "",
    order: data.order ?? 1000,
    blocks: data.workspace?.blocks?.blocks ?? [],
  }))
  .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
