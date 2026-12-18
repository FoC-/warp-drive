import { bandLevels, demoBeat, smoothBands, toVec4 } from "./analysis.js";

/**
 * What the shader's `iAudio` uniform is fed with: the microphone when it is on, otherwise a pretend
 * "demo beat" so the sound blocks still do something visible.
 *
 * @param {object} options
 * @param {ReturnType<import("./microphone.js").createMicrophone>} options.mic
 * @param {() => number} [options.now] wall clock in ms (smoothing must keep working while the picture is paused)
 * @returns {{ read: (t: number) => [number, number, number, number], mode: () => "mic" | "demo" }}
 */
export function createAudioInput({ mic, now = () => globalThis.performance?.now() ?? Date.now() }) {
  let smoothed = { level: 0, bass: 0, mid: 0, treble: 0 };
  let last = null;
  return {
    /** @param {number} t shader time in seconds (drives the demo beat) */
    read(t) {
      const frame = mic.read();
      if (!frame) {
        last = null;
        return toVec4(demoBeat(t));
      }
      const time = now();
      const dt = last === null ? 1 : Math.min(0.25, Math.max(0, (time - last) / 1000));
      last = time;
      smoothed = smoothBands(smoothed, bandLevels(frame.data, frame), dt);
      return toVec4(smoothed);
    },
    mode: () => (mic.on ? "mic" : "demo"),
  };
}
