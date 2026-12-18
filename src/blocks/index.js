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
import { transforms } from "./transforms.js";
import { motion } from "./motion.js";
import { output } from "./output.js";
import { advanced } from "./advanced.js";

/** Order here is the toolbox order. @type {import("./def.js").BlockModule[]} */
export const modules = [inputs, values, names, transforms, shapes, math, motion, color, output, advanced];

/** Type id of the usual block that ends a program. */
export const FINAL_BLOCK_TYPE = "out_final";

/** Blocks that can be the program root; the first one (top-left) is used. */
export const ROOT_BLOCK_TYPES = [FINAL_BLOCK_TYPE, "raw_glsl_shader"];

/**
 * Register all block definitions with Blockly.
 * @param {{ common: { defineBlocksWithJsonArray: (defs: object[]) => void } }} Blockly
 * @param {import("./def.js").BlockModule[]} [mods]
 */
export function registerBlocks(Blockly, mods = modules) {
  Blockly.common.defineBlocksWithJsonArray(mods.flatMap((m) => m.definitions));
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
  return { kind: "categoryToolbox", contents: mods.map((m) => m.category) };
}
