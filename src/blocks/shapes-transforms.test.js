// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { generateGlsl } from "../blockly/generator.js";
import { registerBlocks } from "./index.js";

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
  const root = blk("out_final", { COLOR: expr });
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: [root] } }, ws);
  return generateGlsl(ws).replace(/\s+/g, " ");
}

const UV = "((fragCoord * 2.0 - iResolution.xy) / iResolution.y)";
const circle = (extra = {}) => blk("shape_circle", { R: n(0.5), ...extra });
const fill = (d) => blk("shape_fill", { D: d });

describe("shapes", () => {
  it("circle defaults its position to uv", () => {
    expect(gen(circle())).toContain(`(length(${UV}) - 0.5)`);
  });
  it("circle uses a connected position", () => {
    expect(gen(circle({ P: blk("in_pixel") }))).toContain("(length(fragCoord) - 0.5)");
  });
  it("box, ring and line emit the right calls and helpers", () => {
    const box = gen(blk("shape_box", { W: n(1), H: n(2) }));
    expect(box).toContain(`wdBox(${UV}, vec2(1.0, 2.0))`);
    expect(box).toContain("float wdBox(vec2 p, vec2 b)");
    expect(gen(blk("shape_ring", { R: n(1), T: n(0.1) }))).toContain(`(abs(length(${UV}) - 1.0) - 0.1)`);
    const line = gen(blk("shape_line"));
    expect(line).toContain(`wdSegment(${UV}, vec2(-0.5, 0.0), vec2(0.5, 0.0)) - 0.03`);
  });
  it("boolean ops map to min / max", () => {
    const a = n(1);
    const b = n(2);
    expect(gen(blk("shape_union", { A: a, B: b }))).toContain("min(1.0, 2.0)");
    expect(gen(blk("shape_subtract", { A: a, B: b }))).toContain("max(1.0, -2.0)");
    expect(gen(blk("shape_intersect", { A: a, B: b }))).toContain("max(1.0, 2.0)");
    const smooth = gen(blk("shape_smooth_union", { A: a, B: b, K: n(0.5) }));
    expect(smooth).toContain("wdSmin(1.0, 2.0, 0.5)");
  });
  it("shape-to-color blocks give a vec3 that the final block accepts", () => {
    const d = n(0.2);
    expect(gen(fill(d))).toContain("fragColor = vec4((vec3(1.0) * wdFill(0.2, 0.02)), 1.0);");
    expect(gen(blk("shape_outline", { D: d }))).toContain("wdOutline(0.2, 0.02, 0.01)");
    expect(gen(blk("shape_glow", { D: d }))).toContain("wdGlow(0.2, 0.05)");
  });
  it("shape -> visible color takes three blocks", () => {
    const out = gen(fill(circle()));
    expect(out).toContain(`wdFill((length(${UV}) - 0.5), 0.02)`);
  });
});

describe("transforms", () => {
  const asPos = (t) => circle({ P: t });
  it("translate subtracts the offset", () => {
    expect(gen(asPos(blk("tf_translate", { X: n(1), Y: n(2) })))).toContain(`length((${UV} - vec2(1.0, 2.0)))`);
  });
  it("rotate, repeat, polar, kaleidoscope use helpers", () => {
    expect(gen(asPos(blk("tf_rotate", { A: n(1) })))).toContain(`wdRotate(${UV}, 1.0)`);
    expect(gen(asPos(blk("tf_repeat", { S: n(0.5) })))).toContain(`wdRepeat(${UV}, 0.5)`);
    expect(gen(asPos(blk("tf_polar")))).toContain(`wdPolar(${UV})`);
    expect(gen(asPos(blk("tf_kaleidoscope", { N: n(5) })))).toContain(`wdKaleido(${UV}, 5.0)`);
  });
  it("scale divides safely and mirror takes abs", () => {
    const scaled = gen(asPos(blk("tf_scale", { S: n(2) })));
    expect(scaled).toContain(`wdDiv(${UV}, vec2(2.0))`);
    expect(scaled).toContain("vec2 wdDiv(vec2 a, vec2 b)");
    expect(gen(asPos(blk("tf_mirror")))).toContain(`abs(${UV})`);
  });
  it("transforms chain", () => {
    const chain = blk("tf_rotate", { P: blk("tf_translate", { X: n(1), Y: n(0) }), A: n(2) });
    expect(gen(asPos(chain))).toContain(`wdRotate((${UV} - vec2(1.0, 0.0)), 2.0)`);
  });
});

describe("motion and color extras", () => {
  it("wave, pulse, random", () => {
    expect(gen(blk("motion_wave", { X: n(1), A: n(2), F: n(3), S: n(4) }))).toContain(
      "(2.0 * sin(1.0 * 3.0 + iTime * 4.0))"
    );
    expect(gen(blk("motion_pulse", { S: n(2) }))).toContain("(0.5 + 0.5 * sin(iTime * 2.0 * 6.28318))");
    expect(gen(blk("motion_random", { X: n(3) }))).toContain("wdHash(3.0)");
    expect(gen(blk("motion_random", { X: blk("in_uv") }))).toContain(`wdHash(${UV})`);
    // vec3 input is narrowed to vec2 so an overload exists
    expect(gen(blk("motion_random", { X: blk("val_vec3") }))).toContain("wdHash(vec3(0.0, 0.0, 0.0).xy)");
  });
  it("gradient mixes by y of position", () => {
    expect(gen(blk("color_gradient"))).toContain(`mix(vec3(0.0), vec3(1.0), clamp(${UV}.y * 0.5 + 0.5, 0.0, 1.0))`);
  });
});
