import { h } from "./dom.js";

/** @param {number} n 1..3 @returns {string} e.g. "★★☆" */
export const stars = (n) => "★".repeat(n) + "☆".repeat(3 - n);

/** The stars as an element: earned ones bright, the rest dim. @param {number} n 1..3 @param {string} [label] */
export function starsElement(n, label) {
  return h(
    "span",
    { class: "challenge-stars", ...(label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" }) },
    h("span", { class: "star-on" }, "★".repeat(n)),
    h("span", { class: "star-off" }, "★".repeat(3 - n))
  );
}

/**
 * One challenge as a card: number or tick, title, stars, goal, a hint behind a button, and a Start button.
 * Shared by the Challenges dialog and the Challenges tab of the help drawer.
 *
 * @param {import("../challenges/index.js").Challenge} challenge
 * @param {{ index: number, done: boolean, active: boolean, onStart: (challenge: import("../challenges/index.js").Challenge) => void }} options
 * @returns {HTMLElement}
 */
export function challengeCard(challenge, { index, done, active, onStart }) {
  const hint = h("p", { class: "challenge-hint", id: `hint-${challenge.id}`, hidden: true }, challenge.hint);
  const hintButton = h(
    "button",
    {
      type: "button",
      class: "btn btn-quiet challenge-hint-btn",
      "aria-expanded": "false",
      "aria-controls": `hint-${challenge.id}`,
      onclick: () => {
        hint.hidden = !hint.hidden;
        hintButton.setAttribute("aria-expanded", String(!hint.hidden));
        hintButton.textContent = hint.hidden ? "💡 Show me a hint" : "Hide the hint";
      },
    },
    "💡 Show me a hint"
  );
  return h(
    "li",
    { class: "challenge-card", dataset: { id: challenge.id, done: String(done), active: String(active) } },
    h(
      "div",
      { class: "challenge-top" },
      h("span", { class: "challenge-badge", "aria-hidden": "true" }, done ? "✔" : String(index + 1)),
      h("h3", { class: "challenge-title" }, challenge.title, done ? h("span", { class: "sr-only" }, " (done)") : null),
      starsElement(challenge.difficulty, `Difficulty ${challenge.difficulty} of 3`)
    ),
    h("p", { class: "challenge-goal" }, challenge.goal),
    hint,
    h(
      "div",
      { class: "challenge-actions" },
      hintButton,
      h(
        "button",
        {
          type: "button",
          class: `btn ${done ? "" : "btn-primary"}`.trim(),
          "data-challenge-start": challenge.id,
          "aria-label": `${done ? "Play again" : active ? "Restart" : "Start"}: ${challenge.title}`,
          onclick: () => onStart(challenge),
        },
        done ? "Play again" : active ? "Restart" : "Start"
      )
    )
  );
}

/** @param {number} done @param {number} total */
export const progressText = (done, total) =>
  done >= total && total > 0 ? `All ${total} challenges done! 🏆` : `${done} of ${total} challenges done`;
