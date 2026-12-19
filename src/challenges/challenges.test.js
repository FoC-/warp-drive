// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { challenges, challengeById, nextChallenge } from "./index.js";
import { evaluateCheck, validateCheck } from "./check.js";
import { generateProgram } from "../blockly/generator.js";
import { registerBlocks } from "../blocks/index.js";

registerBlocks(Blockly);

const clone = (x) => structuredClone(x);
const b = (type, fields, inputs) => ({ type, ...(fields ? { fields } : {}), ...(inputs ? { inputs } : {}) });
const w = (block) => ({ block });
const num = (VALUE) => b("val_number", { VALUE });
const colour = (COLOUR) => b("color_picker", { COLOUR });

/** All blocks of a serialized state, depth first. */
function all(state) {
  const out = [];
  const todo = [...state.blocks.blocks];
  while (todo.length) {
    const block = todo.shift();
    out.push(block);
    if (block.next?.block) todo.push(block.next.block);
    for (const input of Object.values(block.inputs ?? {})) if (input.block) todo.push(input.block);
  }
  return out;
}
const first = (state, type) => all(state).find((x) => x.type === type);
const plug = (block, input, child) => {
  block.inputs ??= {};
  block.inputs[input] = w(child);
};

/** Known good solutions: what a player would do with the blocks, applied to the starting state. */
const SOLUTIONS = {
  "make-it-yours": (s) => {
    const numbers = all(s).filter((x) => x.type === "val_number");
    numbers.slice(0, 3).forEach((n, i) => (n.fields.VALUE = n.fields.VALUE + 0.1 * (i + 1)));
    first(s, "color_picker").fields.COLOUR = "#00ff88";
  },
  "wake-it-up": (s) => plug(first(s, "shape_circle"), "R", b("motion_pulse", null, { S: w(num(0.5)) })),
  "follow-me": (s) => {
    const mouse = (COMPONENT) => b("val_get", { COMPONENT }, { V: w(b("in_mouse")) });
    plug(first(s, "shape_circle"), "P", b("tf_translate", null, { X: w(mouse("X")), Y: w(mouse("Y")) }));
  },
  "pattern-maker": (s) => plug(first(s, "shape_circle"), "P", b("tf_repeat", null, { S: w(num(0.5)) })),
  "spin-city": (s) =>
    plug(
      first(s, "shape_box"),
      "P",
      b("warp_swirl", null, { P: w(b("tf_rotate", null, { A: w(b("in_time")) })), A: w(num(3)) })
    ),
  "design-a-flag": (s) => {
    const stripes = b("math_mix", null, { A: w(colour("#ffffff")), B: w(colour("#d7263d")), T: w(b("pat_stripes")) });
    const star = b("shape_fill", null, { D: w(b("shape_star")), C: w(colour("#ffd23f")) });
    plug(first(s, "out_final"), "COLOR", b("math_op", { OP: "ADD" }, { A: w(stripes), B: w(star) }));
  },
  "rainbow-rings": (s) =>
    plug(
      first(s, "color_palette"),
      "T",
      b("math_op", { OP: "MUL" }, { A: w(b("math_length", null, { A: w(b("in_uv")) })), B: w(num(3)) })
    ),
  "comet-tail": (s) => {
    const out = first(s, "out_final");
    plug(out, "COLOR", b("fx_trail", null, { C: w(out.inputs.COLOR.block), F: w(num(0.93)) }));
  },
  "mirror-world": (s) => {
    // The mirror goes INSIDE the move block: abs(uv) - offset puts a star in every corner.
    plug(first(s, "tf_translate"), "P", b("tf_mirror"));
  },
};

const program = (workspace) => {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(clone(workspace), ws);
  const result = generateProgram(ws);
  const state = Blockly.serialization.workspaces.save(ws);
  ws.dispose();
  return { ...result, state };
};

describe("challenge files", () => {
  it("has the nine missions in the planned order", () => {
    expect(challenges.map((c) => c.id)).toEqual([
      "make-it-yours",
      "wake-it-up",
      "follow-me",
      "pattern-maker",
      "spin-city",
      "design-a-flag",
      "rainbow-rings",
      "mirror-world",
      "comet-tail",
    ]);
    expect(new Set(challenges.map((c) => c.order)).size).toBe(9);
  });

  it.each(challenges.map((c) => [c.id, c]))("%s is complete and well formed", (_id, c) => {
    expect(c.title.length).toBeGreaterThan(2);
    expect(c.goal).toMatch(/[.!?]$/);
    expect(c.goal.split(/[.!?] /).length).toBe(1); // one sentence
    expect(c.hint.length).toBeGreaterThan(20);
    expect([1, 2, 3]).toContain(c.difficulty);
    expect(validateCheck(c.check)).toEqual([]);
    expect(SOLUTIONS[c.id], "a known good solution in this test").toBeTypeOf("function");
  });

  it.each(challenges.map((c) => [c.id, c]))("%s: the start compiles and does not already win", (_id, c) => {
    const { glsl, diagnostics, state } = program(c.workspace);
    expect(glsl).toContain("fragColor =");
    expect(glsl).not.toMatch(/undefined|NaN|\[object/);
    expect([...diagnostics.values()]).toEqual([]);
    expect(evaluateCheck(c.check, { state, start: c.workspace, glsl })).toBe(false);
  });

  it.each(challenges.map((c) => [c.id, c]))("%s: the known solution compiles and passes the check", (_id, c) => {
    const solved = clone(c.workspace);
    SOLUTIONS[c.id](solved);
    const { glsl, diagnostics, state } = program(solved);
    expect([...diagnostics.values()]).toEqual([]);
    expect(glsl).not.toMatch(/undefined|NaN|\[object/);
    expect(glsl.split("(").length).toBe(glsl.split(")").length);
    expect(evaluateCheck(c.check, { state, start: c.workspace, glsl })).toBe(true);
  });

  it("do not tell the answer in the visible text", () => {
    for (const c of challenges) {
      expect(`${c.goal} ${c.title}`).not.toMatch(/tf_|_|plug .* into/i);
    }
  });

  it("finds and orders challenges", () => {
    expect(challengeById("wake-it-up").title).toBe("Wake it up");
    expect(challengeById("nope")).toBeUndefined();
    expect(nextChallenge("make-it-yours").id).toBe("wake-it-up");
    expect(nextChallenge("mirror-world").id).toBe("comet-tail");
    expect(nextChallenge("comet-tail")).toBeUndefined();
  });
});

describe("comet tail challenge", () => {
  const c = challengeById("comet-tail");
  const run = (edit) => {
    const s = clone(c.workspace);
    edit(s);
    const { glsl, state } = program(s);
    return evaluateCheck(c.check, { state, start: c.workspace, glsl });
  };
  const wrap = (s, type) => {
    const out = first(s, "out_final");
    plug(out, "COLOR", b(type, null, { C: w(out.inputs.COLOR.block) }));
  };

  it("accepts any of the three trail blocks under Final color, and nothing less", () => {
    for (const type of ["fx_trail", "fx_echo", "fx_blur_trail"])
      expect(
        run((s) => wrap(s, type)),
        type
      ).toBe(true);
    expect(run(() => {})).toBe(false);
    expect(run((s) => wrap(s, "fx_vignette"))).toBe(false);
  });

  it("does not count a trail block lying loose next to the program", () => {
    expect(run((s) => s.blocks.blocks.push(b("fx_trail", null, { C: w(colour("#ffffff")) })))).toBe(false);
  });

  it("needs something that moves", () => {
    const still = clone(c.workspace);
    plug(first(still, "shape_circle"), "P", b("in_uv"));
    wrap(still, "fx_trail");
    const { glsl, state } = program(still);
    expect(evaluateCheck(c.check, { state, start: c.workspace, glsl })).toBe(false);
  });
});

describe("challenge checks are not fooled by partial work", () => {
  const by = (id) => challengeById(id);
  const run = (id, edit) => {
    const c = by(id);
    const s = clone(c.workspace);
    edit(s);
    const { glsl, state } = program(s);
    return evaluateCheck(c.check, { state, start: c.workspace, glsl });
  };

  it("make-it-yours needs three numbers AND a colour", () => {
    const two = (s) =>
      all(s)
        .filter((x) => x.type === "val_number")
        .slice(0, 2)
        .forEach((n) => (n.fields.VALUE += 1));
    expect(run("make-it-yours", two)).toBe(false);
    expect(
      run("make-it-yours", (s) => {
        two(s);
        first(s, "color_picker").fields.COLOUR = "#123456";
      })
    ).toBe(false);
    expect(
      run("make-it-yours", (s) => {
        all(s)
          .filter((x) => x.type === "val_number")
          .slice(0, 3)
          .forEach((n) => (n.fields.VALUE += 1));
      })
    ).toBe(false); // no colour yet
  });

  it("wake-it-up needs time INSIDE the radius, not just anywhere", () => {
    expect(run("wake-it-up", (s) => plug(first(s, "shape_fill"), "S", b("in_time")))).toBe(false);
    expect(
      run("wake-it-up", (s) =>
        plug(first(s, "shape_circle"), "R", b("math_fn1", { FN: "sin" }, { A: w(b("in_time")) }))
      )
    ).toBe(true);
  });

  it("a loose block lying next to the program does not count", () => {
    const c = by("pattern-maker");
    const s = clone(c.workspace);
    s.blocks.blocks.push(b("tf_repeat", null, { S: w(num(1)) }));
    const { glsl, state } = program(s);
    expect(evaluateCheck(c.check, { state, start: c.workspace, glsl })).toBe(false);
  });

  it("follow-me needs the mouse in a shape, spin-city needs both rotate-with-time and swirl", () => {
    expect(
      run("follow-me", (s) =>
        plug(
          first(s, "shape_glow"),
          "C",
          b("val_vec3", null, { X: w(b("val_get", { COMPONENT: "X" }, { V: w(b("in_mouse")) })) })
        )
      )
    ).toBe(false);
    expect(
      run("spin-city", (s) => plug(first(s, "shape_box"), "P", b("tf_rotate", null, { A: w(b("in_time")) })))
    ).toBe(false); // no swirl
    expect(
      run("spin-city", (s) =>
        plug(first(s, "shape_box"), "P", b("warp_swirl", null, { P: w(b("tf_rotate", null, { A: w(num(1)) })) }))
      )
    ).toBe(false); // rotate without time
  });

  it("mirror-world accepts a kaleidoscope too, but only inside the move block (the other way round shows one star)", () => {
    expect(
      run("mirror-world", (s) => plug(first(s, "tf_translate"), "P", b("tf_kaleidoscope", null, { N: w(num(6)) })))
    ).toBe(true);
    expect(
      run("mirror-world", (s) => {
        const star = first(s, "shape_star");
        plug(star, "P", b("tf_mirror", null, { P: w(star.inputs.P.block) }));
      })
    ).toBe(false);
  });
});
