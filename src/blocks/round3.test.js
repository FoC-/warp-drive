// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { generateGlsl } from "../blockly/generator.js";
import { HELPERS } from "../glsl/helpers.js";
import { modules, registerBlocks } from "./index.js";

registerBlocks(Blockly);

const n = (v) => ({ type: "val_number", fields: { VALUE: v } });
const blk = (type, inputs = {}, fields) => ({
  type,
  ...(fields ? { fields } : {}),
  inputs: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, { block: v }])),
});

/** Generate GLSL for `final color <expr>` and collapse whitespace. */
function gen(expr) {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(
    { blocks: { languageVersion: 0, blocks: [blk("out_final", { COLOR: expr })] } },
    ws
  );
  return generateGlsl(ws).replace(/\s+/g, " ");
}

const UV = "((fragCoord * 2.0 - iResolution.xy) / iResolution.y)";
const fillOf = (d) => blk("shape_fill", { D: d });
const asPos = (t) => blk("shape_circle", { P: t });

describe("new shapes", () => {
  it("rounded box, triangle, polygon, star, heart, moon, cross", () => {
    expect(gen(fillOf(blk("shape_round_box", { W: n(1), H: n(2), R: n(0.5) })))).toContain(
      `wdRoundBox(${UV}, vec2(1.0, 2.0), 0.5)`
    );
    expect(gen(fillOf(blk("shape_triangle", { R: n(0.7) })))).toContain(`wdPolygon(${UV}, 0.7, 3.0)`);
    expect(gen(fillOf(blk("shape_polygon", { R: n(0.7), N: n(8) })))).toContain(`wdPolygon(${UV}, 0.7, 8.0)`);
    expect(gen(fillOf(blk("shape_star", { R: n(1), N: n(5), I: n(0.4) })))).toContain(`wdStar(${UV}, 1.0, 5.0, 0.4)`);
    expect(gen(fillOf(blk("shape_heart", { S: n(0.6) })))).toContain(`wdHeart(${UV}, 0.6)`);
    expect(gen(fillOf(blk("shape_moon", { R: n(1), B: n(0.3) })))).toContain(`wdMoon(${UV}, 1.0, 0.3)`);
    const cross = gen(fillOf(blk("shape_cross", { S: n(1), T: n(0.2) })));
    expect(cross).toContain(`wdCross(${UV}, 1.0, 0.2)`);
    // dependencies come first
    expect(cross.indexOf("float wdBox(")).toBeLessThan(cross.indexOf("float wdCross("));
  });
  it("use a connected position", () => {
    expect(gen(fillOf(blk("shape_star", { P: blk("in_pixel") })))).toContain("wdStar(fragCoord, 0.5, 5.0, 0.45)");
  });
});

describe("patterns", () => {
  it("stripes, checker, dots, grid", () => {
    const s = gen(blk("pat_stripes", { A: n(1), W: n(0.2) }));
    expect(s).toContain(`wdStripes(${UV}, 1.0, 0.2)`);
    expect(s.indexOf("vec2 wdRotate(")).toBeLessThan(s.indexOf("float wdStripes("));
    expect(gen(blk("pat_checker", { S: n(0.5) }))).toContain(`wdChecker(${UV}, 0.5)`);
    expect(gen(blk("pat_dots", { S: n(0.4), R: n(0.2) }))).toContain(`wdDots(${UV}, 0.4, 0.2)`);
    expect(gen(blk("pat_grid", { S: n(0.5), T: n(0.02) }))).toContain(`wdGridLines(${UV}, 0.5, 0.02)`);
  });
  it("waves and cells animate with time", () => {
    expect(gen(blk("pat_waves", { S: n(5), T: n(2) }))).toContain(`wdWaves(${UV}, 5.0, iTime * 2.0)`);
    expect(gen(blk("pat_cells", { S: n(3), T: n(0.5) }))).toContain(`wdCells(${UV} * 3.0, iTime * 0.5)`);
  });
  it("noise, cloudy noise and random per tile pull in their helpers", () => {
    const noise = gen(blk("pat_noise", { S: n(6) }));
    expect(noise).toContain(`wdNoise(${UV} * 6.0)`);
    expect(noise).toContain("float wdHash(vec2 p)");
    const fbm = gen(blk("pat_fbm", { S: n(2), N: n(3) }));
    expect(fbm).toContain(`wdFbm(${UV} * 2.0, 3.0)`);
    expect(fbm).toContain("float wdNoise(vec2 p)");
    expect(fbm).toContain("for (int i = 0; i < 6; i++)");
    expect(gen(blk("pat_random_tile", { S: n(5) }))).toContain(`wdHash(floor(${UV} * 5.0))`);
  });
});

describe("warps", () => {
  it("twist, swirl, bulge, pixelate", () => {
    expect(gen(asPos(blk("warp_twist", { A: n(2) })))).toContain(`wdTwist(${UV}, 2.0)`);
    expect(gen(asPos(blk("warp_swirl", { A: n(3) })))).toContain(`wdSwirl(${UV}, 3.0)`);
    expect(gen(asPos(blk("warp_bulge", { A: n(0.4) })))).toContain(`wdBulge(${UV}, 0.4)`);
    expect(gen(asPos(blk("warp_pixelate", { S: n(0.2) })))).toContain(`wdPixelate(${UV}, 0.2)`);
  });
  it("ripple moves with time and warps chain", () => {
    expect(gen(asPos(blk("warp_ripple", { S: n(0.1), F: n(10), T: n(2) })))).toContain(
      `wdRipple(${UV}, 0.1, 10.0, iTime * 2.0)`
    );
    expect(gen(asPos(blk("warp_twist", { P: blk("warp_pixelate", { S: n(1) }), A: n(2) })))).toContain(
      `wdTwist(wdPixelate(${UV}, 1.0), 2.0)`
    );
  });
});

describe("effects", () => {
  const color = blk("color_picker", {}, { COLOUR: "#ff0000" });
  it("vignette, posterize, invert, contrast, hue shift, scanlines", () => {
    expect(gen(blk("fx_vignette", { C: color, S: n(0.5) }))).toContain(`wdVignette(vec3(1.0, 0.0, 0.0), ${UV}, 0.5)`);
    expect(gen(blk("fx_posterize", { C: color, N: n(3) }))).toContain("wdPosterize(vec3(1.0, 0.0, 0.0), 3.0)");
    expect(gen(blk("fx_invert", { C: color }))).toContain("(vec3(1.0) - vec3(1.0, 0.0, 0.0))");
    expect(gen(blk("fx_contrast", { C: color, A: n(2) }))).toContain(
      "clamp((vec3(1.0, 0.0, 0.0) - 0.5) * 2.0 + 0.5, 0.0, 1.0)"
    );
    expect(gen(blk("fx_hue_shift", { C: color, A: n(0.5) }))).toContain("wdHueShift(vec3(1.0, 0.0, 0.0), 0.5)");
    expect(gen(blk("fx_scanlines", { C: color, L: n(80), S: n(0.3) }))).toContain(
      `wdScanlines(vec3(1.0, 0.0, 0.0), ${UV}, 80.0, 0.3)`
    );
  });
  it("accept a plain number as the color (promoted to grey)", () => {
    expect(gen(blk("fx_invert", { C: n(0.25) }))).toContain("(vec3(1.0) - vec3(0.25))");
  });
});

describe("motion", () => {
  it("ease, bounce, spin, orbit, shake, tick", () => {
    expect(gen(blk("motion_ease", { X: n(0.3) }))).toContain("wdEase(0.3)");
    expect(gen(blk("motion_bounce", { S: n(2) }))).toContain("(4.0 * fract(iTime * 2.0) * (1.0 - fract(iTime * 2.0)))");
    expect(gen(blk("motion_spin", { S: n(0.5) }))).toContain("(iTime * 0.5 * 6.28318)");
    expect(gen(asPos(blk("motion_orbit", { R: n(0.4), S: n(2) })))).toContain(
      "(vec2(0.0) + 0.4 * vec2(cos((iTime * 2.0)), sin((iTime * 2.0))))"
    );
    const shake = gen(asPos(blk("motion_shake", { A: n(0.1), R: n(10) })));
    expect(shake).toContain("wdShake(0.1, 10.0)");
    expect(shake.indexOf("float wdHash(float x)")).toBeLessThan(shake.indexOf("vec2 wdShake("));
    expect(gen(blk("motion_tick", { S: n(3) }))).toContain("floor(iTime * 3.0)");
  });
  it("orbit takes a vec2 center", () => {
    expect(gen(asPos(blk("motion_orbit", { C: blk("in_mouse") })))).toContain("(((iMouse.xy * 2.0 - iResolution.xy)");
  });
});

describe("logic", () => {
  it("step is polymorphic", () => {
    expect(gen(blk("math_step", { E: n(0.5), X: n(0.3) }))).toContain("step(0.5, 0.3)");
    expect(gen(asPos(blk("math_step", { E: n(0.5), X: blk("in_uv") })))).toContain(`step(vec2(0.5), ${UV})`);
  });
  it("if/then/else unifies the branches", () => {
    expect(gen(blk("math_select", { A: n(1), B: n(2), X: n(3), Y: n(4) }))).toContain("((1.0 > 2.0) ? 3.0 : 4.0)");
    expect(gen(asPos(blk("math_select", { A: n(1), B: n(2), X: blk("in_uv"), Y: n(4) })))).toContain(
      `((1.0 > 2.0) ? ${UV} : vec2(4.0))`
    );
  });
});

describe("helper library hygiene", () => {
  it("every helper is wd-prefixed and in its own function", () => {
    for (const [name, src] of Object.entries(HELPERS)) {
      expect(name).toMatch(/^wd[A-Z]/);
      expect(src, name).toContain(`${name}(`);
    }
  });
  it("blocks that were moved still generate the same GLSL", () => {
    expect(gen(fillOf(n(0.2)))).toContain("fragColor = vec4((vec3(1.0) * wdFill(0.2, 0.02)), 1.0);");
  });
  it("every block of the new categories has a position defaulting to uv where it takes one", () => {
    const newModules = modules.filter((m) => ["Patterns", "Warps"].includes(m.category.name));
    for (const m of newModules) {
      for (const def of m.definitions) {
        const out = gen(m.category.name === "Warps" ? asPos(blk(def.type)) : blk(def.type));
        expect(out, def.type).toContain(UV);
      }
    }
  });
});

describe("round 3 content", () => {
  it("keeps every toolbox category easy to scan (16 blocks or fewer)", () => {
    for (const m of modules) {
      const count = m.category.contents.filter((b) => b.kind === "block").length;
      expect(count, m.category.name).toBeLessThanOrEqual(16);
    }
  });
  it("ships the ten new examples, each with balanced GLSL and no warnings", async () => {
    const { examples } = await import("../examples/index.js");
    const { generateProgram } = await import("../blockly/generator.js");
    const ids = [
      "polka-dots",
      "rainbow-tunnel",
      "falling-stars",
      "lava-lamp",
      "heartbeat",
      "mouse-sparkles",
      "ripple-pond",
      "retro-tv",
      "flag-designer",
      "neon-city",
    ];
    for (const id of ids) {
      const ex = examples.find((e) => e.id === id);
      expect(ex, id).toBeDefined();
      const ws = new Blockly.Workspace();
      Blockly.serialization.workspaces.load(ex.workspace, ws);
      const { glsl, diagnostics } = generateProgram(ws);
      expect(diagnostics.size, id).toBe(0);
      expect(glsl.split("(").length, id).toBe(glsl.split(")").length);
      expect(glsl.split("{").length, id).toBe(glsl.split("}").length);
      ws.dispose();
    }
  });
});
