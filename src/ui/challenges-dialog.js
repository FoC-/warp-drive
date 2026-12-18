import { closeDialog, listen, openDialog } from "./dom.js";
import { challengeCard, progressText } from "./challenges-view.js";

/**
 * The Challenges dialog: a grid of mission cards with a progress line. Choosing one calls `onStart(challenge)`.
 *
 * Expected markup: a `<dialog>` with `[data-challenges-close]`, `[data-challenges-progress]` and
 * `[data-challenges-list]` (a `<ul>`).
 *
 * @param {HTMLDialogElement} dialog
 * @param {object} options
 * @param {import("../challenges/index.js").Challenge[]} options.challenges
 * @param {ReturnType<import("../challenges/progress.js").createChallengeProgress>} options.progress
 * @param {(challenge: import("../challenges/index.js").Challenge) => void} options.onStart
 * @returns {{ show: () => void, hide: () => void, refresh: () => void, dispose: () => void }}
 */
export function createChallengesDialog(dialog, { challenges, progress, onStart }) {
  const $ = (selector) => /** @type {HTMLElement} */ (dialog.querySelector(selector));
  const list = $("[data-challenges-list]");
  const summary = $("[data-challenges-progress]");

  function refresh() {
    list.replaceChildren(
      ...challenges.map((c, index) =>
        challengeCard(c, {
          index,
          done: progress.isDone(c.id),
          active: progress.active() === c.id,
          onStart: (challenge) => {
            hide();
            onStart(challenge);
          },
        })
      )
    );
    summary.textContent = progressText(progress.done().length, challenges.length);
  }

  function hide() {
    closeDialog(dialog);
  }

  const offs = [
    listen($("[data-challenges-close]"), "click", hide),
    // A click on the backdrop (the dialog element itself) closes it.
    listen(dialog, "click", (e) => {
      if (e.target === dialog) hide();
    }),
  ];

  return {
    show() {
      refresh();
      openDialog(dialog);
      dialog.querySelector("[data-challenge-start]")?.focus();
    },
    hide,
    refresh,
    dispose: () => offs.forEach((off) => off()),
  };
}
