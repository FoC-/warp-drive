/**
 * Block registry. To add a category: create a module in this folder exporting a
 * `BlockModule` (see def.js) and append it to `modules`. Nothing else changes.
 */
import { inputs } from "./inputs.js";
import { values } from "./values.js";
import { names } from "./names.js";
import { math } from "./math.js";
import { color } from "./color.js";
import { shapes } from "./shapes.js";
import { patterns } from "./patterns.js";
import { warps } from "./warps.js";
import { effects } from "./effects.js";
import { transforms } from "./transforms.js";
import { motion } from "./motion.js";
import { output } from "./output.js";
import { advanced } from "./advanced.js";
import { categories } from "../help/content.js";
import { categoryLabel, tooltipFor } from "../help/lookup.js";

/** Order here is the toolbox order. @type {import("./def.js").BlockModule[]} */
export const modules = [
  inputs,
  values,
  names,
  transforms,
  warps,
  shapes,
  patterns,
  math,
  motion,
  color,
  effects,
  output,
  advanced,
];

/** Type id of the usual block that ends a program. */
export const FINAL_BLOCK_TYPE = "out_final";

/** Blocks that can be the program root; the first one (top-left) is used. */
export const ROOT_BLOCK_TYPES = [FINAL_BLOCK_TYPE, "raw_glsl_shader"];

/**
 * Register all block definitions with Blockly. Each tooltip becomes the friendly help text from
 * help/content.js (computed lazily, when the tooltip is shown); the original technical tooltip is
 * kept as a "Nerd note" line.
 * @param {{ common: { defineBlocksWithJsonArray: (defs: object[]) => void } }} Blockly
 * @param {import("./def.js").BlockModule[]} [mods]
 */
export function registerBlocks(Blockly, mods = modules) {
  const defs = mods.flatMap((m) => m.definitions).map((def) => withHelpTooltip(def));
  Blockly.common.defineBlocksWithJsonArray(defs);
}

/** @param {object} def a Blockly JSON block definition */
function withHelpTooltip(def) {
  const nerdNote = typeof def.tooltip === "string" ? def.tooltip : undefined;
  return { ...def, tooltip: () => tooltipFor(def.type, nerdNote) };
}

/**
 * Merge every module's generators into one lookup table.
 * @param {import("./def.js").BlockModule[]} [mods]
 * @returns {Record<string, import("../glsl/codegen.js").BlockGenerator>}
 */
export function collectGenerators(mods = modules) {
  return Object.assign({}, ...mods.map((m) => m.generators));
}

/**
 * Build the toolbox definition from the registered modules.
 * @param {import("./def.js").BlockModule[]} [mods]
 * @returns {object}
 */
export function buildToolbox(mods = modules) {
  return { kind: "categoryToolbox", contents: mods.map((m) => toolboxCategory(m.category)) };
}

/**
 * A toolbox category with a friendly name and a one-line blurb label at the top of its flyout.
 * @param {object} category the module's category object (its `name` is the help-content key)
 */
export function toolboxCategory(category) {
  return { ...category, name: categoryLabel(category.name), contents: withBlurb(category.name, category.contents) };
}

/** Put the category blurb (a Blockly "label") in front of the flyout contents. */
export function withBlurb(key, contents) {
  const blurb = categories[key]?.blurb;
  return blurb ? [{ kind: "label", text: blurb }, ...(contents ?? [])] : (contents ?? []);
}
