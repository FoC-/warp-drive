import { downloadBlob, timestampName } from "./download.js";

/** Longest video, in milliseconds. */
export const MAX_RECORD_MS = 10_000;
/** Seconds counted down before recording starts. */
export const COUNTDOWN_STEPS = 3;
const COUNTDOWN_STEP_MS = 700;
const TICK_MS = 200;

/** Best first. WebM with VP9 is the smallest; Safari falls back to MP4 if it can. */
export const MIME_CANDIDATES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];

/**
 * Pick the first video format the browser can record.
 * @param {{ isTypeSupported?: (type: string) => boolean } | undefined} MediaRecorderCtor
 * @returns {string | null}
 */
export function pickMimeType(MediaRecorderCtor) {
  const supported = MediaRecorderCtor?.isTypeSupported;
  if (typeof supported !== "function") return null;
  return MIME_CANDIDATES.find((type) => supported.call(MediaRecorderCtor, type)) ?? null;
}

/**
 * Can this browser record the canvas? `reason` is kid-friendly text for the Help panel / tooltip.
 * @param {{ canvas: { captureStream?: Function } | null, MediaRecorder?: any, saveData?: boolean }} env
 * @returns {{ ok: true, mimeType: string } | { ok: false, reason: string, hidden: boolean }}
 *   `hidden`: there is no point showing the button at all (vs. shown but switched off)
 */
export function recordingSupport({ canvas, MediaRecorder, saveData = false }) {
  if (!canvas || typeof canvas.captureStream !== "function" || typeof MediaRecorder !== "function") {
    return { ok: false, hidden: true, reason: "This browser can't record videos of the picture." };
  }
  const mimeType = pickMimeType(MediaRecorder);
  if (!mimeType) {
    return { ok: false, hidden: true, reason: "This browser can't make a video file from the picture." };
  }
  if (saveData) {
    return { ok: false, hidden: false, reason: "Recording is switched off because Data Saver is on." };
  }
  return { ok: true, mimeType };
}

/**
 * @typedef {object} RecorderEvents
 * @property {(state: { phase: "idle" | "countdown" | "recording", count: number, elapsedMs: number }) => void} onChange
 *   Called on every change: countdown number, elapsed time, and when it goes back to idle.
 * @property {(result: { ok: true, filename: string, size: number } | { ok: false, error: string, cancelled?: boolean }) => void} onDone
 */

/**
 * Records a canvas to a video file: optional 3-2-1 countdown, then up to `MAX_RECORD_MS`, then a download.
 * One recording at a time. Everything is cleaned up on stop, error, page hide and `dispose()`.
 *
 * @param {object} options
 * @param {() => HTMLCanvasElement | null} options.getCanvas
 * @param {typeof MediaRecorder} options.MediaRecorder
 * @param {string} options.mimeType from `recordingSupport`
 * @param {RecorderEvents["onChange"]} options.onChange
 * @param {RecorderEvents["onDone"]} options.onDone
 * @param {(blob: Blob, filename: string) => void} [options.download]
 * @param {() => Date} [options.now]
 * @param {number} [options.maxMs]
 * @param {number} [options.frameRate]
 * @param {() => void} [options.onStart] a recording really begins (e.g. to un-pause the picture)
 * @param {() => void} [options.onEnd] the recording is over, whatever the reason
 */
export function createRecorder({
  getCanvas,
  MediaRecorder,
  mimeType,
  onChange,
  onDone,
  download = downloadBlob,
  now = () => new Date(),
  maxMs = MAX_RECORD_MS,
  frameRate = 30,
  onStart = () => {},
  onEnd = () => {},
}) {
  /** @type {"idle" | "countdown" | "recording"} */
  let phase = "idle";
  let count = 0;
  let startedAt = 0;
  let timers = [];
  /** @type {MediaRecorder | null} */
  let recorder = null;
  /** @type {MediaStream | null} */
  let stream = null;
  let chunks = [];
  /** What to do when the recorder reports "stopped": save the file or throw it away. */
  let keep = true;

  const clearTimers = () => {
    for (const t of timers) {
      clearTimeout(t);
      clearInterval(t);
    }
    timers = [];
  };
  const emit = () => onChange({ phase, count, elapsedMs: phase === "recording" ? Date.now() - startedAt : 0 });

  function cleanup() {
    clearTimers();
    for (const track of stream?.getTracks?.() ?? []) track.stop();
    stream = null;
    recorder = null;
    chunks = [];
    const wasActive = phase !== "idle";
    phase = "idle";
    count = 0;
    emit();
    if (wasActive) onEnd();
  }

  function fail(message) {
    keep = false;
    cleanup();
    onDone({ ok: false, error: message });
  }

  function begin() {
    const canvas = getCanvas();
    if (!canvas) return fail("There is no picture to record.");
    try {
      stream = canvas.captureStream(frameRate);
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
    } catch (err) {
      console.warn("Recording could not start:", err);
      return fail("Recording could not start in this browser.");
    }
    const mine = recorder;
    chunks = [];
    keep = true;
    mine.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    mine.onerror = () => {
      if (recorder === mine) fail("The recording stopped because of an error.");
    };
    mine.onstop = () => {
      if (recorder !== mine) return;
      const type = mimeType.split(";")[0];
      const blob = new Blob(chunks, { type });
      const shouldKeep = keep;
      cleanup();
      if (!shouldKeep) return;
      if (blob.size === 0) return onDone({ ok: false, error: "The video came out empty. Try again." });
      const filename = timestampName(type === "video/mp4" ? "mp4" : "webm", now());
      try {
        download(blob, filename);
      } catch (err) {
        console.warn("Download failed:", err);
        return onDone({ ok: false, error: "Your browser wouldn't save the video." });
      }
      onDone({ ok: true, filename, size: blob.size });
    };
    try {
      onStart();
      mine.start(1000);
    } catch (err) {
      console.warn("Recording could not start:", err);
      return fail("Recording could not start in this browser.");
    }
    phase = "recording";
    startedAt = Date.now();
    emit();
    timers.push(
      setInterval(emit, TICK_MS),
      setTimeout(() => stop(), maxMs)
    );
  }

  /** Stop and save. */
  function stop() {
    if (phase === "recording" && recorder && recorder.state !== "inactive") {
      try {
        recorder.stop(); // `onstop` saves the file
        return;
      } catch (err) {
        console.warn("Recording could not stop cleanly:", err);
        fail("The recording could not be finished.");
        return;
      }
    }
    if (phase !== "idle") cancel();
  }

  /** Throw the recording away (or abort the countdown). */
  function cancel() {
    if (phase === "idle") return;
    const wasRecording = phase === "recording";
    keep = false;
    const active = recorder;
    if (wasRecording && active && active.state !== "inactive") {
      try {
        active.stop();
      } catch {
        // already stopped
      }
    }
    cleanup();
    onDone({ ok: false, cancelled: true, error: "Recording cancelled." });
  }

  /** Start: 3-2-1, then record. Does nothing if already busy. @param {{ countdown?: boolean }} [options] */
  function start({ countdown = true } = {}) {
    if (phase !== "idle") return;
    keep = true;
    if (!countdown) {
      phase = "recording";
      begin();
      return;
    }
    phase = "countdown";
    count = COUNTDOWN_STEPS;
    emit();
    timers.push(
      setInterval(() => {
        count -= 1;
        if (count > 0) return emit();
        clearTimers();
        begin();
      }, COUNTDOWN_STEP_MS)
    );
  }

  return {
    start,
    stop,
    cancel,
    /** @returns {"idle" | "countdown" | "recording"} */
    get phase() {
      return phase;
    },
    dispose() {
      keep = false;
      if (phase !== "idle") {
        try {
          if (recorder && recorder.state !== "inactive") recorder.stop();
        } catch {
          // ignore
        }
        cleanup();
      }
    },
  };
}
