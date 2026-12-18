import "../fields/colour-picker.js";
import { FLOAT, VEC2, VEC3 } from "../glsl/types.js";
import { UV_CODE } from "./inputs.js";
import { blockDef, categoryStyleOf, shadowNumber, STYLE, toolboxBlock, typed, valueInput } from "./def.js";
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
      style: STYLE.color,
      tooltip: "Pick a color",
    },
    blockDef({
      type: "color_palette",
      title: "palette",
      rows: [
        ["t", valueInput("T")],
        ["a", valueInput("A", VEC3)],
        ["b", valueInput("B", VEC3)],
        ["c", valueInput("C", VEC3)],
        ["d", valueInput("D", VEC3)],
      ],
      output: VEC3,
      style: STYLE.color,
      tooltip: "Smooth color cycle (Inigo Quilez cosine palette): a + b * cos(2π(c·t + d))",
    }),
    blockDef({
      type: "color_gradient",
      title: "gradient",
      rows: [
        ["bottom", valueInput("A", VEC3)],
        ["top", valueInput("B", VEC3)],
        ["position", valueInput("P", VEC2)],
      ],
      output: VEC3,
      style: STYLE.color,
      tooltip: "Blend from the bottom color to the top color down the screen",
    }),
    blockDef({
      type: "color_hsv",
      title: "color from",
      rows: [
        ["hue", valueInput("H")],
        ["saturation", valueInput("S")],
        ["brightness", valueInput("V")],
      ],
      output: VEC3,
      style: STYLE.color,
      tooltip: "Hue goes 0..1 around the color wheel",
    }),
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
    categorystyle: categoryStyleOf(STYLE.color),
    contents: [
      toolboxBlock("color_picker"),
      toolboxBlock("color_palette", { T: shadowNumber(0) }),
      toolboxBlock("color_gradient"),
      toolboxBlock("color_hsv", { H: shadowNumber(0), S: shadowNumber(1), V: shadowNumber(1) }),
    ],
  },
};
