import { VEC3, VEC4, coerce } from "../glsl/types.js";
import { COLOUR, valueInput } from "./def.js";

/** Marker type for blocks that produce a statement rather than a value. */
export const STATEMENT = "Statement";

/** Where the shader's result goes. @type {import("./def.js").BlockModule} */
export const output = {
  definitions: [
    {
      type: "out_final",
      message0: "final color %1",
      args0: [valueInput("COLOR", VEC4)],
      colour: COLOUR.output,
      tooltip: "The color of every pixel. A vec3 gets alpha 1; a plain number makes grey.",
    },
  ],
  generators: {
    out_final: (block, ctx) => {
      const c = ctx.input(block, "COLOR");
      const code = c.type === VEC4 ? c.code : `vec4(${coerce(c.code, c.type, VEC3)}, 1.0)`;
      return { code: `fragColor = ${code};`, type: STATEMENT };
    },
  },
  category: {
    kind: "category",
    name: "Output",
    colour: String(COLOUR.output),
    contents: [{ kind: "block", type: "out_final" }],
  },
};
