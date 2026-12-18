import { describe, expect, it } from "vitest";
import { centreUntouched, createMouseState, mouseDown, mouseMove, mouseUp, toCanvasCoords } from "./mouse.js";

describe("mouse state", () => {
  it("follows the pointer while the button is up, without marking a click", () => {
    const m = createMouseState();
    mouseMove(m, 10, 10);
    expect(m).toMatchObject({ x: 10, y: 10, z: 0, w: 0 });
    expect(m.w > 0).toBe(false);
  });

  it("starts in the middle of the canvas until the pointer is seen", () => {
    const m = createMouseState();
    centreUntouched(m, 200, 100);
    expect(m).toMatchObject({ x: 100, y: 50 });
    mouseMove(m, 5, 6);
    centreUntouched(m, 200, 100);
    expect(m).toMatchObject({ x: 5, y: 6 });
  });

  it("tracks drag and negates click position on release", () => {
    const m = createMouseState();
    mouseDown(m, 5, 6);
    mouseMove(m, 20, 30);
    expect(m).toMatchObject({ x: 20, y: 30, z: 5, w: 6 });
    mouseUp(m);
    expect(m.z).toBeLessThan(0);
    expect(m.w).toBeLessThan(0);
    mouseMove(m, 99, 99);
    expect(m).toMatchObject({ x: 99, y: 99 }); // still follows, but no longer "pressed"
    expect(m.w > 0).toBe(false);
  });
});

describe("toCanvasCoords", () => {
  it("scales to device pixels and flips y", () => {
    const rect = { left: 10, top: 20, width: 100, height: 50 };
    const p = toCanvasCoords(60, 30, rect, { width: 200, height: 100 });
    expect(p).toEqual({ x: 100, y: 80 });
  });
});
