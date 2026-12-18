import { FLOAT, VEC2 } from "../glsl/types.js";
import { UV_CODE } from "./inputs.js";
import { blockDef, categoryStyleOf, shadowNumber, STYLE, toolboxBlock, typed, valueInput } from "./def.js";

/** Resolve the position input; unconnected means "the pixel's uv". */
const position = (block, ctx) => ctx.input(block, "P", { type: VEC2, fallback: UV_CODE }).code;
const num = (block, ctx, name, fallback) => ctx.input(block, name, { type: FLOAT, fallback }).code;

const AT = ["position", valueInput("P", VEC2), ""];
const warpDef = (type, title, rows, tooltip) =>
  blockDef({ type, title, rows, output: VEC2, style: STYLE.warps, tooltip });

/** A generator for `helper(position, amount)`. */
const bend = (helper, name, fallback) => (block, ctx) => {
  ctx.useHelper(helper);
  return typed(`${helper}(${position(block, ctx)}, ${num(block, ctx, name, fallback)})`, VEC2);
};

/**
 * Warps bend the picture: vec2 in, vec2 out, like the Bend space blocks, but squishy and animated
 * instead of rigid. Plug one into a shape's or pattern's position.
 * @type {import("./def.js").BlockModule}
 */
export const warps = {
  definitions: [
    warpDef(
      "warp_twist",
      "twist",
      [AT, ["amount", valueInput("A")]],
      "Turn the picture more the further from the center"
    ),
    warpDef(
      "warp_swirl",
      "swirl",
      [AT, ["amount", valueInput("A")]],
      "Turn the picture most near the center, like a whirlpool"
    ),
    warpDef(
      "warp_ripple",
      "ripple",
      [AT, ["strength", valueInput("S")], ["frequency", valueInput("F")], ["speed", valueInput("T")]],
      "Waves rolling out from the center push the picture around"
    ),
    warpDef(
      "warp_bulge",
      "bulge",
      [AT, ["amount", valueInput("A")]],
      "Puff the middle up (positive) or pinch it (negative), like a fisheye lens"
    ),
    warpDef(
      "warp_pixelate",
      "pixelate",
      [AT, ["block size", valueInput("S")]],
      "Snap the picture into big square pixels"
    ),
  ],
  generators: {
    warp_twist: bend("wdTwist", "A", "1.5"),
    warp_swirl: bend("wdSwirl", "A", "4.0"),
    warp_ripple: (block, ctx) => {
      ctx.useHelper("wdRipple");
      const [s, f, t] = [num(block, ctx, "S", "0.05"), num(block, ctx, "F", "20.0"), num(block, ctx, "T", "3.0")];
      return typed(`wdRipple(${position(block, ctx)}, ${s}, ${f}, iTime * ${t})`, VEC2);
    },
    warp_bulge: bend("wdBulge", "A", "0.5"),
    warp_pixelate: bend("wdPixelate", "S", "0.1"),
  },
  category: {
    kind: "category",
    name: "Warps",
    categorystyle: categoryStyleOf(STYLE.warps),
    contents: [
      toolboxBlock("warp_twist", { A: shadowNumber(1.5) }),
      toolboxBlock("warp_swirl", { A: shadowNumber(4) }),
      toolboxBlock("warp_ripple", { S: shadowNumber(0.05), F: shadowNumber(20), T: shadowNumber(3) }),
      toolboxBlock("warp_bulge", { A: shadowNumber(0.5) }),
      toolboxBlock("warp_pixelate", { S: shadowNumber(0.1) }),
    ],
  },
};
