// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { generateProgram } from "../blockly/generator.js";
import { registerBlocks } from "./index.js";
import { buildFragmentSource, usesFeedback, USER_CODE_LINE_OFFSET, mapErrorLines } from "../glsl/template.js";
import { examples } from "../examples/index.js";
import { recipes } from "../recipes/index.js";

registerBlocks(Blockly);

const load = (blocks) => {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks } }, ws);
  return ws;
};
const final = (COLOR) => ({ type: "out_final", inputs: { COLOR: { block: COLOR } } });
const num = (VALUE) => ({ block: { type: "val_number", fields: { VALUE } } });
const colour = (COLOUR) => ({ block: { type: "color_picker", fields: { COLOUR } } });
const program = (block) => generateProgram(load([final(block)]));
const WHITE = colour("#ffffff");

describe("trail blocks", () => {
  it("trail: max(colour, old picture faded by dt) - pinned", () => {
    const { glsl, usesFeedback } = program({ type: "fx_trail", inputs: { C: WHITE, F: num(0.9) } });
    expect(glsl).toContain("fragColor = vec4(wdTrail(vec3(1.0, 1.0, 1.0), 0.9), 1.0);");
    expect(glsl).toContain(
      "vec3 wdTrail(vec3 c, float fade) {\n  vec3 old = max(wdPrevHere() * wdFadeStep(fade) - iPrevBias, 0.0);\n  return max(c, old);\n}"
    );
    expect(glsl).toContain("pow(clamp(fade, 1e-4, 0.995), clamp(iTimeDelta, 0.0, 0.1) * 60.0)");
    expect(glsl).toContain("texelFetch(iPrev, ivec2(gl_FragCoord.xy), 0)");
    expect(usesFeedback).toBe(true);
  });

  it("trail with nothing plugged in still compiles to safe defaults", () => {
    const { glsl } = program({ type: "fx_trail" });
    expect(glsl).toContain("wdTrail(vec3(1.0), 0.92)");
  });

  it("echo: zoom, turn and shift reach the helper, with the helpers it needs emitted first", () => {
    const { glsl, usesFeedback } = program({
      type: "fx_echo",
      inputs: {
        C: WHITE,
        F: num(0.9),
        Z: num(1.05),
        T: num(0.1),
        S: { block: { type: "val_vec2", inputs: { X: num(0.01), Y: num(0) } } },
      },
    });
    expect(glsl).toContain(
      "wdEcho(vec3(1.0, 1.0, 1.0), ((fragCoord * 2.0 - iResolution.xy) / iResolution.y), 0.9, 1.05, 0.1, vec2(0.01, 0.0))"
    );
    expect(glsl).toContain("vec2 q = wdRotate(p, turn) / max(zoom, 0.05) - shift;");
    const order = ["wdRotate(", "wdFadeStep(float", "vec3 wdPrev(", "vec3 wdEcho("].map((s) => glsl.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order[0]).toBeLessThan(order[3]);
    expect(order[1]).toBeLessThan(order[3]);
    expect(order[2]).toBeLessThan(order[3]);
    expect(usesFeedback).toBe(true);
  });

  it("blur trail: four taps around the pixel, softness limited to 8 pixels", () => {
    const { glsl } = program({ type: "fx_blur_trail", inputs: { C: WHITE, F: num(0.9), B: num(2) } });
    expect(glsl).toContain("wdBlurTrail(vec3(1.0, 1.0, 1.0), 0.9, 2.0)");
    expect(glsl).toContain("clamp(amount, 0.0, 8.0) / iResolution.xy");
    expect(glsl.match(/texture\(iPrev/g)).toHaveLength(4);
  });

  it("previous frame: reads the old picture at a position, default the pixel itself", () => {
    const here = program({ type: "fx_prev_frame" });
    expect(here.glsl).toContain("fragColor = vec4(wdPrev(((fragCoord * 2.0 - iResolution.xy) / iResolution.y)), 1.0);");
    expect(here.glsl).toContain("vec2 inside = step(vec2(0.0), t) * step(t, vec2(1.0));"); // outside the picture: black
    expect(here.usesFeedback).toBe(true);
    const there = program({ type: "fx_prev_frame", inputs: { P: { block: { type: "in_mouse" } } } });
    expect(there.glsl).toContain("wdPrev(((iMouse.xy * 2.0 - iResolution.xy) / iResolution.y))");
  });

  it("any block may use the previous frame (it is just a value), also outside the final colour", () => {
    const ws = load([
      final({ type: "math_op", fields: { OP: "ADD" }, inputs: { A: WHITE, B: { block: { type: "fx_prev_frame" } } } }),
    ]);
    expect(generateProgram(ws).glsl).toMatch(/\(vec3\(1\.0, 1\.0, 1\.0\) \+ wdPrev\(/);
    const loose = load([final(WHITE.block), { type: "fx_trail", inputs: { C: WHITE } }]);
    expect(generateProgram(loose).usesFeedback).toBe(false); // a loose block is not part of the program
  });

  it("programs without trail blocks never mention the previous frame", () => {
    const { glsl, usesFeedback: used } = program({ type: "fx_vignette", inputs: { C: WHITE } });
    expect(used).toBe(false);
    expect(buildFragmentSource(glsl)).not.toMatch(/iPrev|iTimeDelta/);
  });

  it("raw GLSL that mentions iPrev counts as feedback", () => {
    const expr = generateProgram(
      load([final({ type: "raw_glsl_expr", fields: { EXPR: "texture(iPrev, vec2(0.5)).rgb" } })])
    );
    expect(expr.usesFeedback).toBe(true);
    const whole = generateProgram(
      load([
        {
          type: "raw_glsl_shader",
          fields: { CODE: "void mainImage(out vec4 c, in vec2 p) { c = texture(iPrev, p / iResolution.xy); }" },
        },
      ])
    );
    expect(whole.usesFeedback).toBe(true);
  });

  it("every trail block is valid for any input (fade and zoom out of range, empty sockets)", () => {
    for (const type of ["fx_trail", "fx_echo", "fx_blur_trail", "fx_prev_frame"]) {
      const inputs = {
        fx_trail: { F: num(-5) },
        fx_echo: { F: num(7), Z: num(0), T: num(1e6) },
        fx_blur_trail: { F: num(-5), B: num(1000) },
        fx_prev_frame: {},
      }[type];
      const { glsl, diagnostics } = program({ type, inputs });
      expect([...diagnostics.values()]).toEqual([]);
      expect(glsl).not.toMatch(/undefined|NaN|\[object/);
      expect(glsl.split("(").length).toBe(glsl.split(")").length);
    }
  });
});

describe("feedback uniforms in the template", () => {
  const USER = "void mainImage(out vec4 c, in vec2 p) { c = vec4(1.0); }";
  const TRAIL = "void mainImage(out vec4 c, in vec2 p) { c = texture(iPrev, p) * iPrevBias * iTimeDelta; }";

  it("declares iPrev, iPrevBias and iTimeDelta only when the program uses them", () => {
    const plain = buildFragmentSource(USER);
    expect(plain).not.toMatch(/iPrev|iTimeDelta/);
    const withPrev = buildFragmentSource("void mainImage(out vec4 c, in vec2 p) { c = texture(iPrev, p); }");
    expect(withPrev).toContain("uniform sampler2D iPrev;");
    expect(withPrev).not.toContain("iPrevBias");
    expect(withPrev).not.toContain("iTimeDelta");
    const delta = buildFragmentSource("void mainImage(out vec4 c, in vec2 p) { c = vec4(iTimeDelta); }");
    expect(delta).toContain("uniform float iTimeDelta;");
    expect(delta).not.toContain("iPrev");
    const all = buildFragmentSource(TRAIL);
    for (const decl of ["uniform sampler2D iPrev;", "uniform float iPrevBias;", "uniform float iTimeDelta;"])
      expect(all.split(decl)).toHaveLength(2);
  });

  it("iPrev does not match inside iPrevBias, and does not declare things twice", () => {
    expect(usesFeedback("c = vec4(iPrevBias);")).toBe(false);
    expect(usesFeedback("c = texture(iPrev, p);")).toBe(true);
    const own = `uniform sampler2D iPrev;\nuniform float iTimeDelta;\n${TRAIL}`;
    const built = buildFragmentSource(own);
    expect(built.match(/uniform sampler2D iPrev;/g)).toHaveLength(1);
    expect(built.match(/uniform float iTimeDelta;/g)).toHaveLength(1);
  });

  it("keeps user-code line numbers stable, also together with iAudio", () => {
    const both = `${TRAIL.replace("c = ", "c = vec4(iAudio.x) * ")}`;
    for (const source of [USER, TRAIL, both]) {
      const lines = buildFragmentSource(source).split("\n");
      expect(lines.findIndex((l) => l.startsWith("void mainImage")) + 1).toBe(USER_CODE_LINE_OFFSET + 1);
    }
    expect(buildFragmentSource(both)).toContain("uniform vec4 iAudio;");
    // an error on line 1 of the user's code is still reported as line 1
    expect(mapErrorLines(`ERROR: 0:${USER_CODE_LINE_OFFSET + 1}: boom`)).toBe("ERROR: line 1: boom");
  });
});

describe("trail examples and recipes", () => {
  const trailExamples = [
    "comet-trail",
    "light-painting",
    "orbit-trails",
    "echo-tunnel",
    "rainbow-snake",
    "sparkle-fade",
  ];

  it.each(trailExamples)("example %s exists, compiles clean and reads the previous frame", (id) => {
    const example = examples.find((e) => e.id === id);
    expect(example, id).toBeDefined();
    const ws = new Blockly.Workspace();
    Blockly.serialization.workspaces.load(example.workspace, ws);
    const result = generateProgram(ws);
    expect([...result.diagnostics.values()]).toEqual([]);
    expect(result.usesFeedback).toBe(true);
    expect(buildFragmentSource(result.glsl)).toContain("uniform sampler2D iPrev;");
    expect(result.glsl).not.toMatch(/undefined|NaN|\[object/);
    ws.dispose();
  });

  it("the mouse examples use the mouse, and painting uses the button", () => {
    const glslOf = (id) => {
      const ws = new Blockly.Workspace();
      Blockly.serialization.workspaces.load(examples.find((e) => e.id === id).workspace, ws);
      return generateProgram(ws).glsl;
    };
    expect(glslOf("comet-trail")).toContain("iMouse.xy");
    expect(glslOf("light-painting")).toContain("iMouse.w");
    expect(examples.find((e) => e.id === "comet-trail").name).toMatch(/mouse/i);
    expect(examples.find((e) => e.id === "light-painting").name).toMatch(/drag/i);
  });

  it("has the three new recipes, as fragments that read the previous frame", () => {
    for (const id of ["comet", "glow-painter", "echo-tunnel"]) {
      const recipe = recipes.find((r) => r.id === id);
      expect(recipe, id).toBeDefined();
      const result = generateProgram(load([final(recipe.blocks[0])]));
      expect(result.usesFeedback, id).toBe(true);
    }
  });
});
