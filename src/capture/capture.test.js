// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadBlob, safeFileName, timestampName } from "./download.js";
import { takePhoto } from "./snapshot.js";
import { MAX_RECORD_MS, createRecorder, pickMimeType, recordingSupport } from "./recorder.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("file names", () => {
  it("builds warp-drive-YYYYMMDD-HHMMSS.ext from local time", () => {
    expect(timestampName("png", new Date(2026, 4, 7, 9, 3, 5))).toBe("warp-drive-20260507-090305.png");
  });
  it("makes project names safe for files", () => {
    expect(safeFileName("My cool/shader?!")).toBe("My-cool-shader");
    expect(safeFileName("../../etc")).toBe("etc");
    expect(safeFileName("   ")).toBe("warp-drive");
  });
});

describe("downloadBlob", () => {
  it("clicks a temporary link with the file name, then releases the URL", () => {
    const url = { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() };
    let clicked;
    const spy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
      clicked = { href: this.href, download: this.download, inDom: document.body.contains(this) };
    });
    downloadBlob(new Blob(["x"]), "a.png", { url, revokeAfterMs: 100 });
    expect(clicked).toEqual({ href: "blob:x", download: "a.png", inDom: true });
    expect(document.querySelector("a")).toBeNull();
    expect(url.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(url.revokeObjectURL).toHaveBeenCalledWith("blob:x");
    spy.mockRestore();
  });
});

describe("takePhoto", () => {
  const now = () => new Date(2026, 0, 2, 3, 4, 5);
  it("downloads the captured PNG under a time-stamped name", async () => {
    const blob = new Blob(["png"], { type: "image/png" });
    const download = vi.fn();
    const result = await takePhoto({ captureFrame: async () => blob }, { download, now });
    expect(result).toEqual({ ok: true, filename: "warp-drive-20260102-030405.png" });
    expect(download).toHaveBeenCalledWith(blob, "warp-drive-20260102-030405.png");
  });
  it("explains when there was nothing to capture, without downloading", async () => {
    const download = vi.fn();
    for (const frame of [async () => null, async () => new Blob([]), async () => Promise.reject(new Error("x"))]) {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const result = await takePhoto({ captureFrame: frame }, { download, now });
      expect(result.ok).toBe(false);
    }
    expect(download).not.toHaveBeenCalled();
  });
  it("reports a refused download", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await takePhoto(
      { captureFrame: async () => new Blob(["x"]) },
      {
        download: () => {
          throw new Error("no");
        },
        now,
      }
    );
    expect(result.ok).toBe(false);
  });
});

describe("recording support", () => {
  const Recorder = (types) => Object.assign(function () {}, { isTypeSupported: (t) => types.includes(t) });
  const canvas = { captureStream() {} };
  it("prefers VP9, falls back, and gives up when nothing fits", () => {
    expect(pickMimeType(Recorder(["video/webm;codecs=vp9", "video/webm"]))).toBe("video/webm;codecs=vp9");
    expect(pickMimeType(Recorder(["video/webm"]))).toBe("video/webm");
    expect(pickMimeType(Recorder(["video/mp4"]))).toBe("video/mp4");
    expect(pickMimeType(Recorder([]))).toBeNull();
    expect(pickMimeType(undefined)).toBeNull();
  });
  it("hides the button without support and switches it off under Data Saver", () => {
    expect(recordingSupport({ canvas, MediaRecorder: undefined })).toMatchObject({ ok: false, hidden: true });
    expect(recordingSupport({ canvas: {}, MediaRecorder: Recorder(["video/webm"]) })).toMatchObject({ hidden: true });
    expect(recordingSupport({ canvas, MediaRecorder: Recorder([]) })).toMatchObject({ ok: false, hidden: true });
    expect(recordingSupport({ canvas, MediaRecorder: Recorder(["video/webm"]), saveData: true })).toMatchObject({
      ok: false,
      hidden: false,
    });
    expect(recordingSupport({ canvas, MediaRecorder: Recorder(["video/webm"]) })).toEqual({
      ok: true,
      mimeType: "video/webm",
    });
  });
});

/** A MediaRecorder that records nothing but follows the real life cycle. */
function fakeRecorderClass({ failStart = false } = {}) {
  const instances = [];
  class FakeRecorder {
    static isTypeSupported = () => true;
    state = "inactive";
    constructor(stream, options) {
      this.stream = stream;
      this.options = options;
      instances.push(this);
    }
    start() {
      if (failStart) throw new Error("nope");
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable?.({ data: new Blob(["video-bytes"]) });
      this.onstop?.();
    }
  }
  return { FakeRecorder, instances };
}

describe("createRecorder", () => {
  const setup = (options = {}) => {
    const { FakeRecorder, instances } = fakeRecorderClass(options);
    const track = { stop: vi.fn() };
    const canvas = { captureStream: vi.fn(() => ({ getTracks: () => [track] })) };
    const events = [];
    const done = vi.fn();
    const download = vi.fn();
    const hooks = { onStart: vi.fn(), onEnd: vi.fn() };
    const recorder = createRecorder({
      getCanvas: () => canvas,
      MediaRecorder: FakeRecorder,
      mimeType: "video/webm;codecs=vp9",
      onChange: (s) => events.push(s),
      onDone: done,
      download,
      now: () => new Date(2026, 0, 2, 3, 4, 5),
      ...hooks,
    });
    return { recorder, instances, canvas, track, events, done, download, hooks };
  };

  it("counts 3-2-1, records, and saves a webm when stopped", () => {
    const t = setup();
    t.recorder.start();
    expect(t.events.at(-1)).toMatchObject({ phase: "countdown", count: 3 });
    vi.advanceTimersByTime(700);
    expect(t.events.at(-1)).toMatchObject({ phase: "countdown", count: 2 });
    vi.advanceTimersByTime(1400);
    expect(t.recorder.phase).toBe("recording");
    expect(t.hooks.onStart).toHaveBeenCalled();
    vi.advanceTimersByTime(3000);
    expect(t.events.at(-1).elapsedMs).toBeGreaterThanOrEqual(2800);
    t.recorder.stop();
    expect(t.recorder.phase).toBe("idle");
    expect(t.download).toHaveBeenCalledTimes(1);
    expect(t.download.mock.calls[0][0].type).toBe("video/webm");
    expect(t.download.mock.calls[0][1]).toBe("warp-drive-20260102-030405.webm");
    expect(t.done).toHaveBeenCalledWith(expect.objectContaining({ ok: true }));
    expect(t.track.stop).toHaveBeenCalled();
    expect(t.hooks.onEnd).toHaveBeenCalledTimes(1);
  });

  it("stops by itself after the maximum length", () => {
    const t = setup();
    t.recorder.start({ countdown: false });
    expect(t.recorder.phase).toBe("recording");
    vi.advanceTimersByTime(MAX_RECORD_MS - 1);
    expect(t.download).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(t.download).toHaveBeenCalledTimes(1);
    expect(t.recorder.phase).toBe("idle");
  });

  it("cancelling the countdown records nothing", () => {
    const t = setup();
    t.recorder.start();
    t.recorder.stop();
    vi.advanceTimersByTime(5000);
    expect(t.recorder.phase).toBe("idle");
    expect(t.canvas.captureStream).not.toHaveBeenCalled();
    expect(t.download).not.toHaveBeenCalled();
    expect(t.done).toHaveBeenCalledWith(expect.objectContaining({ ok: false, cancelled: true }));
  });

  it("throws a recording away on cancel and never saves it", () => {
    const t = setup();
    t.recorder.start({ countdown: false });
    t.recorder.cancel();
    expect(t.download).not.toHaveBeenCalled();
    expect(t.track.stop).toHaveBeenCalled();
    vi.advanceTimersByTime(20_000);
    expect(t.download).not.toHaveBeenCalled();
  });

  it("cleans up and says so when the recorder cannot start", () => {
    const t = setup({ failStart: true });
    t.recorder.start({ countdown: false });
    expect(t.recorder.phase).toBe("idle");
    expect(t.track.stop).toHaveBeenCalled();
    expect(t.done).toHaveBeenCalledWith(expect.objectContaining({ ok: false, error: expect.any(String) }));
  });

  it("ignores a second start while busy and survives dispose", () => {
    const t = setup();
    t.recorder.start({ countdown: false });
    t.recorder.start({ countdown: false });
    expect(t.instances).toHaveLength(1);
    t.recorder.dispose();
    expect(t.recorder.phase).toBe("idle");
    vi.advanceTimersByTime(20_000);
    expect(t.download).not.toHaveBeenCalled();
  });
});
