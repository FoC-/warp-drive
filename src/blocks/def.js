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

/** Marker type for generator results that are statements rather than values. */
export const STATEMENT = "Statement";

/** Connection check shared by the statements that can sit in a `final color` stack. */
export const STEP_CHECK = "WdStep";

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

/**
 * Build a Blockly block definition with a readable layout.
 *
 * `rows` lists the inputs as `[label, arg, inlineLabel?]`. The block is laid out
 * either
 *  - inline:   `title label₁ [▢] label₂ [▢] …` on one row (good for tiny blocks), or
 *  - vertical: the title on top, then one `label [▢]` row per input (good for
 *              anything with several inputs; nesting stays readable).
 *
 * `inline` picks the layout. Leave it out for the default: vertical as soon as
 * the block has two or more value inputs. Changing a block's layout is a
 * one-word edit (`inline: true` / `inline: false`).
 *
 * @param {object} spec
 * @param {string} spec.type Blockly block type.
 * @param {string} [spec.title] Text at the top (vertical) or start (inline) of the block.
 * @param {Array<[string, object, string?]>} [spec.rows] `[label, inputArg, inlineLabel]`; the inline label defaults to `label`.
 * @param {boolean} [spec.inline] Force a layout (true: one row, false: vertical).
 * @param {object} rest Everything else (`output`, `colour`, `tooltip`, …) is passed to Blockly.
 * @returns {object} Blockly JSON block definition.
 */
export function blockDef({ type, title = "", rows = [], inline, ...rest }) {
  const valueInputs = rows.filter(([, arg]) => arg.type === "input_value").length;
  const oneRow = inline ?? valueInputs < 2;
  const join = (parts) => parts.filter(Boolean).join(" ");
  if (oneRow) {
    const message0 = join([
      title,
      ...rows.map(([label, , inlineLabel], i) => join([inlineLabel ?? label, `%${i + 1}`])),
    ]);
    return { type, message0, args0: rows.map(([, arg]) => arg), inputsInline: true, ...rest };
  }
  const message0 = join([`${title} %1`, ...rows.map(([label], i) => join([label, `%${i + 2}`]))]);
  return {
    type,
    message0,
    args0: [{ type: "input_dummy" }, ...rows.map(([, arg]) => arg)],
    inputsInline: false,
    ...rest,
  };
}
