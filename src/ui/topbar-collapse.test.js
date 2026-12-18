import { describe, expect, it } from "vitest";
import { MAX_LEVEL, pickLevel } from "./topbar-collapse.js";

describe("pickLevel", () => {
  it("keeps everything when it fits", () => {
    expect(pickLevel(() => true)).toBe(0);
  });

  it("picks the first level that fits", () => {
    expect(pickLevel((level) => level >= 2)).toBe(2);
  });

  it("falls back to the menu level when nothing fits", () => {
    expect(pickLevel(() => false)).toBe(MAX_LEVEL);
  });

  it("never goes below the minimum (phones)", () => {
    const tried = [];
    expect(pickLevel((level) => (tried.push(level), true), MAX_LEVEL)).toBe(MAX_LEVEL);
    expect(tried).toEqual([]);
  });
});
