import "../fields/colour-picker.js";
import { FLOAT, VEC2, VEC3 } from "../glsl/types.js";
import { UV_CODE } from "./inputs.js";
import { COLOUR, shadowNumber, toolboxBlock, typed, valueInput } from "./def.js";
import { toGlslFloat } from "./format.js";

/**
 * Parse `#rrggbb` into a GLSL vec3 expression with channels in 0..1.
 * Invalid input yields black.
 * @param {string} hex
 * @returns {string}
 */
export function hexToVec3(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex).trim());
  if (!m) return "vec3(0.0, 0.0, 0.0)";
  const channels = m.slice(1).map((h) => toGlslFloat(Number((parseInt(h, 16) / 255).toFixed(3))));
  return `vec3(${channels.join(", ")})`;
}

/** Color blocks. @type {import("./def.js").BlockModule} */
export const color = {
  definitions: [
    {
      type: "color_picker",
      message0: "color %1",
      args0: [{ type: "field_colour_picker", name: "COLOUR", colour: "#ff8800" }],
      output: VEC3,
      colour: COLOUR.vec3,
      tooltip: "Pick a color",
    },
    {
      type: "color_palette",
      message0: "palette t %1 a %2 b %3 c %4 d %5",
      args0: [
        valueInput("T"),
        valueInput("A", VEC3),
        valueInput("B", VEC3),
        valueInput("C", VEC3),
        valueInput("D", VEC3),
      ],
      inputsInline: true,
      output: VEC3,
      colour: COLOUR.vec3,
      tooltip: "Smooth color cycle (Inigo Quilez cosine palette): a + b * cos(2π(c·t + d))",
    },
    {
      type: "color_gradient",
      message0: "gradient bottom %1 top %2 at %3",
      args0: [valueInput("A", VEC3), valueInput("B", VEC3), valueInput("P", VEC2)],
      inputsInline: true,
      output: VEC3,
      colour: COLOUR.vec3,
      tooltip: "Blend from the bottom color to the top color down the screen",
    },
    {
      type: "color_hsv",
      message0: "color from hue %1 saturation %2 brightness %3",
      args0: [valueInput("H"), valueInput("S"), valueInput("V")],
      inputsInline: true,
      output: VEC3,
      colour: COLOUR.vec3,
      tooltip: "Hue goes 0..1 around the color wheel",
    },
  ],
  generators: {
    color_picker: (block) => typed(hexToVec3(block.getFieldValue("COLOUR")), VEC3),
    color_palette: (block, ctx) => {
      const v = (name, fallback) => ctx.input(block, name, { type: VEC3, fallback }).code;
      const t = ctx.input(block, "T", { type: FLOAT }).code;
      const a = v("A", "vec3(0.5)");
      const b = v("B", "vec3(0.5)");
      const c = v("C", "vec3(1.0)");
      const d = v("D", "vec3(0.0, 0.33, 0.67)");
      return typed(`(${a} + ${b} * cos(6.28318 * (${c} * ${t} + ${d})))`, VEC3);
    },
    color_gradient: (block, ctx) => {
      const c = (name, fallback) => ctx.input(block, name, { type: VEC3, fallback }).code;
      const p = ctx.input(block, "P", { type: VEC2, fallback: UV_CODE }).code;
      return typed(`mix(${c("A", "vec3(0.0)")}, ${c("B", "vec3(1.0)")}, clamp(${p}.y * 0.5 + 0.5, 0.0, 1.0))`, VEC3);
    },
    color_hsv: (block, ctx) => {
      const f = (name, fallback) => ctx.input(block, name, { type: FLOAT, fallback }).code;
      ctx.useHelper("wdHsv");
      return typed(`wdHsv(vec3(${f("H", "0.0")}, ${f("S", "1.0")}, ${f("V", "1.0")}))`, VEC3);
    },
  },
  category: {
    kind: "category",
    name: "Color",
    colour: String(COLOUR.vec3),
    contents: [
      toolboxBlock("color_picker"),
      toolboxBlock("color_palette", { T: shadowNumber(0) }),
      toolboxBlock("color_gradient"),
      toolboxBlock("color_hsv", { H: shadowNumber(0), S: shadowNumber(1), V: shadowNumber(1) }),
    ],
  },
};
