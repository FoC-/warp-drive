import { h, listen } from "./dom.js";
import { starsElement } from "./challenges-view.js";

/**
 * The strip above the blocks while a challenge is being played: its goal, a hint button, Restart and Quit.
 * When the challenge is solved it turns into a celebration (a small confetti burst, see styles.css; still
 * and quiet with reduced motion) with a "Next challenge" button.
 *
 * Expected markup: an element with `hidden`, which this fills.
 *
 * @param {HTMLElement} root
 * @param {object} options
 * @param {() => void} options.onRestart
 * @param {() => void} options.onQuit
 * @param {() => void} options.onNext
 * @param {() => void} options.onOpenList
 * @returns {{
 *   showPlaying: (challenge: import("../challenges/index.js").Challenge) => void,
 *   showDone: (challenge: import("../challenges/index.js").Challenge, next: import("../challenges/index.js").Challenge | undefined, options?: { allDone?: boolean }) => void,
 *   hide: () => void,
 *   dispose: () => void
 * }}
 */
export function createChallengeBar(root, { onRestart, onQuit, onNext, onOpenList }) {
  let offs = [];
  let timer = 0;
  const clear = () => {
    offs.forEach((off) => off());
    offs = [];
    clearTimeout(timer);
    root.classList.remove("celebrate");
  };
  const button = (text, label, handler, cls = "btn btn-quiet") => {
    const el = h("button", { type: "button", class: cls, "aria-label": label, title: label }, text);
    offs.push(listen(el, "click", handler));
    return el;
  };

  return {
    showPlaying(challenge) {
      clear();
      root.dataset.state = "playing";
      const hint = h("p", { class: "challenge-bar-hint", id: "challenge-bar-hint", hidden: true }, challenge.hint);
      const hintButton = h(
        "button",
        {
          type: "button",
          class: "btn btn-quiet",
          "aria-expanded": "false",
          "aria-controls": "challenge-bar-hint",
        },
        "💡 Hint"
      );
      offs.push(
        listen(hintButton, "click", () => {
          hint.hidden = !hint.hidden;
          hintButton.setAttribute("aria-expanded", String(!hint.hidden));
        })
      );
      root.replaceChildren(
        h(
          "div",
          { class: "challenge-bar-row" },
          h("span", { class: "challenge-bar-icon", "aria-hidden": "true" }, "🎯"),
          h(
            "div",
            { class: "challenge-bar-text" },
            h("strong", {}, challenge.title, " ", starsElement(challenge.difficulty)),
            h("span", { class: "challenge-bar-goal" }, challenge.goal)
          ),
          hintButton,
          button("↺", "Restart this challenge", onRestart),
          button("🎯", "All challenges", onOpenList),
          button("✕", "Stop this challenge", onQuit)
        ),
        hint
      );
      root.hidden = false;
    },
    showDone(challenge, next, { allDone = false } = {}) {
      clear();
      root.dataset.state = "done";
      root.replaceChildren(
        h(
          "div",
          { class: "challenge-bar-row" },
          h("span", { class: "challenge-bar-icon", "aria-hidden": "true" }, "🎉"),
          h(
            "div",
            { class: "challenge-bar-text", role: "status" },
            h("strong", {}, `Challenge complete: ${challenge.title}!`),
            h(
              "span",
              { class: "challenge-bar-goal" },
              next
                ? "Ready for another one?"
                : allDone
                  ? "That was the last one. You're a shader master! 🏆"
                  : "That was the last one in the list. Try the ones you skipped!"
            )
          ),
          next
            ? button("Next challenge ➜", `Next challenge: ${next.title}`, onNext, "btn btn-primary")
            : button("All challenges", "All challenges", onOpenList, "btn btn-primary"),
          button("✕", "Close", onQuit)
        )
      );
      root.hidden = false;
      root.classList.add("celebrate");
      timer = setTimeout(() => root.classList.remove("celebrate"), 2600);
    },
    hide() {
      clear();
      root.hidden = true;
      root.replaceChildren();
      delete root.dataset.state;
    },
    dispose: clear,
  };
}
