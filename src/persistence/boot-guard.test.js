import { describe, expect, it } from "vitest";
import { BOOTING_KEY, RECOVERY_KEY, createBootGuard } from "./boot-guard.js";
import { createSettings, QUALITY_KEY } from "./settings.js";

const fakeStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => void (data[k] = v),
    removeItem: (k) => void delete data[k],
  };
};
const program = (type = "out_final") => ({ blocks: { languageVersion: 0, blocks: [{ type }] } });
const clock =
  (t = 1000) =>
  () =>
    t;

describe("boot guard", () => {
  it("is quiet on a clean start", () => {
    expect(createBootGuard({ storage: fakeStorage() }).interrupted()).toBeNull();
  });

  it("detects a run that never disarmed, and returns the program that was starting", () => {
    const storage = fakeStorage();
    const first = createBootGuard({ storage, now: clock(42) });
    first.arm(program("raw_glsl_shader"));
    // "Page reload": a new guard over the same storage.
    const second = createBootGuard({ storage, now: clock(99) });
    expect(second.interrupted()).toEqual({ at: 42, state: program("raw_glsl_shader") });
  });

  it("disarm clears the flag", () => {
    const storage = fakeStorage();
    const guard = createBootGuard({ storage });
    guard.arm(program());
    guard.disarm();
    expect(storage.data[BOOTING_KEY]).toBeUndefined();
    expect(guard.interrupted()).toBeNull();
  });

  it("still reports an interruption when the flag is unreadable or the program is invalid", () => {
    expect(createBootGuard({ storage: fakeStorage({ [BOOTING_KEY]: "{oops" }) }).interrupted()).toEqual({
      at: 0,
      state: null,
    });
    const storage = fakeStorage({ [BOOTING_KEY]: JSON.stringify({ at: 5, state: { nope: 1 } }) });
    expect(createBootGuard({ storage }).interrupted()).toEqual({ at: 5, state: null });
  });

  it("keeps the suspect and the previous save in a recovery slot, never deleting them", () => {
    const storage = fakeStorage();
    const guard = createBootGuard({ storage, now: clock(7) });
    guard.quarantine(program("raw_glsl_shader"), program("out_final"));
    expect(guard.recovery()).toEqual({ at: 7, suspect: program("raw_glsl_shader"), previous: program("out_final") });
    expect(storage.data[RECOVERY_KEY]).toBeDefined();
    guard.clearRecovery();
    expect(guard.recovery()).toBeNull();
  });

  it("ignores garbage in the recovery slot", () => {
    expect(createBootGuard({ storage: fakeStorage({ [RECOVERY_KEY]: "nope" }) }).recovery()).toBeNull();
    const bad = JSON.stringify({ at: 1, suspect: { blocks: "x" }, previous: null });
    expect(createBootGuard({ storage: fakeStorage({ [RECOVERY_KEY]: bad }) }).recovery()).toBeNull();
  });

  it("never throws when storage is broken", () => {
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    const guard = createBootGuard({ storage: broken });
    expect(() => {
      guard.arm(program());
      guard.disarm();
      guard.quarantine(program());
      guard.clearRecovery();
    }).not.toThrow();
    expect(guard.interrupted()).toBeNull();
    expect(guard.recovery()).toBeNull();
  });

  it("falls back to a bare flag when the program is too big to store next to the autosave", () => {
    const storage = fakeStorage();
    const guard = createBootGuard({ storage, now: clock(3) });
    const huge = { blocks: { blocks: [{ type: "raw_glsl_shader", fields: { CODE: "x".repeat(2_100_000) } }] } };
    guard.arm(huge);
    expect(guard.interrupted()).toEqual({ at: 3, state: null });
  });
});

describe("settings", () => {
  it("round-trips the quality and rejects odd values", () => {
    const storage = fakeStorage();
    const settings = createSettings(storage);
    expect(settings.loadQuality()).toBe(1);
    settings.saveQuality(0.5);
    expect(storage.data[QUALITY_KEY]).toBe("0.5");
    expect(settings.loadQuality()).toBe(0.5);
    storage.data[QUALITY_KEY] = "7";
    expect(settings.loadQuality()).toBe(1);
  });
});
