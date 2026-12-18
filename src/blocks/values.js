import "../fields/slider-number.js";
import { FLOAT, VEC2, VEC3, VEC4, component, glslName } from "../glsl/types.js";
import { anyInput, categoryStyleOf, shadowNumber, STYLE, toolboxBlock, typed, valueInput } from "./def.js";
import { toGlslFloat } from "./format.js";

const COMPONENT_INDEX = { X: 0, Y: 1, Z: 2, W: 3 };

/** Build `vecN(a, b, ...)` from float inputs. */
const builder = (type, names) => (block, ctx) =>
  typed(`${glslName(type)}(${names.map((n) => ctx.input(block, n, { type: FLOAT }).code).join(", ")})`, type);

/** Numbers, vector builders and component getters. @type {import("./def.js").BlockModule} */
export const values = {
  definitions: [
    {
      type: "val_number",
      message0: "%1",
      args0: [{ type: "field_slider_number", name: "VALUE", value: 1, min: -1000, max: 1000, precision: 0.01 }],
      output: FLOAT,
      style: STYLE.values,
      tooltip: "A number",
    },
    {
      type: "val_vec2",
      message0: "vec2 x %1 y %2",
      args0: [valueInput("X"), valueInput("Y")],
      inputsInline: true,
      output: VEC2,
      style: STYLE.values,
      tooltip: "A pair of numbers",
    },
    {
      type: "val_vec3",
      message0: "vec3 x %1 y %2 z %3",
      args0: [valueInput("X"), valueInput("Y"), valueInput("Z")],
      inputsInline: true,
      output: VEC3,
      style: STYLE.values,
      tooltip: "Three numbers; also usable as a color (red, green, blue)",
    },
    {
      type: "val_vec4",
      message0: "vec4 x %1 y %2 z %3 w %4",
      args0: [valueInput("X"), valueInput("Y"), valueInput("Z"), valueInput("W")],
      inputsInline: true,
      output: VEC4,
      style: STYLE.values,
      tooltip: "Four numbers; also usable as a color with alpha",
    },
    {
      type: "val_get",
      message0: "%1 of %2",
      args0: [
        {
          type: "field_dropdown",
          name: "COMPONENT",
          options: [
            ["x", "X"],
            ["y", "Y"],
            ["z", "Z"],
            ["w", "W"],
          ],
        },
        anyInput("V"),
      ],
      inputsInline: true,
      output: FLOAT,
      style: STYLE.values,
      tooltip: "Pick one number out of a vector",
    },
  ],
  generators: {
    val_number: (block) => typed(toGlslFloat(block.getFieldValue("VALUE")), FLOAT),
    val_vec2: builder(VEC2, ["X", "Y"]),
    val_vec3: builder(VEC3, ["X", "Y", "Z"]),
    val_vec4: builder(VEC4, ["X", "Y", "Z", "W"]),
    val_get: (block, ctx) => {
      const v = ctx.input(block, "V");
      const index = COMPONENT_INDEX[block.getFieldValue("COMPONENT")] ?? 0;
      const { code, type } = component(v.code, v.type, index);
      return typed(code, type);
    },
  },
  category: {
    kind: "category",
    name: "Values",
    categorystyle: categoryStyleOf(STYLE.values),
    contents: [
      toolboxBlock("val_number"),
      toolboxBlock("val_vec2", { X: shadowNumber(0), Y: shadowNumber(0) }),
      toolboxBlock("val_vec3", { X: shadowNumber(0), Y: shadowNumber(0), Z: shadowNumber(0) }),
      toolboxBlock("val_vec4", {
        X: shadowNumber(0),
        Y: shadowNumber(0),
        Z: shadowNumber(0),
        W: shadowNumber(1),
      }),
      toolboxBlock("val_get"),
    ],
  },
};
