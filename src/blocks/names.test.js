// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { generateGlsl, generateProgram } from "../blockly/generator.js";
import { registerBlocks } from "./index.js";
import { normalizeName } from "../glsl/names.js";

registerBlocks(Blockly);

const num = (v) => ({ type: "val_number", fields: { VALUE: v } });
const get = (name) => ({ type: "name_get", fields: { NAME: name } });
/** `set name to value`, followed by the rest of the stack. */
const set = (name, value, next) => ({
  type: "name_set",
  fields: { NAME: name },
  inputs: value ? { VALUE: { block: value } } : {},
  ...(next ? { next: { block: next } } : {}),
});
const final = (steps, color) => ({
  type: "out_final",
  inputs: {
    ...(steps ? { STEPS: { block: steps } } : {}),
    ...(color ? { COLOR: { block: color } } : {}),
  },
});

function workspaceFrom(blocks) {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks } }, ws);
  return ws;
}
const run = (blocks) => generateProgram(workspaceFrom(blocks));
const lines = (glsl) => glsl.split("\n").map((l) => l.trim());
const messages = (program) => [...program.diagnostics.values()];

describe("normalizeName", () => {
  it("makes safe keys", () => {
    expect(normalizeName("  Big Ring! ")).toBe("big_ring");
    expect(normalizeName("a--b")).toBe("a_b");
    expect(normalizeName("x__y")).toBe("x_y");
    expect(normalizeName("🚀")).toBe("");
    expect(normalizeName(undefined)).toBe("");
  });
});

describe("named values", () => {
  it("declares typed locals in order before the final colour", () => {
    const stack = set("speed", num(2), set("spot", { type: "in_uv" }, set("tint", { type: "val_vec3" })));
    const { glsl, diagnostics } = run([final(stack, get("tint"))]);
    const body = lines(glsl);
    expect(body).toContain("float wd_speed = 2.0;");
    expect(body.indexOf("float wd_speed = 2.0;")).toBeLessThan(body.findIndex((l) => l.startsWith("vec2 wd_spot")));
    expect(body.findIndex((l) => l.startsWith("vec3 wd_tint"))).toBeLessThan(
      body.findIndex((l) => l.startsWith("fragColor"))
    );
    expect(body.find((l) => l.startsWith("fragColor"))).toBe("fragColor = vec4(wd_tint, 1.0);");
    expect(diagnostics.size).toBe(0);
  });

  it("a get uses the type of its set (so mixed types still convert)", () => {
    const stack = set("a", num(0.5));
    const { glsl } = run([final(stack, get("a"))]);
    expect(lines(glsl)).toContain("fragColor = vec4(vec3(wd_a), 1.0);");
  });

  it("names are case and spacing insensitive", () => {
    const { glsl, diagnostics } = run([final(set("Big Ring", num(1)), get("big ring"))]);
    expect(glsl).toContain("float wd_big_ring = 1.0;");
    expect(diagnostics.size).toBe(0);
  });

  it("a value can use names set above it", () => {
    const stack = set(
      "a",
      num(1),
      set("b", { type: "math_op", fields: { OP: "ADD" }, inputs: { A: { block: get("a") }, B: { block: num(2) } } })
    );
    const { glsl, diagnostics } = run([final(stack, get("b"))]);
    expect(glsl).toContain("float wd_b = (wd_a + 2.0);");
    expect(diagnostics.size).toBe(0);
  });

  it("get before set falls back to 0.0 and warns", () => {
    const stack = set("a", get("b"), set("b", num(1)));
    const program = run([final(stack, get("a"))]);
    expect(program.glsl).toContain("float wd_a = 0.0;");
    expect(program.glsl).toContain("float wd_b = 1.0;");
    expect(messages(program).join(" ")).toMatch(/Nothing called “b”/);
  });

  it("an unknown name falls back to 0.0 and warns", () => {
    const program = run([final(null, get("nope"))]);
    expect(program.glsl).toContain("fragColor = vec4(vec3(0.0), 1.0);");
    expect(messages(program)).toHaveLength(1);
  });

  it("a name cannot refer to itself", () => {
    const program = run([final(set("a", get("a")), get("a"))]);
    expect(program.glsl).toContain("float wd_a = 0.0;");
    expect(messages(program).join(" ")).toMatch(/Nothing called “a”/);
  });

  it("a duplicate set is skipped, the first one stays", () => {
    const program = run([final(set("a", num(1), set("A", num(2))), get("a"))]);
    expect(program.glsl).toContain("float wd_a = 1.0;");
    expect(program.glsl).not.toContain("2.0");
    expect(messages(program).join(" ")).toMatch(/already set/);
  });

  it("an invalid name is skipped with a warning", () => {
    const program = run([final(set("!!!", num(1)), null)]);
    expect(program.glsl).not.toContain("wd_");
    expect(messages(program).join(" ")).toMatch(/letters and numbers/);
  });

  it("an empty set uses 0.0 and warns", () => {
    const program = run([final(set("a", null), get("a"))]);
    expect(program.glsl).toContain("float wd_a = 0.0;");
    expect(messages(program).join(" ")).toMatch(/Plug a value/);
  });

  it("a set outside Final color warns and emits nothing", () => {
    const program = run([final(null, num(1)), set("lonely", num(1))]);
    expect(program.glsl).not.toContain("wd_lonely");
    expect(messages(program).join(" ")).toMatch(/not inside Final color/);
  });

  it("keywords are harmless because identifiers are prefixed", () => {
    const { glsl } = run([final(set("float", num(1)), get("float"))]);
    expect(glsl).toContain("float wd_float = 1.0;");
  });

  it("is deterministic", () => {
    const blocks = [final(set("a", num(1), set("b", { type: "in_time" })), get("b"))];
    expect(generateGlsl(workspaceFrom(blocks))).toBe(generateGlsl(workspaceFrom(blocks)));
  });
});

describe("mouse pressed", () => {
  it("is 1 while the button is held (iMouse.w > 0) and 0 otherwise", () => {
    const { glsl } = run([final(null, { type: "in_mouse_down" })]);
    expect(glsl).toContain("fragColor = vec4(vec3(float(iMouse.w > 0.0)), 1.0);");
  });
});
