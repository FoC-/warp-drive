import { VEC3, VEC4, coerce } from "../glsl/types.js";
import { categoryStyleOf, STATEMENT, STEP_CHECK, STYLE, valueInput } from "./def.js";

/** Where the shader's result goes. @type {import("./def.js").BlockModule} */
export const output = {
  definitions: [
    {
      type: "out_final",
      message0: "final color %1 steps %2 color %3",
      args0: [
        { type: "input_dummy" },
        { type: "input_statement", name: "STEPS", check: STEP_CHECK },
        valueInput("COLOR", VEC4),
      ],
      inputsInline: false,
      style: STYLE.output,
      tooltip:
        "The color of every pixel. A vec3 gets alpha 1; a plain number makes grey. Put “set” blocks under steps to name values first.",
    },
  ],
  generators: {
    out_final: (block, ctx) => {
      const steps = ctx.statements(block, "STEPS");
      const c = ctx.input(block, "COLOR");
      const code = c.type === VEC4 ? c.code : `vec4(${coerce(c.code, c.type, VEC3)}, 1.0)`;
      return { code: [...steps, `fragColor = ${code};`].join("\n  "), type: STATEMENT };
    },
  },
  category: {
    kind: "category",
    name: "Output",
    categorystyle: categoryStyleOf(STYLE.output),
    contents: [{ kind: "block", type: "out_final" }],
  },
};
