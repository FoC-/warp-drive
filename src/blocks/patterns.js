import { FLOAT, VEC2 } from "../glsl/types.js";
import { UV_CODE } from "./inputs.js";
import { blockDef, categoryStyleOf, shadowNumber, STYLE, toolboxBlock, typed, valueInput } from "./def.js";

/** Resolve the position input; unconnected means "the pixel's uv". */
const position = (block, ctx) => ctx.input(block, "P", { type: VEC2, fallback: UV_CODE }).code;
const num = (block, ctx, name, fallback) => ctx.input(block, name, { type: FLOAT, fallback }).code;

const AT = ["position", valueInput("P", VEC2), ""];
const patternDef = (type, title, rows, tooltip) =>
  blockDef({ type, title, rows, output: FLOAT, style: STYLE.patterns, tooltip });

/** A generator for `helper(position, ...numbers)`. */
const call = (helper, params) => (block, ctx) => {
  ctx.useHelper(helper);
  const args = params.map(([name, fallback]) => num(block, ctx, name, fallback));
  return typed(`${helper}(${[position(block, ctx), ...args].join(", ")})`, FLOAT);
};

/**
 * Patterns turn a position into a number from 0 to 1 (stripes, checkers, noise ...).
 * Use the number as a color brightness, a mix amount, or the amount of a palette.
 * @type {import("./def.js").BlockModule}
 */
export const patterns = {
  definitions: [
    patternDef(
      "pat_stripes",
      "stripes",
      [AT, ["angle", valueInput("A")], ["width", valueInput("W")]],
      "1 on a stripe, 0 between stripes; angle in radians"
    ),
    patternDef("pat_checker", "checker", [AT, ["size", valueInput("S")]], "0 and 1 like a chess board"),
    patternDef(
      "pat_dots",
      "polka dots",
      [AT, ["spacing", valueInput("S")], ["dot size", valueInput("R")]],
      "1 inside a dot in a grid of dots; dot size is up to 0.5 of the spacing"
    ),
    patternDef(
      "pat_waves",
      "waves",
      [AT, ["scale", valueInput("S")], ["speed", valueInput("T")]],
      "Smooth wobbly lines that slide over time"
    ),
    patternDef("pat_noise", "noise", [AT, ["scale", valueInput("S")]], "Smooth random bumps (value noise)"),
    patternDef(
      "pat_fbm",
      "cloudy noise",
      [AT, ["scale", valueInput("S")], ["layers", valueInput("N")]],
      "Several layers of noise added up (fbm); layers 1 to 6"
    ),
    patternDef(
      "pat_cells",
      "cells",
      [AT, ["scale", valueInput("S")], ["speed", valueInput("T")]],
      "Distance to the nearest wandering dot (Voronoi): 0 at a dot, bigger further away"
    ),
    patternDef(
      "pat_grid",
      "grid lines",
      [AT, ["size", valueInput("S")], ["thickness", valueInput("T")]],
      "1 on grid lines, 0 in between"
    ),
    patternDef(
      "pat_random_tile",
      "random per tile",
      [AT, ["tiles", valueInput("S")]],
      "Cuts the picture into tiles and gives every tile its own random number from 0 to 1"
    ),
  ],
  generators: {
    pat_stripes: call("wdStripes", [
      ["A", "0.0"],
      ["W", "0.1"],
    ]),
    pat_checker: call("wdChecker", [["S", "0.25"]]),
    pat_dots: call("wdDots", [
      ["S", "0.3"],
      ["R", "0.3"],
    ]),
    pat_waves: (block, ctx) => {
      ctx.useHelper("wdWaves");
      return typed(
        `wdWaves(${position(block, ctx)}, ${num(block, ctx, "S", "4.0")}, iTime * ${num(block, ctx, "T", "1.0")})`,
        FLOAT
      );
    },
    pat_noise: (block, ctx) => {
      ctx.useHelper("wdNoise");
      return typed(`wdNoise(${position(block, ctx)} * ${num(block, ctx, "S", "4.0")})`, FLOAT);
    },
    pat_fbm: (block, ctx) => {
      ctx.useHelper("wdFbm");
      return typed(
        `wdFbm(${position(block, ctx)} * ${num(block, ctx, "S", "3.0")}, ${num(block, ctx, "N", "4.0")})`,
        FLOAT
      );
    },
    pat_cells: (block, ctx) => {
      ctx.useHelper("wdCells");
      return typed(
        `wdCells(${position(block, ctx)} * ${num(block, ctx, "S", "4.0")}, iTime * ${num(block, ctx, "T", "1.0")})`,
        FLOAT
      );
    },
    pat_grid: call("wdGridLines", [
      ["S", "0.25"],
      ["T", "0.01"],
    ]),
    pat_random_tile: (block, ctx) => {
      ctx.useHelper("wdHash");
      return typed(`wdHash(floor(${position(block, ctx)} * ${num(block, ctx, "S", "4.0")}))`, FLOAT);
    },
  },
  category: {
    kind: "category",
    name: "Patterns",
    categorystyle: categoryStyleOf(STYLE.patterns),
    contents: [
      toolboxBlock("pat_stripes", { A: shadowNumber(0.5), W: shadowNumber(0.1) }),
      toolboxBlock("pat_checker", { S: shadowNumber(0.25) }),
      toolboxBlock("pat_dots", { S: shadowNumber(0.3), R: shadowNumber(0.3) }),
      toolboxBlock("pat_grid", { S: shadowNumber(0.25), T: shadowNumber(0.01) }),
      toolboxBlock("pat_waves", { S: shadowNumber(4), T: shadowNumber(1) }),
      toolboxBlock("pat_noise", { S: shadowNumber(4) }),
      toolboxBlock("pat_fbm", { S: shadowNumber(3), N: shadowNumber(4) }),
      toolboxBlock("pat_cells", { S: shadowNumber(4), T: shadowNumber(1) }),
      toolboxBlock("pat_random_tile", { S: shadowNumber(4) }),
    ],
  },
};
