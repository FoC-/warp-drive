import { FLOAT, NUMERIC } from "../glsl/types.js";
import { STATEMENT, STEP_CHECK, anyInput, shadowNumber, typed } from "./def.js";

/** Hue for "named value" blocks. */
const NAMES_COLOUR = 120;
/** Toolbox category callback key (see blockly/workspace.js). */
export const NAMES_CATEGORY_KEY = "WD_NAMES";

const DEFAULT_NAME = "size";

/**
 * Named values: `set size to …` computes something once and gives it a name,
 * `get size` uses it anywhere further down. They read like a short recipe.
 *
 * Sets live in the statement stack of `final color`, are generated top to
 * bottom, and take the type of their value (number, vec2, vec3, vec4).
 * @type {import("./def.js").BlockModule}
 */
export const names = {
  definitions: [
    {
      type: "name_set",
      message0: "set %1 to %2",
      args0: [{ type: "field_input", name: "NAME", text: DEFAULT_NAME }, anyInput("VALUE")],
      inputsInline: true,
      previousStatement: STEP_CHECK,
      nextStatement: STEP_CHECK,
      colour: NAMES_COLOUR,
      tooltip: "Give a value a name, so later blocks can use it with “get”. Put it inside Final color.",
    },
    {
      type: "name_get",
      message0: "get %1",
      args0: [{ type: "field_input", name: "NAME", text: DEFAULT_NAME }],
      output: NUMERIC,
      colour: NAMES_COLOUR,
      tooltip: "The value of a name that was set above",
    },
  ],
  generators: {
    name_set: (block, ctx) => {
      const raw = block.getFieldValue("NAME");
      const value = ctx.input(block, "VALUE");
      if (!block.getInputTargetBlock("VALUE")) ctx.warn(block, "Plug a value into this block.");
      const def = ctx.names.define(raw, value.type);
      if (!def.ok) {
        ctx.warn(
          block,
          def.reason === "invalid"
            ? "Give this a name made of letters and numbers."
            : `“${String(raw).trim()}” is already set above. This block is skipped; pick another name.`
        );
        return typed("", STATEMENT);
      }
      return typed(def.declaration(value.code), STATEMENT);
    },
    name_get: (block, ctx) => {
      const raw = block.getFieldValue("NAME");
      const found = ctx.names.lookup(raw);
      if (!found) {
        ctx.warn(
          block,
          `Nothing called “${String(raw).trim()}” is set above. Add a “set” block inside Final color first.`
        );
        return typed("0.0", FLOAT);
      }
      return typed(found.ident, found.type);
    },
  },
  category: {
    kind: "category",
    name: "Names",
    colour: String(NAMES_COLOUR),
    // At runtime the workspace swaps this list (see namesFlyout) for one with a "get" per name in use.
    custom: NAMES_CATEGORY_KEY,
    contents: namesFlyout([DEFAULT_NAME]),
  },
};

/**
 * Toolbox contents for the Names category: a fresh `set`, then `get` for each name.
 * @param {string[]} existingNames names of the `set` blocks currently in the workspace
 * @returns {object[]}
 */
export function namesFlyout(existingNames) {
  const unique = [...new Set(existingNames.map((n) => String(n).trim()).filter(Boolean))];
  return [
    { kind: "block", type: "name_set", inputs: { VALUE: shadowNumber(1) } },
    ...unique.map((name) => ({ kind: "block", type: "name_get", fields: { NAME: name } })),
  ];
}
