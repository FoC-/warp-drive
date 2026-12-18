/**
 * A thin wrapper around `getUserMedia` + a Web Audio `AnalyserNode`. It never asks for the microphone by
 * itself: nothing happens until `start()` is called (from a click). Nothing is recorded, stored or sent
 * anywhere; the analyser just measures how loud each pitch is, and that number goes to the shader.
 *
 * Everything the browser provides is injected, so tests can use fakes.
 */

/** Why `start()` failed. */
export const MIC_PROBLEMS = {
  insecure: "The microphone only works on secure pages (https, or this computer's localhost).",
  unsupported: "This browser can't use a microphone here, so the demo beat keeps playing.",
  denied:
    "The microphone is blocked. Allow it with the 🔒 icon next to the web address, then try again. The demo beat keeps playing.",
  "no-device": "No microphone was found. Plug one in and try again. The demo beat keeps playing.",
  busy: "The microphone is being used by another program. The demo beat keeps playing.",
  error: "The microphone didn't start. The demo beat keeps playing.",
};

/** @param {any} err @returns {keyof typeof MIC_PROBLEMS} */
export function classifyMicError(err) {
  const name = String(err?.name ?? "");
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError")
    return "no-device";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "busy";
  return "error";
}

/**
 * @typedef {{ ok: true } | { ok: false, reason: keyof typeof MIC_PROBLEMS, message: string }} StartResult
 */

/**
 * @param {object} [environment] injected for tests
 * @param {{ getUserMedia?: (constraints: object) => Promise<any> } | null} [environment.mediaDevices]
 * @param {(new () => any) | null} [environment.AudioContextClass]
 * @param {boolean} [environment.isSecure]
 * @param {number} [environment.fftSize] analyser window (power of two)
 */
export function createMicrophone({
  mediaDevices = globalThis.navigator?.mediaDevices ?? null,
  AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext ?? null,
  isSecure = globalThis.isSecureContext !== false,
  fftSize = 512,
} = {}) {
  /** @type {{ stream: any, context: any, analyser: any, source: any, data: Uint8Array } | null} */
  let live = null;
  let starting = false;
  /** Bumped by every stop(), so a start() that was still waiting for permission can see it was cancelled. */
  let epoch = 0;
  /** @type {Set<() => void>} */
  const listeners = new Set();
  const notify = () => listeners.forEach((fn) => fn());

  const fail = (reason) => ({ ok: false, reason, message: MIC_PROBLEMS[reason] });

  function release(session) {
    try {
      session.source?.disconnect?.();
    } catch {
      // already disconnected
    }
    for (const track of session.stream?.getTracks?.() ?? []) {
      track.onended = null;
      track.stop();
    }
    try {
      session.context?.close?.()?.catch?.(() => {});
    } catch {
      // already closed
    }
  }

  function stop() {
    epoch++;
    const session = live;
    live = null;
    if (session) release(session);
    if (session || starting) notify();
  }

  return {
    /** @returns {boolean} the microphone is listening right now */
    get on() {
      return live !== null;
    },
    get starting() {
      return starting;
    },
    /** True where asking could work at all (secure page, API present). */
    get available() {
      return isSecure && typeof mediaDevices?.getUserMedia === "function" && AudioContextClass !== null;
    },
    /** @returns {Promise<StartResult>} */
    async start() {
      if (live) return { ok: true };
      if (!isSecure) return fail("insecure");
      if (typeof mediaDevices?.getUserMedia !== "function" || !AudioContextClass) return fail("unsupported");
      if (starting) return fail("busy");
      starting = true;
      const myEpoch = epoch;
      notify();
      let stream = null;
      let context = null;
      try {
        // Raw sound, not tuned for phone calls: echo cancelling and auto-gain would flatten the music.
        stream = await mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          video: false,
        });
        if (myEpoch !== epoch) {
          // Turned off (or the tab was hidden) while the permission prompt was open.
          for (const track of stream.getTracks?.() ?? []) track.stop();
          starting = false;
          notify();
          return fail("error");
        }
        context = new AudioContextClass();
        await context.resume?.();
        const analyser = context.createAnalyser();
        analyser.fftSize = fftSize;
        analyser.smoothingTimeConstant = 0.5;
        const source = context.createMediaStreamSource(stream);
        source.connect(analyser); // the analyser is NOT connected to the speakers: no feedback, nothing played
        live = { stream, context, analyser, source, data: new Uint8Array(analyser.frequencyBinCount) };
        for (const track of stream.getTracks?.() ?? []) track.onended = stop; // unplugged
        starting = false;
        notify();
        return { ok: true };
      } catch (err) {
        for (const track of stream?.getTracks?.() ?? []) track.stop();
        try {
          context?.close?.()?.catch?.(() => {});
        } catch {
          // ignore
        }
        starting = false;
        notify();
        return fail(classifyMicError(err));
      }
    },
    stop,
    /**
     * The newest frequency data, or null when the microphone is off.
     * @returns {{ data: Uint8Array, sampleRate: number, fftSize: number } | null}
     */
    read() {
      if (!live) return null;
      live.analyser.getByteFrequencyData(live.data);
      return { data: live.data, sampleRate: live.context.sampleRate, fftSize: live.analyser.fftSize };
    },
    /** Call `fn` whenever the on/off/starting state changes. @returns {() => void} stop listening */
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
