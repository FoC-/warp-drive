import { listen } from "./dom.js";

/** Said in the tooltip and in Help: the promise about the microphone. */
export const MIC_PRIVACY =
  "Your sound never leaves this device. It is never saved or recorded: the picture just reacts to how loud it is.";

const TITLE_OFF = `Use your microphone to move the picture. ${MIC_PRIVACY}`;
const TITLE_ON = "Turn the microphone off";

/**
 * The "Turn on microphone" button on the picture. It is only shown while the program has a sound block,
 * and the microphone is only ever asked for after a click on it. While the microphone is off, the picture
 * reacts to a pretend "demo beat" and the button says so.
 *
 * It switches the microphone off again when the user presses it, when the page is hidden or closed, and when
 * the page is left, so the browser's red "recording" dot never stays on.
 *
 * Expected markup: a `<button>` with `[data-mic-label]` and `[data-mic-tag]` children.
 *
 * @param {HTMLButtonElement} button
 * @param {object} options
 * @param {ReturnType<import("../audio/microphone.js").createMicrophone>} options.mic
 * @param {(message: string, isError: boolean) => void} options.say short message for the user
 * @param {Document} [options.document]
 * @param {Window} [options.window]
 * @returns {{ setVisible: (visible: boolean) => void, sync: () => void, dispose: () => void }}
 */
export function createMicButton(
  button,
  { mic, say, document: doc = globalThis.document, window: win = globalThis.window }
) {
  const label = /** @type {HTMLElement} */ (button.querySelector("[data-mic-label]"));
  const tag = /** @type {HTMLElement} */ (button.querySelector("[data-mic-tag]"));
  let blocked = false;

  function sync() {
    const on = mic.on;
    button.setAttribute("aria-pressed", String(on));
    button.dataset.state = on ? "on" : mic.starting ? "starting" : blocked ? "blocked" : "off";
    button.disabled = mic.starting;
    label.textContent = on ? "Microphone on" : mic.starting ? "Waiting for permission…" : "Turn on microphone";
    tag.textContent = on ? "listening" : "demo beat";
    tag.title = on ? "" : "Pretend music, so the sound blocks still move. Turn the microphone on to use real sound.";
    button.title = on ? TITLE_ON : TITLE_OFF;
    button.setAttribute("aria-label", on ? "Turn the microphone off" : "Turn on microphone. Demo beat is playing.");
  }

  async function click() {
    if (mic.on) {
      mic.stop();
      blocked = false;
      say("Microphone off", false);
      return;
    }
    const result = await mic.start();
    if (result.ok) {
      blocked = false;
      say("Microphone on. Make some noise! 🎤", false);
    } else {
      blocked = result.reason === "denied";
      say(result.message, true);
    }
    sync();
  }

  /** Hidden tab or closed page: let go of the microphone right away (the user can turn it on again). */
  function release() {
    if (!mic.on && !mic.starting) return;
    mic.stop();
    say("Microphone turned off. Press the button to use it again.", false);
  }

  const offs = [
    listen(button, "click", click),
    listen(win, "pagehide", release),
    listen(doc, "visibilitychange", () => {
      if (doc.visibilityState === "hidden" || doc.hidden) release();
    }),
    mic.onChange(sync),
  ];
  sync();

  return {
    setVisible(visible) {
      button.hidden = !visible;
      // The program lost its sound blocks: nothing needs the microphone any more.
      if (!visible && (mic.on || mic.starting)) mic.stop();
    },
    sync,
    dispose() {
      offs.forEach((off) => off());
      mic.stop();
    },
  };
}
