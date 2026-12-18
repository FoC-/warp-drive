// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { generateProgram } from "../blockly/generator.js";
import { registerBlocks, modules } from "../blocks/index.js";
import { buildFragmentSource } from "../glsl/template.js";
import { examples } from "../examples/index.js";
import { recipes } from "../recipes/index.js";
import { blocks as helpBlocks } from "../help/content.js";

registerBlocks(Blockly);

const load = (blocks) => {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks } }, ws);
  return ws;
};
const final = (COLOR) => ({ type: "out_final", inputs: { COLOR: { block: COLOR } } });

describe("sound blocks", () => {
  it.each([
    ["in_sound", "iAudio.x"],
    ["in_bass", "iAudio.y"],
    ["in_mid", "iAudio.z"],
    ["in_treble", "iAudio.w"],
  ])("%s reads %s and marks the program as using sound", (type, code) => {
    const { glsl, usesAudio } = generateProgram(load([final({ type })]));
    expect(glsl).toContain(`vec4(vec3(${code}), 1.0)`);
    expect(usesAudio).toBe(true);
    expect(buildFragmentSource(glsl)).toContain("uniform vec4 iAudio;");
  });

  it("programs without sound blocks do not mention iAudio", () => {
    const { glsl, usesAudio } = generateProgram(load([final({ type: "in_time" })]));
    expect(usesAudio).toBe(false);
    expect(buildFragmentSource(glsl)).not.toContain("iAudio");
  });

  it("raw code may read iAudio too (expression and whole shader)", () => {
    const expr = generateProgram(load([final({ type: "raw_glsl_expr", fields: { EXPR: "vec3(iAudio.y)" } })]));
    expect(expr.usesAudio).toBe(true);
    const raw = generateProgram(
      load([
        { type: "raw_glsl_shader", fields: { CODE: "void mainImage(out vec4 c, in vec2 p) { c = vec4(iAudio.x); }" } },
      ])
    );
    expect(raw.usesAudio).toBe(true);
  });

  it("are in the Sensors toolbox and have friendly help", () => {
    const inputs = modules.find((m) => m.category.name === "Inputs");
    const types = inputs.category.contents.map((c) => c.type);
    for (const t of ["in_sound", "in_bass", "in_mid", "in_treble"]) {
      expect(types).toContain(t);
      expect(helpBlocks[t].what).toMatch(/microphone|demo/i);
    }
  });

  it("the sound example and recipe use sound and compile cleanly", () => {
    const example = examples.find((e) => e.id === "sound-pulse");
    expect(example.name).toBe("Sound pulse (turn on the mic)");
    const ws = new Blockly.Workspace();
    Blockly.serialization.workspaces.load(example.workspace, ws);
    const p = generateProgram(ws);
    expect(p.usesAudio).toBe(true);
    expect(p.glsl).toContain("iAudio.y"); // bass
    expect([...p.diagnostics.values()]).toEqual([]);
    const recipe = recipes.find((r) => r.id === "beat-ring");
    expect(JSON.stringify(recipe.blocks)).toContain("in_bass");
  });
});
