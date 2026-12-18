import { describe, expect, it } from "vitest";
import {
  centreUntouched,
  createMouseState,
  createPointerTracker,
  mouseDown,
  mouseMove,
  mouseUp,
  toCanvasCoords,
} from "./mouse.js";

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

describe("pointer tracker (touch and multi-touch)", () => {
  const down = (id, primary = true) => ({ pointerId: id, isPrimary: primary });

  it("presses on down and releases on up", () => {
    const state = createMouseState();
    const tracker = createPointerTracker(state);
    expect(tracker.handle("pointerdown", down(1), 10, 20)).toBe(true);
    expect(state.z).toBeGreaterThan(0);
    expect(tracker.handle("pointerup", down(1), 10, 20)).toBe(true);
    expect(state.z).toBeLessThan(0);
  });

  it("ignores non-primary pointers (a second finger)", () => {
    const state = createMouseState();
    const tracker = createPointerTracker(state);
    tracker.handle("pointerdown", down(1), 10, 20);
    expect(tracker.handle("pointerdown", down(2, false), 99, 99)).toBe(false);
    expect(tracker.handle("pointermove", down(2, false), 99, 99)).toBe(false);
    expect(tracker.handle("pointerup", down(2, false), 99, 99)).toBe(false);
    expect(state).toMatchObject({ x: 10, y: 20 });
    expect(state.z).toBeGreaterThan(0); // still held by finger 1
  });

  it("releases on pointercancel and does not flicker on a stray second release", () => {
    const state = createMouseState();
    const tracker = createPointerTracker(state);
    tracker.handle("pointerdown", down(1), 5, 5);
    expect(tracker.handle("pointercancel", down(1), 5, 5)).toBe(true);
    expect(state.z).toBeLessThan(0);
    const before = { ...state };
    expect(tracker.handle("pointerup", down(1), 5, 5)).toBe(false); // already released
    expect(state).toEqual(before);
  });

  it("an unrelated pointer's cancel cannot release the button", () => {
    const state = createMouseState();
    const tracker = createPointerTracker(state);
    tracker.handle("pointerdown", down(1), 5, 5);
    expect(tracker.handle("pointercancel", down(7), 5, 5)).toBe(false);
    expect(state.z).toBeGreaterThan(0);
  });
});
