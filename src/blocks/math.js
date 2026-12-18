import { FLOAT } from "../glsl/types.js";
import {
  ANY,
  anyInput,
  blockDef,
  categoryStyleOf,
  shadowNumber,
  STYLE,
  toolboxBlock,
  typed,
  valueInput,
} from "./def.js";

const dropdown = (name, options) => ({
  type: "field_dropdown",
  name,
  options: options.map(([label, value]) => [label, value]),
});

const OPS = { ADD: "+", SUB: "-", MUL: "*", DIV: "/" };
const FN1 = ["sin", "cos", "abs", "fract", "floor", "sqrt", "sign"];
const FN2 = ["min", "max", "pow", "mod"];

/**
 * Math blocks are polymorphic: the result type is the widest input type, and
 * narrower inputs are promoted (see glsl/types.js coerce).
 * @type {import("./def.js").BlockModule}
 */
export const math = {
  definitions: [
    {
      type: "math_op",
      message0: "%1 %2 %3",
      args0: [
        anyInput("A"),
        dropdown("OP", [
          ["+", "ADD"],
          ["−", "SUB"],
          ["×", "MUL"],
          ["÷", "DIV"],
        ]),
        anyInput("B"),
      ],
      inputsInline: true,
      output: ANY,
      style: STYLE.math,
      tooltip: "Arithmetic. Dividing by zero is safe.",
    },
    {
      type: "math_fn1",
      message0: "%1 %2",
      args0: [
        dropdown(
          "FN",
          FN1.map((f) => [f, f])
        ),
        anyInput("A"),
      ],
      inputsInline: true,
      output: ANY,
      style: STYLE.math,
      tooltip: "Apply a math function to every component",
    },
    {
      type: "math_fn2",
      message0: "%1 of %2 and %3",
      args0: [
        dropdown(
          "FN",
          FN2.map((f) => [f, f])
        ),
        anyInput("A"),
        anyInput("B"),
      ],
      inputsInline: true,
      output: ANY,
      style: STYLE.math,
      tooltip: "min, max, power or remainder",
    },
    blockDef({
      type: "math_clamp",
      title: "clamp",
      rows: [
        ["value", anyInput("X")],
        ["min", anyInput("LO")],
        ["max", anyInput("HI")],
      ],
      output: ANY,
      style: STYLE.math,
      tooltip: "Keep a value inside a range",
    }),
    blockDef({
      type: "math_mix",
      title: "mix",
      rows: [
        ["from", anyInput("A")],
        ["to", anyInput("B")],
        ["amount", anyInput("T")],
      ],
      output: ANY,
      style: STYLE.math,
      tooltip: "Blend from the first value (amount 0) to the second (amount 1)",
    }),
    blockDef({
      type: "math_smoothstep",
      title: "smoothstep",
      rows: [
        ["from", anyInput("E0")],
        ["to", anyInput("E1")],
        ["at", anyInput("X")],
      ],
      output: ANY,
      style: STYLE.math,
      tooltip: "Smooth 0-to-1 ramp between two edges",
    }),
    blockDef({
      type: "math_step",
      title: "step",
      rows: [
        ["edge", anyInput("E")],
        ["value", anyInput("X")],
      ],
      output: ANY,
      style: STYLE.math,
      tooltip: "0 until the value reaches the edge, then 1",
    }),
    blockDef({
      type: "math_select",
      title: "if",
      rows: [
        ["a", valueInput("A")],
        ["is bigger than", valueInput("B")],
        ["then", anyInput("X")],
        ["else", anyInput("Y")],
      ],
      output: ANY,
      style: STYLE.math,
      tooltip: "Pick the first value when a > b, otherwise the second",
    }),
    {
      type: "math_length",
      message0: "length of %1",
      args0: [anyInput("A")],
      output: FLOAT,
      style: STYLE.math,
      tooltip: "Distance from zero",
    },
    {
      type: "math_distance",
      message0: "distance %1 to %2",
      args0: [anyInput("A"), anyInput("B")],
      inputsInline: true,
      output: FLOAT,
      style: STYLE.math,
      tooltip: "Distance between two points",
    },
    {
      type: "math_dot",
      message0: "dot %1 · %2",
      args0: [anyInput("A"), anyInput("B")],
      inputsInline: true,
      output: FLOAT,
      style: STYLE.math,
      tooltip: "Dot product",
    },
    {
      type: "math_normalize",
      message0: "normalize %1",
      args0: [anyInput("A")],
      output: ANY,
      style: STYLE.math,
      tooltip: "Scale a vector to length 1",
    },
  ],
  generators: {
    math_op: (block, ctx) => {
      const { codes, type } = ctx.unified(block, ["A", "B"]);
      const op = block.getFieldValue("OP");
      if (op === "DIV") {
        ctx.useHelper("wdDiv");
        return typed(`wdDiv(${codes[0]}, ${codes[1]})`, type);
      }
      return typed(`(${codes[0]} ${OPS[op] ?? "+"} ${codes[1]})`, type);
    },
    math_fn1: (block, ctx) => {
      const a = ctx.input(block, "A");
      const fn = FN1.includes(block.getFieldValue("FN")) ? block.getFieldValue("FN") : "sin";
      // sqrt of a negative number is undefined in GLSL, so take abs first.
      const arg = fn === "sqrt" ? `abs(${a.code})` : a.code;
      return typed(`${fn}(${arg})`, a.type);
    },
    math_fn2: (block, ctx) => {
      const { codes, type } = ctx.unified(block, ["A", "B"]);
      const fn = FN2.includes(block.getFieldValue("FN")) ? block.getFieldValue("FN") : "min";
      if (fn === "mod") {
        ctx.useHelper("wdMod");
        return typed(`wdMod(${codes[0]}, ${codes[1]})`, type);
      }
      // pow of a negative base is undefined in GLSL, so take abs first.
      const first = fn === "pow" ? `abs(${codes[0]})` : codes[0];
      return typed(`${fn}(${first}, ${codes[1]})`, type);
    },
    math_clamp: (block, ctx) => {
      const { codes, type } = ctx.unified(block, ["X", "LO", "HI"]);
      return typed(`clamp(${codes.join(", ")})`, type);
    },
    math_mix: (block, ctx) => {
      const { codes, type } = ctx.unified(block, ["A", "B", "T"]);
      return typed(`mix(${codes.join(", ")})`, type);
    },
    math_smoothstep: (block, ctx) => {
      const { codes, type } = ctx.unified(block, ["E0", "E1", "X"]);
      return typed(`smoothstep(${codes[0]}, ${codes[1]}, ${codes[2]})`, type);
    },
    math_step: (block, ctx) => {
      const { codes, type } = ctx.unified(block, ["E", "X"]);
      return typed(`step(${codes[0]}, ${codes[1]})`, type);
    },
    math_select: (block, ctx) => {
      const { codes, type } = ctx.unified(block, ["X", "Y"]);
      const a = ctx.input(block, "A", { type: FLOAT }).code;
      const b = ctx.input(block, "B", { type: FLOAT }).code;
      return typed(`((${a} > ${b}) ? ${codes[0]} : ${codes[1]})`, type);
    },
    math_length: (block, ctx) => typed(`length(${ctx.input(block, "A").code})`, FLOAT),
    math_distance: (block, ctx) => {
      const { codes } = ctx.unified(block, ["A", "B"]);
      return typed(`distance(${codes[0]}, ${codes[1]})`, FLOAT);
    },
    math_dot: (block, ctx) => {
      const { codes } = ctx.unified(block, ["A", "B"]);
      return typed(`dot(${codes[0]}, ${codes[1]})`, FLOAT);
    },
    math_normalize: (block, ctx) => {
      const a = ctx.input(block, "A");
      ctx.useHelper("wdNormalize");
      return typed(`wdNormalize(${a.code})`, a.type);
    },
  },
  category: {
    kind: "category",
    name: "Math",
    categorystyle: categoryStyleOf(STYLE.math),
    contents: [
      toolboxBlock("math_op", { A: shadowNumber(1), B: shadowNumber(2) }),
      toolboxBlock("math_fn1", { A: shadowNumber(0) }),
      toolboxBlock("math_fn2", { A: shadowNumber(0), B: shadowNumber(1) }),
      toolboxBlock("math_clamp", { X: shadowNumber(0.5), LO: shadowNumber(0), HI: shadowNumber(1) }),
      toolboxBlock("math_mix", { A: shadowNumber(0), B: shadowNumber(1), T: shadowNumber(0.5) }),
      toolboxBlock("math_smoothstep", {
        E0: shadowNumber(0),
        E1: shadowNumber(1),
        X: shadowNumber(0.5),
      }),
      toolboxBlock("math_step", { E: shadowNumber(0.5), X: shadowNumber(0.3) }),
      toolboxBlock("math_select", { A: shadowNumber(1), B: shadowNumber(0), X: shadowNumber(1), Y: shadowNumber(0) }),
      toolboxBlock("math_length"),
      toolboxBlock("math_distance"),
      toolboxBlock("math_dot"),
      toolboxBlock("math_normalize"),
    ],
  },
};
