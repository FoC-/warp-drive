import { describe, expect, it, vi } from "vitest";
import { createFrameClock, createSlowFrameWatch, createStableCounter } from "./timing.js";

describe("frame clock", () => {
  it("returns 0 for the first frame, then seconds between frames", () => {
    const clock = createFrameClock();
    expect(clock.tick(5000)).toBe(0);
    expect(clock.tick(5016)).toBeCloseTo(0.016);
  });

  it("is never negative, even if timestamps go backwards", () => {
    const clock = createFrameClock();
    clock.tick(1000);
    expect(clock.tick(900)).toBe(0);
  });

  it("reset forgets the previous frame (time spent paused is not counted)", () => {
    const clock = createFrameClock();
    clock.tick(0);
    clock.reset();
    expect(clock.tick(60_000)).toBe(0);
  });
});

describe("slow frame watch", () => {
  const run = (watch, frameMs, from, to, step = 50) => {
    let fired = false;
    for (let t = from; t <= to; t += step) fired = watch.tick(frameMs, t) || fired;
    return fired;
  };

  it("fires once frames stay slow for the whole window", () => {
    const watch = createSlowFrameWatch({ thresholdMs: 35, windowMs: 2000 });
    expect(run(watch, 50, 0, 1900)).toBe(false);
    expect(watch.tick(50, 2000)).toBe(true);
  });

  it("a single fast frame restarts the window", () => {
    const watch = createSlowFrameWatch({ windowMs: 2000 });
    run(watch, 50, 0, 1500);
    watch.tick(16, 1550);
    expect(run(watch, 50, 1600, 3500)).toBe(false);
    expect(watch.tick(50, 3600)).toBe(true);
  });

  it("ignores huge gaps (hidden tab) and normal speed", () => {
    const watch = createSlowFrameWatch();
    expect(run(watch, 5000, 0, 10_000, 500)).toBe(false);
    expect(run(watch, 16, 0, 10_000)).toBe(false);
  });

  it("re-arms after firing, and reset clears the window", () => {
    const watch = createSlowFrameWatch({ windowMs: 1000 });
    expect(run(watch, 50, 0, 1000)).toBe(true);
    expect(watch.tick(50, 1050)).toBe(false);
    watch.reset();
    expect(run(watch, 50, 5000, 5900)).toBe(false);
  });
});

describe("stable counter (safe boot)", () => {
  it("calls back once after the required frames", () => {
    const onStable = vi.fn();
    const counter = createStableCounter(3, onStable);
    counter.tick();
    counter.tick();
    expect(counter.stable).toBe(false);
    counter.tick();
    counter.tick();
    expect(onStable).toHaveBeenCalledTimes(1);
    expect(counter.stable).toBe(true);
  });

  it("reset starts counting for the next program; markStable is immediate", () => {
    const onStable = vi.fn();
    const counter = createStableCounter(2, onStable);
    counter.markStable();
    counter.markStable();
    expect(onStable).toHaveBeenCalledTimes(1);
    counter.reset();
    expect(counter.stable).toBe(false);
    counter.tick();
    counter.tick();
    expect(onStable).toHaveBeenCalledTimes(2);
  });
});
