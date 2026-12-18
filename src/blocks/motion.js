import { FLOAT, VEC2, coerce, dimOf } from "../glsl/types.js";
import { anyInput, blockDef, categoryStyleOf, shadowNumber, STYLE, toolboxBlock, typed, valueInput } from "./def.js";

const num = (block, ctx, name, fallback) => ctx.input(block, name, { type: FLOAT, fallback }).code;

/** Time-based movement and randomness. @type {import("./def.js").BlockModule} */
export const motion = {
  definitions: [
    blockDef({
      type: "motion_wave",
      title: "wave",
      rows: [
        ["of", valueInput("X")],
        ["amplitude", valueInput("A")],
        ["frequency", valueInput("F")],
        ["speed", valueInput("S")],
      ],
      output: FLOAT,
      style: STYLE.motion,
      tooltip: "amplitude × sin(x × frequency + time × speed): goes up and down, from -amplitude to +amplitude",
    }),
    blockDef({
      type: "motion_pulse",
      title: "pulse",
      rows: [["speed", valueInput("S")]],
      output: FLOAT,
      style: STYLE.motion,
      tooltip: "Smoothly goes 0 → 1 → 0 over and over",
    }),
    {
      type: "motion_random",
      message0: "random from %1",
      args0: [anyInput("X")],
      output: FLOAT,
      style: STYLE.motion,
      tooltip: "A repeatable pseudo-random number between 0 and 1 for each input value",
    },
  ],
  generators: {
    motion_wave: (block, ctx) =>
      typed(
        `(${num(block, ctx, "A", "1.0")} * sin(${num(block, ctx, "X", "0.0")} * ${num(block, ctx, "F", "1.0")} + iTime * ${num(block, ctx, "S", "1.0")}))`,
        FLOAT
      ),
    motion_pulse: (block, ctx) => typed(`(0.5 + 0.5 * sin(iTime * ${num(block, ctx, "S", "1.0")} * 6.28318))`, FLOAT),
    motion_random: (block, ctx) => {
      ctx.useHelper("wdHash");
      const v = ctx.input(block, "X");
      // wdHash has float and vec2 overloads; other widths are converted.
      const type = dimOf(v.type) === 1 ? FLOAT : VEC2;
      return typed(`wdHash(${coerce(v.code, v.type, type)})`, FLOAT);
    },
  },
  category: {
    kind: "category",
    name: "Motion",
    categorystyle: categoryStyleOf(STYLE.motion),
    contents: [
      toolboxBlock("motion_wave", {
        X: shadowNumber(0),
        A: shadowNumber(1),
        F: shadowNumber(1),
        S: shadowNumber(1),
      }),
      toolboxBlock("motion_pulse", { S: shadowNumber(0.5) }),
      toolboxBlock("motion_random", { X: shadowNumber(1) }),
    ],
  },
};
