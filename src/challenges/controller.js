import { evaluateCheck } from "./check.js";

/**
 * Plays a challenge: loads its starting blocks, watches the program on every change, and when the check
 * passes, remembers it and celebrates. Everything that touches the page is injected, so this is testable.
 *
 * @param {object} options
 * @param {import("./index.js").Challenge[]} options.challenges
 * @param {ReturnType<import("./progress.js").createChallengeProgress>} options.progress
 * @param {(workspace: object) => boolean} options.load put the starting blocks on screen; false if that failed
 * @param {() => object} options.getState the program on screen (serialized)
 * @param {() => string} options.getGlsl the GLSL it makes
 * @param {ReturnType<import("../ui/challenge-bar.js").createChallengeBar>} options.bar
 * @param {{ refresh: () => void }} [options.dialog]
 * @param {(message: string, isError?: boolean) => void} [options.say]
 */
export function createChallengeController({
  challenges,
  progress,
  load,
  getState,
  getGlsl,
  bar,
  dialog,
  say = () => {},
}) {
  /** @type {import("./index.js").Challenge | null} */
  let current = null;
  let starting = false;
  /** The challenge solved most recently, so "Next challenge" knows where to go after the celebration. */
  let lastSolved = null;

  const find = (id) => challenges.find((c) => c.id === id) ?? null;

  function show(challenge) {
    current = challenge;
    bar.showPlaying(challenge);
  }

  return {
    /** @returns {import("./index.js").Challenge | null} the challenge being played */
    get current() {
      return current;
    },

    /** Load a challenge's starting blocks and begin watching. @param {string} id @returns {boolean} */
    start(id) {
      const challenge = find(id);
      if (!challenge) return false;
      starting = true;
      let ok;
      try {
        ok = load(structuredClone(challenge.workspace));
      } finally {
        starting = false;
      }
      if (!ok) {
        say("That challenge couldn't be loaded.", true);
        return false;
      }
      progress.setActive(id);
      show(challenge);
      dialog?.refresh();
      return true;
    },

    /** Something else was loaded (an example, a project, New …): the challenge is over. */
    noteLoad() {
      if (starting || !current) return;
      current = null;
      progress.setActive(null);
      bar.hide();
    },

    /** After a page reload: carry on with the challenge that was open. @param {string | null} id */
    resume(id) {
      const challenge = id ? find(id) : null;
      if (!challenge) return;
      progress.setActive(challenge.id);
      show(challenge);
    },

    /** Leave the challenge; the blocks stay as they are. */
    quit() {
      current = null;
      progress.setActive(null);
      bar.hide();
      dialog?.refresh();
    },

    /** Start the same challenge again. */
    restart() {
      if (current) this.start(current.id);
    },

    /** Go to the challenge after the current (or the last finished) one. */
    next() {
      const id = current?.id ?? lastSolved;
      const i = challenges.findIndex((c) => c.id === id);
      const upcoming = challenges[i + 1];
      if (upcoming) this.start(upcoming.id);
      else this.quit();
    },

    /**
     * Look at the program on screen; call after every successful compile.
     * @returns {boolean} true if this call completed the challenge
     */
    evaluate() {
      if (!current) return false;
      const solved = evaluateCheck(current.check, { state: getState(), start: current.workspace, glsl: getGlsl() });
      if (!solved) return false;
      const done = current;
      const first = progress.complete(done.id);
      current = null;
      lastSolved = done.id;
      progress.setActive(null);
      const index = challenges.findIndex((c) => c.id === done.id);
      bar.showDone(done, challenges[index + 1], { allDone: challenges.every((c) => progress.isDone(c.id)) });
      dialog?.refresh();
      say(first ? `Challenge complete: ${done.title}! 🎉` : `${done.title}: done again! 🎉`);
      return true;
    },
  };
}
