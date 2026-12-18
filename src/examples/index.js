/**
 * Example workspaces. To add one, drop a `<id>.json` file in this folder:
 * `{ "name": "Shown in the menu", "order": 5, "default": true, "workspace": <Blockly serialization state> }`
 * Exactly one example should set `"default": true`; it is loaded at startup.
 * (export it with `Blockly.serialization.workspaces.save(workspace)`).
 */
const files = import.meta.glob("./*.json", { eager: true, import: "default" });

/**
 * @typedef {{ id: string, name: string, order: number, isDefault: boolean, workspace: object }} Example
 */

/** @type {Example[]} Sorted by `order`, then name. */
export const examples = Object.entries(files)
  .map(([path, data]) => ({
    id: path.replace(/^\.\//, "").replace(/\.json$/, ""),
    name: data.name,
    order: data.order ?? 1000,
    isDefault: data.default === true,
    workspace: data.workspace,
  }))
  .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

/** The example loaded at startup (falls back to the first one). @type {Example} */
export const defaultExample = examples.find((e) => e.isDefault) ?? examples[0];
