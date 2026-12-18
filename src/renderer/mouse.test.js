import { describe, expect, it } from "vitest";
import { createMouseState, mouseDown, mouseMove, mouseUp, toCanvasCoords } from "./mouse.js";

describe("mouse state", () => {
  it("ignores moves while the button is up", () => {
    const m = createMouseState();
    mouseMove(m, 10, 10);
    expect(m).toEqual({ x: 0, y: 0, z: 0, w: 0 });
  });

  it("tracks drag and negates click position on release", () => {
    const m = createMouseState();
    mouseDown(m, 5, 6);
    mouseMove(m, 20, 30);
    expect(m).toEqual({ x: 20, y: 30, z: 5, w: 6 });
    mouseUp(m);
    expect(m.z).toBeLessThan(0);
    expect(m.w).toBeLessThan(0);
    mouseMove(m, 99, 99);
    expect(m.x).toBe(20);
  });
});

describe("toCanvasCoords", () => {
  it("scales to device pixels and flips y", () => {
    const rect = { left: 10, top: 20, width: 100, height: 50 };
    const p = toCanvasCoords(60, 30, rect, { width: 200, height: 100 });
    expect(p).toEqual({ x: 100, y: 80 });
  });
});
