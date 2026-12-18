import { describe, expect, it, vi } from "vitest";
import {
  BANDS,
  averageBins,
  bandLevels,
  binRange,
  clamp01,
  demoBeat,
  smooth,
  smoothBands,
  toVec4,
} from "./analysis.js";
import { MIC_PROBLEMS, classifyMicError, createMicrophone } from "./microphone.js";
import { createAudioInput } from "./audio-input.js";

const FORMAT = { sampleRate: 48000, fftSize: 512 }; // 93.75 Hz per bin, 256 bins

describe("analysis maths", () => {
  it("maps frequencies to bins", () => {
    expect(binRange(48000, 512, [0, 100])).toEqual([0, 2]);
    const [first, last] = binRange(48000, 512, BANDS.treble);
    expect(first).toBe(21);
    expect(last).toBe(86);
    expect(binRange(48000, 512, [30000, 40000])[1]).toBeLessThanOrEqual(255); // never past the last bin
  });

  it("averages bins into 0..1", () => {
    expect(averageBins([255, 255, 0, 0], [0, 1])).toBe(1);
    expect(averageBins([0, 255], [0, 1])).toBeCloseTo(0.5);
    expect(averageBins([], [0, 3])).toBe(0);
  });

  it("silence is zero and a loud low rumble is bass, not treble", () => {
    expect(bandLevels(new Uint8Array(256), FORMAT)).toEqual({ level: 0, bass: 0, mid: 0, treble: 0 });
    const rumble = new Uint8Array(256);
    for (let i = 0; i < 3; i++) rumble[i] = 255; // 0..281 Hz
    const l = bandLevels(rumble, FORMAT);
    expect(l.bass).toBeGreaterThan(0.7);
    expect(l.treble).toBe(0);
    expect(l.level).toBeGreaterThan(0.3);
  });

  it("a whistle moves treble (boosted) and everything stays within 0..1", () => {
    const whistle = new Uint8Array(256);
    for (let i = 21; i <= 86; i++) whistle[i] = 150;
    const l = bandLevels(whistle, FORMAT);
    expect(l.treble).toBeGreaterThan(0.9);
    expect(l.bass).toBe(0);
    const everything = new Uint8Array(256).fill(255);
    for (const v of Object.values(bandLevels(everything, FORMAT))) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("clamps junk", () => {
    expect([clamp01(-1), clamp01(2), clamp01(NaN), clamp01(0.3)]).toEqual([0, 1, 0, 0.3]);
  });

  it("smoothing rises quickly, falls slowly, and holds when no time has passed", () => {
    const up = smooth(0, 1, 0.05);
    const down = smooth(1, 0, 0.05);
    expect(up).toBeGreaterThan(0.6);
    expect(down).toBeGreaterThan(0.8);
    expect(1 - down).toBeLessThan(up);
    expect(smooth(0.4, 1, 0)).toBe(0.4);
    expect(smooth(0.4, 1, -1)).toBe(0.4);
    expect(smooth(0, 1, 100)).toBeCloseTo(1);
    expect(
      smoothBands({ level: 0, bass: 0, mid: 0, treble: 0 }, { level: 1, bass: 1, mid: 0, treble: 0 }, 1).bass
    ).toBeGreaterThan(0.99);
  });

  it("toVec4 orders the channels like the shader reads them", () => {
    expect(toVec4({ level: 0.1, bass: 0.2, mid: 0.3, treble: 0.4 })).toEqual([0.1, 0.2, 0.3, 0.4]);
  });
});

describe("demoBeat", () => {
  it("is always within 0..1 and deterministic", () => {
    for (let t = 0; t < 20; t += 0.037) {
      const b = demoBeat(t);
      for (const v of Object.values(b)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
      expect(demoBeat(t)).toEqual(b);
    }
  });

  it("really beats: bass jumps on the beat and fades before the next one", () => {
    expect(demoBeat(0).bass).toBeGreaterThan(0.95);
    expect(demoBeat(0.4).bass).toBeLessThan(0.3);
    expect(demoBeat(0.5).bass).toBeGreaterThan(0.95);
    // The loudness moves (a picture driven by it would visibly pulse).
    const levels = Array.from({ length: 50 }, (_, i) => demoBeat(i * 0.02).level);
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(0.3);
  });
});

/** A pretend browser: getUserMedia, AudioContext, analyser. */
function fakeEnvironment({ rejectWith, secure = true, withApi = true } = {}) {
  const track = { stop: vi.fn(), onended: null };
  const stream = { getTracks: () => [track] };
  const analyser = {
    fftSize: 0,
    frequencyBinCount: 256,
    smoothingTimeConstant: 0,
    getByteFrequencyData: vi.fn((data) => data.fill(100)),
  };
  const source = { connect: vi.fn(), disconnect: vi.fn() };
  const context = {
    sampleRate: 48000,
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    createAnalyser: () => analyser,
    createMediaStreamSource: vi.fn(() => source),
  };
  const getUserMedia = vi.fn(async () => {
    if (rejectWith) throw Object.assign(new Error("nope"), { name: rejectWith });
    return stream;
  });
  return {
    track,
    analyser,
    source,
    context,
    getUserMedia,
    options: {
      mediaDevices: withApi ? { getUserMedia } : null,
      AudioContextClass: withApi
        ? function () {
            return context;
          }
        : null,
      isSecure: secure,
    },
  };
}

describe("microphone wrapper", () => {
  it("asks for nothing until start() is called", () => {
    const env = fakeEnvironment();
    const mic = createMicrophone(env.options);
    expect(env.getUserMedia).not.toHaveBeenCalled();
    expect(mic.on).toBe(false);
    expect(mic.read()).toBeNull();
    expect(mic.available).toBe(true);
  });

  it("starts, reads frequency data, and is not wired to the speakers", async () => {
    const env = fakeEnvironment();
    const mic = createMicrophone(env.options);
    expect(await mic.start()).toEqual({ ok: true });
    expect(mic.on).toBe(true);
    expect(env.getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
    expect(env.source.connect).toHaveBeenCalledWith(env.analyser); // and nothing else: no destination
    const frame = mic.read();
    expect(frame.sampleRate).toBe(48000);
    expect(frame.data[0]).toBe(100);
  });

  it("stop() ends every track, closes the context and tells listeners", async () => {
    const env = fakeEnvironment();
    const mic = createMicrophone(env.options);
    const changed = vi.fn();
    mic.onChange(changed);
    await mic.start();
    changed.mockClear();
    mic.stop();
    expect(env.track.stop).toHaveBeenCalled();
    expect(env.context.close).toHaveBeenCalled();
    expect(env.source.disconnect).toHaveBeenCalled();
    expect(mic.on).toBe(false);
    expect(mic.read()).toBeNull();
    expect(changed).toHaveBeenCalled();
    mic.stop(); // harmless twice
  });

  it("an unplugged microphone (track ended) switches itself off", async () => {
    const env = fakeEnvironment();
    const mic = createMicrophone(env.options);
    await mic.start();
    env.track.onended();
    expect(mic.on).toBe(false);
  });

  it.each([
    ["NotAllowedError", "denied"],
    ["SecurityError", "denied"],
    ["NotFoundError", "no-device"],
    ["NotReadableError", "busy"],
    ["WeirdError", "error"],
  ])("friendly result for %s", async (name, reason) => {
    const env = fakeEnvironment({ rejectWith: name });
    const mic = createMicrophone(env.options);
    const result = await mic.start();
    expect(result).toEqual({ ok: false, reason, message: MIC_PROBLEMS[reason] });
    expect(mic.on).toBe(false);
    expect(mic.starting).toBe(false);
    expect(classifyMicError({ name })).toBe(reason);
  });

  it("explains an insecure page and a browser without the API, without asking", async () => {
    const insecure = fakeEnvironment({ secure: false });
    expect((await createMicrophone(insecure.options).start()).reason).toBe("insecure");
    expect(insecure.getUserMedia).not.toHaveBeenCalled();
    const none = createMicrophone(fakeEnvironment({ withApi: false }).options);
    expect(none.available).toBe(false);
    expect((await none.start()).reason).toBe("unsupported");
  });

  it("releases a microphone that was granted after the person already turned it off", async () => {
    const env = fakeEnvironment();
    let grant;
    env.getUserMedia.mockImplementation(() => new Promise((resolve) => (grant = resolve)));
    const mic = createMicrophone(env.options);
    const pending = mic.start();
    expect(mic.starting).toBe(true);
    mic.stop(); // e.g. the tab was hidden while the permission prompt was open
    grant({ getTracks: () => [env.track] });
    const result = await pending;
    expect(result.ok).toBe(false);
    expect(env.track.stop).toHaveBeenCalled();
    expect(mic.on).toBe(false);
  });
});

describe("audio input", () => {
  it("plays the demo beat while the microphone is off", () => {
    const mic = { read: () => null, on: false };
    const input = createAudioInput({ mic });
    expect(input.read(0)).toEqual(toVec4(demoBeat(0)));
    expect(input.mode()).toBe("demo");
  });

  it("uses smoothed microphone bands when it is on", () => {
    let time = 0;
    const data = new Uint8Array(256);
    for (let i = 0; i < 3; i++) data[i] = 255;
    const mic = { read: () => ({ data, ...FORMAT }), on: true };
    const input = createAudioInput({ mic, now: () => time });
    const first = input.read(0);
    expect(first[1]).toBeGreaterThan(0.7); // bass
    expect(first[3]).toBe(0);
    data.fill(0);
    time += 16;
    const next = input.read(0.016);
    expect(next[1]).toBeGreaterThan(0.5); // still fading, not cut off
    expect(next[1]).toBeLessThan(first[1]);
    expect(input.mode()).toBe("mic");
  });
});
