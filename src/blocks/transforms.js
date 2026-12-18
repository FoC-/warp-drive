import { FLOAT, VEC2 } from "../glsl/types.js";
import { UV_CODE } from "./inputs.js";
import { blockDef, categoryStyleOf, shadowNumber, STYLE, toolboxBlock, typed, valueInput } from "./def.js";

/** Resolve the position input; unconnected means "the pixel's uv". */
const position = (block, ctx) => ctx.input(block, "P", { type: VEC2, fallback: UV_CODE }).code;
const num = (block, ctx, name, fallback) => ctx.input(block, name, { type: FLOAT, fallback }).code;

const P = valueInput("P", VEC2);
const OF = ["position", P, ""];
const def = (type, title, rows, tooltip) =>
  blockDef({ type, title, rows, output: VEC2, style: STYLE.transforms, tooltip });

/**
 * Coordinate transforms: vec2 in, vec2 out. Chain them before shapes to move,
 * spin, tile or fold the picture. With nothing plugged in they start from uv.
 * @type {import("./def.js").BlockModule}
 */
export const transforms = {
  definitions: [
    def("tf_translate", "move", [OF, ["x", valueInput("X"), "by x"], ["y", valueInput("Y")]], "Shift the picture"),
    def("tf_rotate", "rotate", [OF, ["angle", valueInput("A"), "by angle"]], "Spin the picture (angle in radians)"),
    def("tf_scale", "scale", [OF, ["factor", valueInput("S"), "by"]], "Make the picture bigger (above 1) or smaller"),
    def("tf_repeat", "repeat", [OF, ["every", valueInput("S")]], "Tile the picture in a grid"),
    def("tf_mirror", "mirror", [OF], "Fold the picture so the left half copies the right half and top copies bottom"),
    def("tf_polar", "polar of", [OF], "Convert to (angle, distance from center)"),
    def("tf_kaleidoscope", "kaleidoscope", [OF, ["slices", valueInput("N")]], "Fold the picture into mirrored slices"),
  ],
  generators: {
    tf_translate: (block, ctx) =>
      typed(`(${position(block, ctx)} - vec2(${num(block, ctx, "X", "0.0")}, ${num(block, ctx, "Y", "0.0")}))`, VEC2),
    tf_rotate: (block, ctx) => {
      ctx.useHelper("wdRotate");
      return typed(`wdRotate(${position(block, ctx)}, ${num(block, ctx, "A", "0.0")})`, VEC2);
    },
    tf_scale: (block, ctx) => {
      ctx.useHelper("wdDiv");
      return typed(`wdDiv(${position(block, ctx)}, vec2(${num(block, ctx, "S", "1.0")}))`, VEC2);
    },
    tf_repeat: (block, ctx) => {
      ctx.useHelper("wdRepeat");
      return typed(`wdRepeat(${position(block, ctx)}, ${num(block, ctx, "S", "1.0")})`, VEC2);
    },
    tf_mirror: (block, ctx) => typed(`abs(${position(block, ctx)})`, VEC2),
    tf_polar: (block, ctx) => {
      ctx.useHelper("wdPolar");
      return typed(`wdPolar(${position(block, ctx)})`, VEC2);
    },
    tf_kaleidoscope: (block, ctx) => {
      ctx.useHelper("wdKaleido");
      return typed(`wdKaleido(${position(block, ctx)}, ${num(block, ctx, "N", "6.0")})`, VEC2);
    },
  },
  category: {
    kind: "category",
    name: "Transforms",
    categorystyle: categoryStyleOf(STYLE.transforms),
    contents: [
      toolboxBlock("tf_translate", { X: shadowNumber(0), Y: shadowNumber(0) }),
      toolboxBlock("tf_rotate", { A: shadowNumber(0.5) }),
      toolboxBlock("tf_scale", { S: shadowNumber(2) }),
      toolboxBlock("tf_repeat", { S: shadowNumber(0.5) }),
      toolboxBlock("tf_mirror"),
      toolboxBlock("tf_polar"),
      toolboxBlock("tf_kaleidoscope", { N: shadowNumber(6) }),
    ],
  },
};
