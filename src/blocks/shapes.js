import { FLOAT, VEC2, VEC3 } from "../glsl/types.js";
import { UV_CODE } from "./inputs.js";
import { shadowNumber, toolboxBlock, typed, valueInput } from "./def.js";

const SHAPE_COLOUR = 330;

/** Resolve the position input; unconnected means "the pixel's uv". */
const position = (block, ctx) => ctx.input(block, "P", { type: VEC2, fallback: UV_CODE }).code;
const num = (block, ctx, name, fallback) => ctx.input(block, name, { type: FLOAT, fallback }).code;

const P = valueInput("P", VEC2);
const shapeDef = (type, message0, args0, tooltip) => ({
  type,
  message0,
  args0,
  inputsInline: true,
  output: FLOAT,
  colour: SHAPE_COLOUR,
  tooltip,
});

/**
 * Shapes are signed distance functions: a Float that is negative inside the
 * shape, 0 on its edge and positive outside. Shape-to-color blocks turn that
 * distance into a visible color.
 * @type {import("./def.js").BlockModule}
 */
export const shapes = {
  definitions: [
    shapeDef(
      "shape_circle",
      "circle at %1 radius %2",
      [P, valueInput("R")],
      "Distance to a circle centered on the origin"
    ),
    shapeDef(
      "shape_box",
      "box at %1 half width %2 half height %3",
      [P, valueInput("W"), valueInput("H")],
      "Distance to a rectangle centered on the origin"
    ),
    shapeDef(
      "shape_ring",
      "ring at %1 radius %2 thickness %3",
      [P, valueInput("R"), valueInput("T")],
      "Distance to a thin ring"
    ),
    shapeDef(
      "shape_line",
      "line at %1 from %2 to %3 thickness %4",
      [P, valueInput("A", VEC2), valueInput("B", VEC2), valueInput("T")],
      "Distance to a line segment"
    ),
    shapeDef("shape_union", "union %1 %2", [anyFloat("A"), anyFloat("B")], "Both shapes together"),
    shapeDef("shape_subtract", "%1 minus %2", [anyFloat("A"), anyFloat("B")], "Cut the second shape out of the first"),
    shapeDef("shape_intersect", "intersect %1 %2", [anyFloat("A"), anyFloat("B")], "Only where both shapes overlap"),
    shapeDef(
      "shape_smooth_union",
      "smooth union %1 %2 blend %3",
      [anyFloat("A"), anyFloat("B"), valueInput("K")],
      "Both shapes together, with a gooey blend"
    ),
    colorDef(
      "shape_fill",
      "fill shape %1 color %2 softness %3",
      [valueInput("D"), valueInput("C", VEC3), valueInput("S")],
      "Solid color inside the shape, soft edge"
    ),
    colorDef(
      "shape_outline",
      "outline shape %1 color %2 thickness %3 softness %4",
      [valueInput("D"), valueInput("C", VEC3), valueInput("T"), valueInput("S")],
      "Only the edge of the shape"
    ),
    colorDef(
      "shape_glow",
      "glow around shape %1 color %2 size %3",
      [valueInput("D"), valueInput("C", VEC3), valueInput("S")],
      "A bright halo around the edge"
    ),
  ],
  generators: {
    shape_circle: (block, ctx) => typed(`(length(${position(block, ctx)}) - ${num(block, ctx, "R", "0.5")})`, FLOAT),
    shape_box: (block, ctx) => {
      ctx.useHelper("wdBox");
      const size = `vec2(${num(block, ctx, "W", "0.5")}, ${num(block, ctx, "H", "0.3")})`;
      return typed(`wdBox(${position(block, ctx)}, ${size})`, FLOAT);
    },
    shape_ring: (block, ctx) =>
      typed(
        `(abs(length(${position(block, ctx)}) - ${num(block, ctx, "R", "0.5")}) - ${num(block, ctx, "T", "0.03")})`,
        FLOAT
      ),
    shape_line: (block, ctx) => {
      ctx.useHelper("wdSegment");
      const a = ctx.input(block, "A", { type: VEC2, fallback: "vec2(-0.5, 0.0)" }).code;
      const b = ctx.input(block, "B", { type: VEC2, fallback: "vec2(0.5, 0.0)" }).code;
      return typed(`(wdSegment(${position(block, ctx)}, ${a}, ${b}) - ${num(block, ctx, "T", "0.03")})`, FLOAT);
    },
    shape_union: (block, ctx) => typed(`min(${num(block, ctx, "A", "1.0")}, ${num(block, ctx, "B", "1.0")})`, FLOAT),
    shape_subtract: (block, ctx) =>
      typed(`max(${num(block, ctx, "A", "1.0")}, -${num(block, ctx, "B", "1.0")})`, FLOAT),
    shape_intersect: (block, ctx) =>
      typed(`max(${num(block, ctx, "A", "1.0")}, ${num(block, ctx, "B", "1.0")})`, FLOAT),
    shape_smooth_union: (block, ctx) => {
      ctx.useHelper("wdSmin");
      return typed(
        `wdSmin(${num(block, ctx, "A", "1.0")}, ${num(block, ctx, "B", "1.0")}, ${num(block, ctx, "K", "0.3")})`,
        FLOAT
      );
    },
    shape_fill: (block, ctx) => {
      ctx.useHelper("wdFill");
      return typed(
        `(${color(block, ctx)} * wdFill(${num(block, ctx, "D", "1.0")}, ${num(block, ctx, "S", "0.02")}))`,
        VEC3
      );
    },
    shape_outline: (block, ctx) => {
      ctx.useHelper("wdOutline");
      return typed(
        `(${color(block, ctx)} * wdOutline(${num(block, ctx, "D", "1.0")}, ${num(block, ctx, "T", "0.02")}, ${num(block, ctx, "S", "0.01")}))`,
        VEC3
      );
    },
    shape_glow: (block, ctx) => {
      ctx.useHelper("wdGlow");
      return typed(
        `(${color(block, ctx)} * wdGlow(${num(block, ctx, "D", "1.0")}, ${num(block, ctx, "S", "0.05")}))`,
        VEC3
      );
    },
  },
  category: {
    kind: "category",
    name: "Shapes",
    colour: String(SHAPE_COLOUR),
    contents: [
      toolboxBlock("shape_circle", { R: shadowNumber(0.4) }),
      toolboxBlock("shape_box", { W: shadowNumber(0.5), H: shadowNumber(0.3) }),
      toolboxBlock("shape_ring", { R: shadowNumber(0.5), T: shadowNumber(0.03) }),
      toolboxBlock("shape_line", { T: shadowNumber(0.03) }),
      toolboxBlock("shape_union"),
      toolboxBlock("shape_subtract"),
      toolboxBlock("shape_intersect"),
      toolboxBlock("shape_smooth_union", { K: shadowNumber(0.3) }),
      toolboxBlock("shape_fill", { S: shadowNumber(0.02) }),
      toolboxBlock("shape_outline", { T: shadowNumber(0.02), S: shadowNumber(0.01) }),
      toolboxBlock("shape_glow", { S: shadowNumber(0.05) }),
    ],
  },
};

function color(block, ctx) {
  return ctx.input(block, "C", { type: VEC3, fallback: "vec3(1.0)" }).code;
}

/** Float input for shape operators (shapes are plain floats). */
function anyFloat(name) {
  return valueInput(name, FLOAT);
}

/** A shape-to-color block definition (result is a Vec3 colour). */
function colorDef(type, message0, args0, tooltip) {
  return { ...shapeDef(type, message0, args0, tooltip), output: VEC3, colour: 20 };
}
