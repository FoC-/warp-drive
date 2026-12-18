import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosave } from "./autosave.js";

const area = {};
const setup = (overrides = {}) => {
  const events = new EventTarget();
  const storage = { save: vi.fn(() => ({ ok: true })) };
  const onConflict = vi.fn();
  const onError = vi.fn();
  const autosave = createAutosave({
    storage,
    key: "k",
    getState: () => ({ s: 1 }),
    events,
    area,
    delayMs: 400,
    onConflict,
    onError,
    ...overrides,
  });
  const other = (key = "k", storageArea = area) =>
    events.dispatchEvent(Object.assign(new Event("storage"), { key, storageArea }));
  return { autosave, storage, events, onConflict, onError, other };
};

describe("autosave", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("saves once after the quiet period", () => {
    const { autosave, storage } = setup();
    autosave.schedule();
    vi.advanceTimersByTime(300);
    autosave.schedule(); // restarts the wait
    vi.advanceTimersByTime(300);
    expect(storage.save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(storage.save).toHaveBeenCalledTimes(1);
    expect(storage.save).toHaveBeenCalledWith({ s: 1 });
  });

  it("reports save errors", () => {
    const { autosave, onError } = setup({ storage: { save: () => ({ ok: false, error: "full" }) } });
    autosave.schedule();
    vi.advanceTimersByTime(400);
    expect(onError).toHaveBeenCalledWith("full");
  });

  it("stops saving and says so when another tab saved, until the user takes over", () => {
    const { autosave, storage, other, onConflict } = setup();
    autosave.schedule();
    other();
    expect(onConflict).toHaveBeenCalledTimes(1);
    expect(autosave.paused).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(storage.save).not.toHaveBeenCalled(); // the pending save was dropped, not written over theirs
    autosave.schedule();
    vi.advanceTimersByTime(1000);
    expect(storage.save).not.toHaveBeenCalled();
    other(); // already paused: no repeated nagging
    expect(onConflict).toHaveBeenCalledTimes(1);

    autosave.takeOver();
    autosave.schedule();
    vi.advanceTimersByTime(400);
    expect(storage.save).toHaveBeenCalledTimes(1);
  });

  it("ignores storage events about other keys or other storage areas", () => {
    const { other, onConflict, autosave } = setup();
    other("something-else");
    other("k", {});
    expect(onConflict).not.toHaveBeenCalled();
    expect(autosave.paused).toBe(false);
  });

  it("dispose stops listening and cancels a pending save", () => {
    const { autosave, storage, other, onConflict } = setup();
    autosave.schedule();
    autosave.dispose();
    vi.advanceTimersByTime(1000);
    other();
    expect(storage.save).not.toHaveBeenCalled();
    expect(onConflict).not.toHaveBeenCalled();
  });
});
