import { createRecorder, recordingSupport } from "../capture/recorder.js";
import { listen } from "./dom.js";

/** @param {number} ms @returns {string} e.g. "0:07" */
export function formatElapsed(ms) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * The Record button(s) and the red "recording" strip. Several buttons can control the same recording
 * (the one on the picture and the one in the phone menu). While busy, pressing a button stops the
 * recording (or cancels the countdown).
 *
 * Expected markup: `indicator` holds `[data-rec-text]` and a `[data-rec-stop]` button.
 *
 * @param {object} options
 * @param {HTMLButtonElement[]} options.buttons
 * @param {HTMLElement} options.indicator
 * @param {() => HTMLCanvasElement | null} options.getCanvas
 * @param {(message: string, isError: boolean) => void} options.say shows a short message to the user
 * @param {typeof MediaRecorder | undefined} [options.MediaRecorder]
 * @param {boolean} [options.saveData] the browser asked for less data use
 * @param {Document} [options.document]
 * @param {(blob: Blob, filename: string) => void} [options.download]
 * @param {() => void} [options.onStart]
 * @param {() => void} [options.onEnd]
 * @returns {{ supported: boolean, reason: string, toggle: () => void, dispose: () => void }}
 */
export function createRecordControls({
  buttons,
  indicator,
  getCanvas,
  say,
  MediaRecorder = globalThis.MediaRecorder,
  saveData = false,
  document: doc = globalThis.document,
  download,
  onStart,
  onEnd,
}) {
  const support = recordingSupport({ canvas: getCanvas(), MediaRecorder, saveData });
  const text = /** @type {HTMLElement} */ (indicator.querySelector("[data-rec-text]"));
  const stopButton = /** @type {HTMLButtonElement} */ (indicator.querySelector("[data-rec-stop]"));
  const idleTitle = "Record a short video (up to 10 seconds)";

  const setButtons = (patch) => {
    for (const b of buttons) {
      if (patch.label !== undefined) {
        b.setAttribute("aria-label", patch.label);
        b.title = patch.title ?? patch.label;
      }
      if (patch.pressed !== undefined) b.setAttribute("aria-pressed", String(patch.pressed));
    }
  };

  if (!support.ok) {
    if (support.hidden) {
      for (const b of buttons) b.hidden = true;
    } else {
      for (const b of buttons) {
        b.disabled = true;
        b.title = support.reason;
        b.setAttribute("aria-label", `Record (${support.reason})`);
      }
    }
    indicator.hidden = true;
    return { supported: false, reason: support.reason, toggle() {}, dispose() {} };
  }

  const recorder = createRecorder({
    getCanvas,
    MediaRecorder,
    mimeType: support.mimeType,
    download,
    onStart,
    onEnd,
    onChange: ({ phase, count, elapsedMs }) => {
      indicator.hidden = phase === "idle";
      indicator.dataset.phase = phase;
      if (phase === "countdown") text.textContent = `Get ready… ${count}`;
      else if (phase === "recording") text.textContent = `REC ${formatElapsed(elapsedMs)} / 0:10`;
      stopButton.textContent = phase === "countdown" ? "Cancel" : "Stop";
      const busy = phase !== "idle";
      setButtons(
        busy
          ? { label: phase === "countdown" ? "Cancel recording" : "Stop recording", pressed: true }
          : { label: "Record a video", title: idleTitle, pressed: false }
      );
    },
    onDone: (result) => {
      if (result.ok) say(`Video saved 🎬 (${result.filename})`, false);
      else say(result.error, !result.cancelled);
    },
  });
  setButtons({ label: "Record a video", title: idleTitle, pressed: false });

  const toggle = () => {
    if (recorder.phase === "idle") recorder.start();
    else recorder.stop();
  };
  const offs = [
    ...buttons.map((b) => listen(b, "click", toggle)),
    listen(stopButton, "click", () => recorder.stop()),
    // A hidden tab stops drawing, so the video would freeze: drop it instead of saving a broken file.
    listen(doc, "visibilitychange", () => {
      if (doc.hidden && recorder.phase !== "idle") {
        recorder.cancel();
      }
    }),
    listen(globalThis, "pagehide", () => recorder.cancel()),
  ];
  return {
    supported: true,
    reason: "",
    toggle,
    dispose() {
      offs.forEach((off) => off());
      recorder.dispose();
    },
  };
}
