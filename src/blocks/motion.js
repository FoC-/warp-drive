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
    blockDef({
      type: "motion_ease",
      title: "ease",
      rows: [["value", valueInput("X")]],
      output: FLOAT,
      style: STYLE.motion,
      tooltip: "Smooth in-and-out curve: keeps the value between 0 and 1, slow at both ends",
    }),
    blockDef({
      type: "motion_bounce",
      title: "bounce",
      rows: [["speed", valueInput("S")]],
      output: FLOAT,
      style: STYLE.motion,
      tooltip: "Like a bouncing ball: 0 → 1 → 0 in a parabola, speed bounces per second",
    }),
    blockDef({
      type: "motion_spin",
      title: "spin",
      rows: [["turns per second", valueInput("S")]],
      output: FLOAT,
      style: STYLE.motion,
      tooltip: "An angle in radians that grows with time: time × speed × 2π",
    }),
    blockDef({
      type: "motion_orbit",
      title: "orbit",
      rows: [
        ["around", valueInput("C", VEC2)],
        ["radius", valueInput("R")],
        ["speed", valueInput("S")],
      ],
      output: VEC2,
      style: STYLE.motion,
      tooltip: "A point that circles around a center: center + radius × (cos, sin) of time × speed",
    }),
    blockDef({
      type: "motion_shake",
      title: "shake",
      rows: [
        ["amount", valueInput("A")],
        ["jumps per second", valueInput("R")],
      ],
      output: VEC2,
      style: STYLE.motion,
      tooltip: "A random jitter (x, y) between -amount and +amount that changes a few times a second",
    }),
    blockDef({
      type: "motion_tick",
      title: "tick",
      rows: [["steps per second", valueInput("S")]],
      output: FLOAT,
      style: STYLE.motion,
      tooltip: "Time in whole steps: floor(time × steps per second), counts 0, 1, 2, 3 …",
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
    motion_ease: (block, ctx) => {
      ctx.useHelper("wdEase");
      return typed(`wdEase(${num(block, ctx, "X", "0.5")})`, FLOAT);
    },
    motion_bounce: (block, ctx) => {
      const f = `fract(iTime * ${num(block, ctx, "S", "1.0")})`;
      return typed(`(4.0 * ${f} * (1.0 - ${f}))`, FLOAT);
    },
    motion_spin: (block, ctx) => typed(`(iTime * ${num(block, ctx, "S", "0.25")} * 6.28318)`, FLOAT),
    motion_orbit: (block, ctx) => {
      const center = ctx.input(block, "C", { type: VEC2, fallback: "vec2(0.0)" }).code;
      const a = `(iTime * ${num(block, ctx, "S", "1.0")})`;
      return typed(`(${center} + ${num(block, ctx, "R", "0.5")} * vec2(cos(${a}), sin(${a})))`, VEC2);
    },
    motion_shake: (block, ctx) => {
      ctx.useHelper("wdShake");
      return typed(`wdShake(${num(block, ctx, "A", "0.03")}, ${num(block, ctx, "R", "20.0")})`, VEC2);
    },
    motion_tick: (block, ctx) => typed(`floor(iTime * ${num(block, ctx, "S", "2.0")})`, FLOAT),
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
      toolboxBlock("motion_ease", { X: shadowNumber(0.5) }),
      toolboxBlock("motion_bounce", { S: shadowNumber(0.7) }),
      toolboxBlock("motion_spin", { S: shadowNumber(0.25) }),
      toolboxBlock("motion_orbit", { R: shadowNumber(0.4), S: shadowNumber(1) }),
      toolboxBlock("motion_shake", { A: shadowNumber(0.03), R: shadowNumber(20) }),
      toolboxBlock("motion_tick", { S: shadowNumber(2) }),
      toolboxBlock("motion_random", { X: shadowNumber(1) }),
    ],
  },
};
