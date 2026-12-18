import { describe, expect, it } from "vitest";
import {
  MAX_DEVICE_PIXEL_RATIO,
  QUALITY_STEPS,
  bufferSize,
  lowerQuality,
  nextQuality,
  qualityLabel,
} from "./quality.js";

describe("quality scaling", () => {
  it("cycles 1 -> 0.75 -> 0.5 -> 1", () => {
    expect([1, 0.75, 0.5].map(nextQuality)).toEqual([0.75, 0.5, 1]);
    expect(nextQuality(123)).toBe(QUALITY_STEPS[0]); // unknown values restart the cycle
  });

  it("lowerQuality stops at the bottom", () => {
    expect(lowerQuality(1)).toBe(0.75);
    expect(lowerQuality(0.75)).toBe(0.5);
    expect(lowerQuality(0.5)).toBeNull();
  });

  it("labels", () => {
    expect(qualityLabel(0.75)).toBe("0.75x");
  });

  it("caps the device pixel ratio at 2 and applies the scale", () => {
    expect(bufferSize(400, 300, 1, 1)).toEqual({ width: 400, height: 300 });
    expect(bufferSize(400, 300, 3, 1)).toEqual({ width: 800, height: 600 });
    expect(MAX_DEVICE_PIXEL_RATIO).toBe(2);
    expect(bufferSize(400, 300, 2, 0.5)).toEqual({ width: 400, height: 300 });
    expect(bufferSize(401, 301, 1, 0.75)).toEqual({ width: 301, height: 226 });
  });

  it("never returns an empty buffer", () => {
    expect(bufferSize(0, 0, 2, 0.5)).toEqual({ width: 1, height: 1 });
    expect(bufferSize(100, 100, 0, 1)).toEqual({ width: 100, height: 100 }); // dpr 0 means "unknown"
  });
});
