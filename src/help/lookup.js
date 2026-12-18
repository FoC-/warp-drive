import { blocks, categories } from "./content.js";

/**
 * Helpers that join the help copy (content.js) with the block registry.
 * Kept separate from content.js so that file stays plain data.
 */

/** Category label for the toolbox: emoji + friendly title. @param {string} key */
export function categoryLabel(key) {
  const c = categories[key];
  return c ? `${c.emoji} ${c.title}` : key;
}

/**
 * The tooltip text for a block: what it does, a "Try:" line and (if there was one) the technical note.
 * @param {string} type
 * @param {string} [nerdNote] the original technical tooltip of the block
 * @returns {string}
 */
export function tooltipFor(type, nerdNote) {
  const help = blocks[type];
  if (!help) return nerdNote ?? "";
  const lines = [help.what, `Try: ${help.example}`];
  if (nerdNote) lines.push(`Nerd note: ${nerdNote}`);
  return lines.join("\n");
}

/**
 * Map of block type -> category key, from the registry's toolbox contents.
 * @param {import("../blocks/def.js").BlockModule[]} mods
 * @returns {Map<string, string>}
 */
export function blockCategories(mods) {
  const map = new Map();
  for (const m of mods) for (const b of m.category.contents ?? []) if (b.type) map.set(b.type, m.category.name);
  return map;
}

/**
 * Help entries grouped by category in toolbox order, for the help drawer.
 * @param {import("../blocks/def.js").BlockModule[]} mods
 * @returns {{ key: string, title: string, emoji: string, blurb: string, blocks: ({ type: string } & (typeof blocks)[string])[] }[]}
 */
export function helpByCategory(mods) {
  return mods.map((m) => {
    const key = m.category.name;
    const c = categories[key] ?? { title: key, emoji: "", blurb: "" };
    return {
      key,
      ...c,
      blocks: m.definitions
        .map((d) => d.type)
        .sort((a, b) => order(m, a) - order(m, b))
        .map((type) => ({ type, ...blocks[type] })),
    };
  });
}

/** Position of a block in its category's flyout (blocks not listed go last). */
const order = (m, type) => {
  const i = (m.category.contents ?? []).findIndex((b) => b.type === type);
  return i < 0 ? 1e6 : i;
};
