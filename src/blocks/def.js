import { FLOAT, NUMERIC, checksFor } from "../glsl/types.js";

/**
 * Shared helpers for block modules.
 *
 * A block module (one per toolbox category) is an object:
 *  - `definitions`: Blockly JSON block definitions
 *  - `generators`:  block type -> `(block, ctx) => { code, type }`
 *                   (statement blocks return `{ code: "...;", type: "Statement" }`)
 *  - `category`:    toolbox category object
 *
 * @typedef {object} BlockModule
 * @property {object[]} definitions
 * @property {Record<string, import("../glsl/codegen.js").BlockGenerator>} generators
 * @property {object} category
 */

/** Block colours (Blockly hues). One per value type, so connections are readable at a glance. */
export const COLOUR = Object.freeze({
  float: 210,
  vec2: 150,
  vec3: 20,
  vec4: 290,
  any: 260,
  output: 0,
  advanced: "#6b6b7a",
});

/** Output check for blocks whose result type depends on their inputs. */
export const ANY = NUMERIC;

/** Value input that wants `type` (floats are promoted automatically). */
export const valueInput = (name, type = FLOAT) => ({
  type: "input_value",
  name,
  check: checksFor(type),
});

/** Value input accepting any numeric type. */
export const anyInput = (name) => ({ type: "input_value", name, check: NUMERIC });

/** Build a typed generator result. */
export const typed = (code, type) => ({ code, type });

/** Toolbox shadow number, for sensible defaults. */
export const shadowNumber = (value) => ({
  shadow: { type: "val_number", fields: { VALUE: value } },
});

/** Toolbox block entry. @param {string} type @param {object} [inputs] */
export const toolboxBlock = (type, inputs) => (inputs ? { kind: "block", type, inputs } : { kind: "block", type });
