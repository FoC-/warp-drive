import { glossary, startSteps, tips, blocks as blockHelp } from "../help/content.js";
import { h } from "./dom.js";
import { challengeCard, progressText } from "./challenges-view.js";

/**
 * Pure builders for the help drawer's content. Each returns a DOM node; nothing here talks to
 * Blockly or to storage, so they are easy to test and to restyle.
 */

/** @param {string} type */
const nameOf = (type) => blockHelp[type]?.name ?? type;

/**
 * The help card for one block (used in the drawer's Explain mode and in the blocks list).
 * @param {string} type
 * @param {{ onChip?: (type: string) => void }} [options] called when a "goes with" chip is pressed
 * @returns {HTMLElement}
 */
export function blockCard(type, { onChip } = {}) {
  const help = blockHelp[type];
  if (!help) return h("p", { class: "help-empty" }, "No help for this block yet.");
  return h(
    "div",
    { class: "help-card-body", "data-type": type },
    h("h3", {}, help.name),
    h("p", { class: "help-what" }, help.what),
    h("p", { class: "help-try" }, h("strong", {}, "Try: "), help.example),
    help.goesWith.length
      ? h(
          "p",
          { class: "help-chips" },
          h("span", { class: "help-chips-label" }, "Goes with: "),
          ...help.goesWith.map((t) =>
            h("button", { class: "chip", type: "button", "data-chip": t, onclick: () => onChip?.(t) }, nameOf(t))
          )
        )
      : null
  );
}

/** "Start here": four steps, tips and a way back to the welcome dialog. */
export function startView({ onWelcome }) {
  return h(
    "div",
    { class: "help-view" },
    h(
      "ol",
      { class: "help-steps" },
      ...startSteps.map((s) => h("li", {}, h("strong", {}, s.title), h("span", {}, s.text)))
    ),
    h("h3", {}, "Good to know"),
    h("ul", { class: "help-tips" }, ...tips.map((t) => h("li", {}, t))),
    h(
      "button",
      { class: "btn btn-primary", type: "button", "data-open-welcome": "", onclick: onWelcome },
      "👋 Welcome"
    ),
    h(
      "p",
      { class: "help-about" },
      "About: Warp Drive is built with Blockly and the Nunito font. ",
      h("a", { href: "./third-party-notices.txt", target: "_blank", rel: "noopener" }, "Third-party notices")
    )
  );
}

/** "Blocks": every category with a collapsible list of blocks. @param {ReturnType<import("../help/lookup.js").helpByCategory>} byCategory */
export function blocksView(byCategory) {
  const view = h("div", { class: "help-view" });
  const openBlock = (type) => {
    const target = view.querySelector(`details[data-type="${type}"]`);
    if (!target) return;
    target.open = true;
    target.scrollIntoView?.({ block: "center" });
    target.querySelector("summary")?.focus();
  };
  for (const cat of byCategory) {
    view.append(
      h(
        "section",
        { class: "help-cat", "data-category": cat.key },
        h("h3", {}, `${cat.emoji} ${cat.title}`),
        h("p", { class: "help-blurb" }, cat.blurb),
        ...cat.blocks.map((b) => {
          const card = blockCard(b.type, { onChip: openBlock });
          card.querySelector("h3")?.remove(); // the summary already shows the name
          return h("details", { class: "help-block", "data-type": b.type }, h("summary", {}, b.name), card);
        })
      )
    );
  }
  return view;
}

/** "Shader words": the glossary. */
export function glossaryView() {
  return h(
    "dl",
    { class: "help-view help-glossary" },
    ...glossary.flatMap((g) => [h("dt", {}, g.term), h("dd", {}, g.meaning)])
  );
}

/**
 * "Recipes": blocks that go together, each with an "Add to workspace" button.
 * @param {import("../recipes/index.js").Recipe[]} recipes
 * @param {(recipe: import("../recipes/index.js").Recipe) => void} onAdd
 */
export function recipesView(recipes, onAdd) {
  return h(
    "div",
    { class: "help-view" },
    h(
      "p",
      { class: "help-blurb" },
      "Small groups of blocks that go well together. Add one, then change its numbers. It plugs into an empty Final color, or floats in the middle of your workspace."
    ),
    ...recipes.map((r) =>
      h(
        "article",
        { class: "recipe", "data-recipe": r.id },
        h("h3", {}, r.title),
        h("p", { class: "recipe-summary" }, r.summary),
        h("p", {}, r.explain),
        h("button", { class: "btn btn-primary", type: "button", onclick: () => onAdd(r) }, "➕ Add to workspace")
      )
    )
  );
}

/**
 * "Challenges": a short intro, the progress, and the same mission cards as the Challenges dialog.
 * @param {import("../challenges/index.js").Challenge[]} challenges
 * @param {{ progress: { isDone: (id: string) => boolean, active: () => string | null, done: () => string[] },
 *   onStart: (challenge: import("../challenges/index.js").Challenge) => void }} options
 */
export function challengesView(challenges, { progress, onStart }) {
  return h(
    "div",
    { class: "help-view", "data-challenges-view": "" },
    h(
      "p",
      { class: "help-blurb" },
      "Little missions with a starting picture and a goal. Starting one replaces your blocks (save yours first with 📁 Projects)."
    ),
    h("p", { class: "challenges-progress" }, progressText(progress.done().length, challenges.length)),
    h(
      "ul",
      { class: "challenge-list challenge-list-compact", "aria-label": "Challenges" },
      ...challenges.map((c, index) =>
        challengeCard(c, { index, done: progress.isDone(c.id), active: progress.active() === c.id, onStart })
      )
    )
  );
}
