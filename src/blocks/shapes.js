import { FLOAT, VEC2 } from "../glsl/types.js";
import { UV_CODE } from "./inputs.js";
import { blockDef, categoryStyleOf, shadowNumber, STYLE, toolboxBlock, typed, valueInput } from "./def.js";

/** Resolve the position input; unconnected means "the pixel's uv". */
const position = (block, ctx) => ctx.input(block, "P", { type: VEC2, fallback: UV_CODE }).code;
const num = (block, ctx, name, fallback) => ctx.input(block, name, { type: FLOAT, fallback }).code;

const P = valueInput("P", VEC2);
const AT = ["position", P, ""];
const shapeDef = (type, title, rows, tooltip) =>
  blockDef({ type, title, rows, output: FLOAT, style: STYLE.shapes, tooltip });

/**
 * Shapes are signed distance functions: a Float that is negative inside the
 * shape, 0 on its edge and positive outside. The Effects module has the
 * shape-to-color blocks (fill, outline, glow) that turn a distance into a visible color.
 * @type {import("./def.js").BlockModule}
 */
export const shapes = {
  definitions: [
    shapeDef(
      "shape_circle",
      "circle",
      [AT, ["radius", valueInput("R")]],
      "Distance to a circle centered on the origin"
    ),
    shapeDef(
      "shape_box",
      "box",
      [AT, ["half width", valueInput("W")], ["half height", valueInput("H")]],
      "Distance to a rectangle centered on the origin"
    ),
    shapeDef(
      "shape_round_box",
      "rounded box",
      [AT, ["half width", valueInput("W")], ["half height", valueInput("H")], ["roundness", valueInput("R")]],
      "Distance to a rectangle with rounded corners"
    ),
    shapeDef(
      "shape_ring",
      "ring",
      [AT, ["radius", valueInput("R")], ["thickness", valueInput("T")]],
      "Distance to a thin ring"
    ),
    shapeDef(
      "shape_line",
      "line",
      [AT, ["from", valueInput("A", VEC2)], ["to", valueInput("B", VEC2)], ["thickness", valueInput("T")]],
      "Distance to a line segment"
    ),
    shapeDef(
      "shape_triangle",
      "triangle",
      [AT, ["size", valueInput("R")]],
      "Distance to a triangle with a point at the top"
    ),
    shapeDef(
      "shape_polygon",
      "polygon",
      [AT, ["radius", valueInput("R")], ["sides", valueInput("N")]],
      "Distance to a regular polygon with 3 to 16 sides"
    ),
    shapeDef(
      "shape_star",
      "star",
      [AT, ["radius", valueInput("R")], ["points", valueInput("N")], ["inner size", valueInput("I")]],
      "Distance to a star; inner size 1 makes it fat, small numbers make it spiky"
    ),
    shapeDef("shape_heart", "heart", [AT, ["size", valueInput("S")]], "Distance to a heart"),
    shapeDef(
      "shape_moon",
      "moon",
      [AT, ["radius", valueInput("R")], ["bite", valueInput("B")]],
      "Distance to a crescent moon: a circle with a bite taken out"
    ),
    shapeDef(
      "shape_cross",
      "cross",
      [AT, ["length", valueInput("S")], ["thickness", valueInput("T")]],
      "Distance to a plus sign"
    ),
    shapeDef(
      "shape_union",
      "union",
      [
        ["shape", anyFloat("A")],
        ["and", anyFloat("B")],
      ],
      "Both shapes together"
    ),
    shapeDef(
      "shape_subtract",
      "subtract",
      [
        ["from", anyFloat("A")],
        ["cut out", anyFloat("B")],
      ],
      "Cut the second shape out of the first"
    ),
    shapeDef(
      "shape_intersect",
      "intersect",
      [
        ["shape", anyFloat("A")],
        ["and", anyFloat("B")],
      ],
      "Only where both shapes overlap"
    ),
    shapeDef(
      "shape_smooth_union",
      "smooth union",
      [
        ["shape", anyFloat("A")],
        ["and", anyFloat("B")],
        ["blend", valueInput("K")],
      ],
      "Both shapes together, with a gooey blend"
    ),
  ],
  generators: {
    shape_circle: (block, ctx) => typed(`(length(${position(block, ctx)}) - ${num(block, ctx, "R", "0.5")})`, FLOAT),
    shape_box: (block, ctx) => {
      ctx.useHelper("wdBox");
      const size = `vec2(${num(block, ctx, "W", "0.5")}, ${num(block, ctx, "H", "0.3")})`;
      return typed(`wdBox(${position(block, ctx)}, ${size})`, FLOAT);
    },
    shape_round_box: (block, ctx) => {
      ctx.useHelper("wdRoundBox");
      const size = `vec2(${num(block, ctx, "W", "0.5")}, ${num(block, ctx, "H", "0.3")})`;
      return typed(`wdRoundBox(${position(block, ctx)}, ${size}, ${num(block, ctx, "R", "0.1")})`, FLOAT);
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
    shape_triangle: (block, ctx) => {
      ctx.useHelper("wdPolygon");
      return typed(`wdPolygon(${position(block, ctx)}, ${num(block, ctx, "R", "0.5")}, 3.0)`, FLOAT);
    },
    shape_polygon: (block, ctx) => {
      ctx.useHelper("wdPolygon");
      return typed(
        `wdPolygon(${position(block, ctx)}, ${num(block, ctx, "R", "0.5")}, ${num(block, ctx, "N", "6.0")})`,
        FLOAT
      );
    },
    shape_star: (block, ctx) => {
      ctx.useHelper("wdStar");
      const [r, n, i] = [num(block, ctx, "R", "0.5"), num(block, ctx, "N", "5.0"), num(block, ctx, "I", "0.45")];
      return typed(`wdStar(${position(block, ctx)}, ${r}, ${n}, ${i})`, FLOAT);
    },
    shape_heart: (block, ctx) => {
      ctx.useHelper("wdHeart");
      return typed(`wdHeart(${position(block, ctx)}, ${num(block, ctx, "S", "0.5")})`, FLOAT);
    },
    shape_moon: (block, ctx) => {
      ctx.useHelper("wdMoon");
      return typed(
        `wdMoon(${position(block, ctx)}, ${num(block, ctx, "R", "0.5")}, ${num(block, ctx, "B", "0.4")})`,
        FLOAT
      );
    },
    shape_cross: (block, ctx) => {
      ctx.useHelper("wdCross");
      return typed(
        `wdCross(${position(block, ctx)}, ${num(block, ctx, "S", "0.5")}, ${num(block, ctx, "T", "0.12")})`,
        FLOAT
      );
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
  },
  category: {
    kind: "category",
    name: "Shapes",
    categorystyle: categoryStyleOf(STYLE.shapes),
    contents: [
      toolboxBlock("shape_circle", { R: shadowNumber(0.4) }),
      toolboxBlock("shape_box", { W: shadowNumber(0.5), H: shadowNumber(0.3) }),
      toolboxBlock("shape_round_box", { W: shadowNumber(0.5), H: shadowNumber(0.3), R: shadowNumber(0.15) }),
      toolboxBlock("shape_ring", { R: shadowNumber(0.5), T: shadowNumber(0.03) }),
      toolboxBlock("shape_line", { T: shadowNumber(0.03) }),
      toolboxBlock("shape_triangle", { R: shadowNumber(0.5) }),
      toolboxBlock("shape_polygon", { R: shadowNumber(0.5), N: shadowNumber(6) }),
      toolboxBlock("shape_star", { R: shadowNumber(0.5), N: shadowNumber(5), I: shadowNumber(0.45) }),
      toolboxBlock("shape_heart", { S: shadowNumber(0.5) }),
      toolboxBlock("shape_moon", { R: shadowNumber(0.5), B: shadowNumber(0.4) }),
      toolboxBlock("shape_cross", { S: shadowNumber(0.5), T: shadowNumber(0.12) }),
      toolboxBlock("shape_union"),
      toolboxBlock("shape_subtract"),
      toolboxBlock("shape_intersect"),
      toolboxBlock("shape_smooth_union", { K: shadowNumber(0.3) }),
    ],
  },
};

/** Float input for shape operators (shapes are plain floats). */
function anyFloat(name) {
  return valueInput(name, FLOAT);
}
