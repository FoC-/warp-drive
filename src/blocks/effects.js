import { FLOAT, VEC2, VEC3 } from "../glsl/types.js";
import { UV_CODE } from "./inputs.js";
import {
  blockDef,
  categoryStyleOf,
  shadowColour,
  shadowNumber,
  STYLE,
  toolboxBlock,
  typed,
  valueInput,
} from "./def.js";

const num = (block, ctx, name, fallback) => ctx.input(block, name, { type: FLOAT, fallback }).code;
const colorIn = (block, ctx, name = "C", fallback = "vec3(1.0)") =>
  ctx.input(block, name, { type: VEC3, fallback }).code;
/** Resolve the optional position input; unconnected means "the pixel's uv". */
const position = (block, ctx) => ctx.input(block, "P", { type: VEC2, fallback: UV_CODE }).code;

/** Feedback blocks read the previous frame: tell the template to declare `iPrev` and `iTimeDelta`. */
const usePreviousFrame = (ctx) => {
  ctx.useUniform("iPrev");
  ctx.useUniform("iPrevBias");
  ctx.useUniform("iTimeDelta");
};

const POSITION = ["position", valueInput("P", VEC2)];
const effectDef = (type, title, rows, tooltip) =>
  blockDef({ type, title, rows, output: VEC3, style: STYLE.effects, tooltip });

/**
 * What a freshly dragged-out trail block carries so it shows something at once: a small glowing dot circling the
 * middle (plain blocks, not shadows, so it can be taken apart).
 */
const DEMO_DOT = {
  block: {
    type: "shape_glow",
    inputs: {
      D: {
        block: {
          type: "shape_circle",
          inputs: {
            R: shadowNumber(0.01),
            P: {
              block: {
                type: "math_op",
                fields: { OP: "SUB" },
                inputs: {
                  A: { block: { type: "in_uv" } },
                  B: { block: { type: "motion_orbit", inputs: { R: shadowNumber(0.4), S: shadowNumber(1) } } },
                },
              },
            },
          },
        },
      },
      C: shadowColour("#22e4ff"),
      S: shadowNumber(0.05),
    },
  },
};

/**
 * Colour blocks that paint a shape (fill, outline, glow) and colour-in, colour-out effects (vignette,
 * posterize, invert, contrast, hue shift, scanlines). A shape is a distance number; the paint blocks
 * turn it into a visible vec3 colour. "Chromatic shift" is deliberately missing: it needs to run the
 * picture three times at shifted positions, which a value-expression model cannot do honestly.
 * @type {import("./def.js").BlockModule}
 */
export const effects = {
  definitions: [
    effectDef(
      "shape_fill",
      "fill",
      [
        ["shape", valueInput("D")],
        ["color", valueInput("C", VEC3)],
        ["softness", valueInput("S")],
      ],
      "Solid color inside the shape, soft edge"
    ),
    effectDef(
      "shape_outline",
      "outline",
      [
        ["shape", valueInput("D")],
        ["color", valueInput("C", VEC3)],
        ["thickness", valueInput("T")],
        ["softness", valueInput("S")],
      ],
      "Only the edge of the shape"
    ),
    effectDef(
      "shape_glow",
      "glow",
      [
        ["shape", valueInput("D")],
        ["color", valueInput("C", VEC3)],
        ["size", valueInput("S")],
      ],
      "A bright halo around the edge"
    ),
    effectDef(
      "fx_vignette",
      "vignette",
      [["color", valueInput("C", VEC3)], ["strength", valueInput("S")], POSITION],
      "Darken the corners of the picture"
    ),
    effectDef(
      "fx_posterize",
      "posterize",
      [
        ["color", valueInput("C", VEC3)],
        ["levels", valueInput("N")],
      ],
      "Squash each color channel into a few steps"
    ),
    effectDef("fx_invert", "invert", [["color", valueInput("C", VEC3)]], "Flip every color to its opposite: 1 - color"),
    effectDef(
      "fx_contrast",
      "contrast",
      [
        ["color", valueInput("C", VEC3)],
        ["amount", valueInput("A")],
      ],
      "Push colors away from grey (above 1) or toward grey (below 1)"
    ),
    effectDef(
      "fx_hue_shift",
      "hue shift",
      [
        ["color", valueInput("C", VEC3)],
        ["amount", valueInput("A")],
      ],
      "Turn every color around the color wheel; 1 is a full circle"
    ),
    effectDef(
      "fx_scanlines",
      "scanlines",
      [["color", valueInput("C", VEC3)], ["lines", valueInput("L")], ["strength", valueInput("S")], POSITION],
      "Dark horizontal lines like an old TV"
    ),
    effectDef(
      "fx_trail",
      "trail",
      [
        ["color", valueInput("C", VEC3)],
        ["fade", valueInput("F")],
      ],
      "Keeps the last picture and fades it slowly, so anything bright leaves a tail: max(color, old picture × fade)"
    ),
    effectDef(
      "fx_echo",
      "echo",
      [
        ["color", valueInput("C", VEC3)],
        ["fade", valueInput("F")],
        ["zoom", valueInput("Z")],
        ["turn", valueInput("T")],
        ["shift", valueInput("S", VEC2)],
      ],
      "Like trail, but the old picture is zoomed, turned and slid a little every frame, so it spirals away"
    ),
    effectDef(
      "fx_blur_trail",
      "blur trail",
      [
        ["color", valueInput("C", VEC3)],
        ["fade", valueInput("F")],
        ["blur", valueInput("B")],
      ],
      "Like trail, but the old picture is blurred a little every frame, so the tail goes soft and glowy"
    ),
    effectDef(
      "fx_prev_frame",
      "previous frame",
      [["at", valueInput("P", VEC2), "previous frame at"]],
      "The color the picture had one frame ago at a position (the pixel itself if nothing is plugged in)"
    ),
  ],
  generators: {
    shape_fill: (block, ctx) => {
      ctx.useHelper("wdFill");
      return typed(
        `(${colorIn(block, ctx)} * wdFill(${num(block, ctx, "D", "1.0")}, ${num(block, ctx, "S", "0.02")}))`,
        VEC3
      );
    },
    shape_outline: (block, ctx) => {
      ctx.useHelper("wdOutline");
      return typed(
        `(${colorIn(block, ctx)} * wdOutline(${num(block, ctx, "D", "1.0")}, ${num(block, ctx, "T", "0.02")}, ${num(block, ctx, "S", "0.01")}))`,
        VEC3
      );
    },
    shape_glow: (block, ctx) => {
      ctx.useHelper("wdGlow");
      return typed(
        `(${colorIn(block, ctx)} * wdGlow(${num(block, ctx, "D", "1.0")}, ${num(block, ctx, "S", "0.05")}))`,
        VEC3
      );
    },
    fx_vignette: (block, ctx) => {
      ctx.useHelper("wdVignette");
      return typed(`wdVignette(${colorIn(block, ctx)}, ${position(block, ctx)}, ${num(block, ctx, "S", "0.8")})`, VEC3);
    },
    fx_posterize: (block, ctx) => {
      ctx.useHelper("wdPosterize");
      return typed(`wdPosterize(${colorIn(block, ctx)}, ${num(block, ctx, "N", "4.0")})`, VEC3);
    },
    fx_invert: (block, ctx) => typed(`(vec3(1.0) - ${colorIn(block, ctx)})`, VEC3),
    fx_contrast: (block, ctx) =>
      typed(`clamp((${colorIn(block, ctx)} - 0.5) * ${num(block, ctx, "A", "1.5")} + 0.5, 0.0, 1.0)`, VEC3),
    fx_hue_shift: (block, ctx) => {
      ctx.useHelper("wdHueShift");
      return typed(`wdHueShift(${colorIn(block, ctx)}, ${num(block, ctx, "A", "0.25")})`, VEC3);
    },
    fx_scanlines: (block, ctx) => {
      ctx.useHelper("wdScanlines");
      return typed(
        `wdScanlines(${colorIn(block, ctx)}, ${position(block, ctx)}, ${num(block, ctx, "L", "60.0")}, ${num(block, ctx, "S", "0.4")})`,
        VEC3
      );
    },
    fx_trail: (block, ctx) => {
      usePreviousFrame(ctx);
      ctx.useHelper("wdTrail");
      return typed(`wdTrail(${colorIn(block, ctx)}, ${num(block, ctx, "F", "0.92")})`, VEC3);
    },
    fx_echo: (block, ctx) => {
      usePreviousFrame(ctx);
      ctx.useHelper("wdEcho");
      const shift = ctx.input(block, "S", { type: VEC2, fallback: "vec2(0.0)" }).code;
      return typed(
        `wdEcho(${colorIn(block, ctx)}, ${UV_CODE}, ${num(block, ctx, "F", "0.92")}, ${num(block, ctx, "Z", "1.02")}, ${num(block, ctx, "T", "0.03")}, ${shift})`,
        VEC3
      );
    },
    fx_blur_trail: (block, ctx) => {
      usePreviousFrame(ctx);
      ctx.useHelper("wdBlurTrail");
      return typed(
        `wdBlurTrail(${colorIn(block, ctx)}, ${num(block, ctx, "F", "0.92")}, ${num(block, ctx, "B", "1.0")})`,
        VEC3
      );
    },
    fx_prev_frame: (block, ctx) => {
      usePreviousFrame(ctx);
      ctx.useHelper("wdPrev");
      return typed(`wdPrev(${position(block, ctx)})`, VEC3);
    },
  },
  category: {
    kind: "category",
    name: "Effects",
    categorystyle: categoryStyleOf(STYLE.effects),
    contents: [
      toolboxBlock("shape_fill", { S: shadowNumber(0.02) }),
      toolboxBlock("shape_outline", { T: shadowNumber(0.02), S: shadowNumber(0.01) }),
      toolboxBlock("shape_glow", { S: shadowNumber(0.05) }),
      toolboxBlock("fx_vignette", { C: shadowColour("#ffb347"), S: shadowNumber(0.8) }),
      toolboxBlock("fx_posterize", { C: { shadow: { type: "color_gradient" } }, N: shadowNumber(4) }),
      toolboxBlock("fx_invert", { C: shadowColour("#ff8800") }),
      toolboxBlock("fx_contrast", { C: { shadow: { type: "color_gradient" } }, A: shadowNumber(2) }),
      toolboxBlock("fx_hue_shift", { C: shadowColour("#ff8800"), A: shadowNumber(0.3) }),
      toolboxBlock("fx_scanlines", { C: shadowColour("#ffb347"), L: shadowNumber(60), S: shadowNumber(0.4) }),
      toolboxBlock("fx_trail", { C: DEMO_DOT, F: shadowNumber(0.92) }),
      toolboxBlock("fx_echo", { C: DEMO_DOT, F: shadowNumber(0.92), Z: shadowNumber(1.02), T: shadowNumber(0.03) }),
      toolboxBlock("fx_blur_trail", { C: DEMO_DOT, F: shadowNumber(0.94), B: shadowNumber(1.5) }),
      toolboxBlock("fx_prev_frame"),
    ],
  },
};
