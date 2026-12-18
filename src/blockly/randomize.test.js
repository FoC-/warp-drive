// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { describeFields, randomColour, randomNumber, randomizeState } from "./randomize.js";
import { generateGlsl } from "./generator.js";
import { registerBlocks } from "../blocks/index.js";
import { examples } from "../examples/index.js";

registerBlocks(Blockly);

/** Small deterministic PRNG (mulberry32). */
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe("randomize helpers", () => {
  it("colours are valid #rrggbb", () => {
    const rng = seeded(1);
    for (let i = 0; i < 50; i++) expect(randomColour(rng)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("numbers respect limits and precision", () => {
    const rng = seeded(2);
    for (let i = 0; i < 100; i++) {
      const n = randomNumber(900, { min: -1000, max: 1000, precision: 0.5 }, rng);
      expect(n).toBeGreaterThanOrEqual(-1000);
      expect(n).toBeLessThanOrEqual(1000);
      expect(n % 0.5).toBeCloseTo(0, 6);
    }
  });

  it("describeFields covers the blocks we randomize", () => {
    const f = describeFields();
    expect(f.val_number.VALUE.kind).toBe("number");
    expect(f.color_picker.COLOUR.kind).toBe("colour");
    expect(f.math_op.OP.options).toEqual(["ADD", "SUB", "MUL", "DIV"]);
  });
});

describe("randomizeState", () => {
  it("does not mutate its input and keeps block structure", () => {
    const ex = examples.find((e) => e.id === "rings").workspace;
    const before = JSON.stringify(ex);
    const out = randomizeState(ex, seeded(3));
    expect(JSON.stringify(ex)).toBe(before);
    const shape = (s) => JSON.stringify(s, (k, v) => (k === "fields" ? undefined : v));
    expect(shape(out)).toBe(shape(ex));
    expect(JSON.stringify(out)).not.toBe(before);
  });

  it("always yields loadable workspaces that generate clean GLSL (5 seeds x every example)", () => {
    for (const ex of examples) {
      for (let seed = 1; seed <= 5; seed++) {
        const ws = new Blockly.Workspace();
        Blockly.serialization.workspaces.load(randomizeState(ex.workspace, seeded(seed)), ws);
        const code = generateGlsl(ws);
        expect(code, `${ex.id}#${seed}`).toContain("void mainImage");
        expect(code, `${ex.id}#${seed}`).not.toMatch(/undefined|NaN|Infinity|\[object/);
      }
    }
  });
});
