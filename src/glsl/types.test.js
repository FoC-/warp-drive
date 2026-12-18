import { describe, expect, it } from "vitest";
import { FLOAT, VEC2, VEC3, VEC4, checksFor, coerce, component, defaultCode, widest } from "./types.js";

describe("coerce", () => {
  it("is identity for same type", () => expect(coerce("a", VEC3, VEC3)).toBe("a"));
  it("splats floats", () => {
    expect(coerce("x", FLOAT, VEC3)).toBe("vec3(x)");
    expect(coerce("x", FLOAT, VEC2)).toBe("vec2(x)");
  });
  it("narrows by dropping components", () => {
    expect(coerce("v", VEC3, FLOAT)).toBe("v.x");
    expect(coerce("v", VEC4, VEC3)).toBe("v.xyz");
    expect(coerce("v", VEC3, VEC2)).toBe("v.xy");
  });
  it("widens with padding (alpha 1)", () => {
    expect(coerce("v", VEC2, VEC3)).toBe("vec3(v, 0.0)");
    expect(coerce("v", VEC3, VEC4)).toBe("vec4(v, 1.0)");
    expect(coerce("v", VEC2, VEC4)).toBe("vec4(v, 0.0, 1.0)");
  });
});

describe("type helpers", () => {
  it("widest", () => {
    expect(widest(FLOAT, VEC2)).toBe(VEC2);
    expect(widest(VEC4, VEC3, FLOAT)).toBe(VEC4);
    expect(widest()).toBe(FLOAT);
  });
  it("defaults", () => {
    expect(defaultCode(FLOAT)).toBe("0.0");
    expect(defaultCode(VEC4)).toBe("vec4(0.0, 0.0, 0.0, 1.0)");
  });
  it("checksFor always accepts floats", () => {
    for (const t of [FLOAT, VEC2, VEC3, VEC4]) expect(checksFor(t)).toContain(FLOAT);
    expect(checksFor(VEC4)).toContain(VEC3);
  });
  it("component", () => {
    expect(component("v", VEC2, 1)).toEqual({ code: "v.y", type: FLOAT });
    expect(component("v", VEC2, 2)).toEqual({ code: "vec3(v, 0.0).z", type: FLOAT });
    expect(component("f", FLOAT, 2)).toEqual({ code: "f", type: FLOAT });
  });
});
