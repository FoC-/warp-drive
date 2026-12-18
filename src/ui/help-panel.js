import { blockCard, blocksView, challengesView, glossaryView, recipesView, startView } from "./help-views.js";
import { h, listen } from "./dom.js";

/** @type {{ id: string, label: string }[]} */
export const HELP_TABS = [
  { id: "start", label: "Start here" },
  { id: "blocks", label: "Blocks" },
  { id: "words", label: "Shader words" },
  { id: "recipes", label: "Recipes" },
  { id: "challenges", label: "Challenges" },
];

/** Tabs whose content can change while the drawer is closed (progress), so they are rebuilt each time. */
const FRESH_TABS = new Set(["challenges"]);

/**
 * The help drawer: a slide-over `role="dialog"` (not modal, so you can still click blocks while it is
 * open) with five tabs and an Explain-mode card at the top. Esc closes it; focus moves in on open
 * and returns to the button that opened it.
 *
 * Expected markup inside `root`: `[data-help-close]`, `[data-help-explain]` (checkbox),
 * `[data-help-card]`, `[data-help-tabs]` and `[data-help-body]`.
 *
 * @param {HTMLElement} root
 * @param {object} options
 * @param {ReturnType<import("../help/lookup.js").helpByCategory>} options.byCategory
 * @param {import("../recipes/index.js").Recipe[]} options.recipes
 * @param {(recipe: import("../recipes/index.js").Recipe) => void} options.onAddRecipe
 * @param {() => void} options.onWelcome
 * @param {import("../challenges/index.js").Challenge[]} [options.challenges]
 * @param {Parameters<typeof challengesView>[1]["progress"]} [options.challengeProgress]
 * @param {(challenge: import("../challenges/index.js").Challenge) => void} [options.onStartChallenge]
 * @param {(on: boolean) => void} [options.onExplainChange]
 * @returns {{
 *   open: (tab?: string) => void, close: () => void, toggle: () => void, isOpen: () => boolean,
 *   showTab: (id: string) => void, showBlock: (type: string) => void,
 *   setExplain: (on: boolean) => void, explain: boolean, dispose: () => void
 * }}
 */
export function createHelpPanel(
  root,
  {
    byCategory,
    recipes,
    onAddRecipe,
    onWelcome,
    onExplainChange = () => {},
    challenges = [],
    challengeProgress = { isDone: () => false, active: () => null, done: () => [] },
    onStartChallenge = () => {},
  }
) {
  const $ = (selector) => /** @type {HTMLElement} */ (root.querySelector(selector));
  const closeButton = $("[data-help-close]");
  const explainBox = /** @type {HTMLInputElement} */ (root.querySelector("[data-help-explain]"));
  const card = $("[data-help-card]");
  const tabList = $("[data-help-tabs]");
  const body = $("[data-help-body]");

  const views = {
    start: () => startView({ onWelcome }),
    blocks: () => blocksView(byCategory),
    words: () => glossaryView(),
    recipes: () => recipesView(recipes, onAddRecipe),
    challenges: () =>
      challengesView(challenges, {
        progress: challengeProgress,
        onStart: (challenge) => {
          close();
          onStartChallenge(challenge);
        },
      }),
  };
  const rendered = new Map();
  let current = "start";
  let opener = null;
  let isOpen = false;
  let explain = false;

  const tabs = HELP_TABS.map((t) =>
    h(
      "button",
      {
        class: "help-tab",
        type: "button",
        role: "tab",
        id: `help-tab-${t.id}`,
        "aria-controls": "help-body",
        "data-tab": t.id,
        onclick: () => showTab(t.id),
      },
      t.label
    )
  );
  tabList.replaceChildren(...tabs);

  function showTab(id) {
    if (!views[id]) return;
    current = id;
    if (!rendered.has(id) || FRESH_TABS.has(id)) rendered.set(id, views[id]());
    body.replaceChildren(rendered.get(id));
    body.setAttribute("aria-labelledby", `help-tab-${id}`);
    for (const tab of tabs) {
      const on = tab.dataset.tab === id;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      // On a phone the five tabs do not all fit: keep the chosen one in view.
      if (on) tab.scrollIntoView?.({ inline: "nearest", block: "nearest" });
    }
  }

  function open(tab) {
    if (!isOpen) opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    isOpen = true;
    root.classList.add("open");
    root.inert = false;
    root.removeAttribute("aria-hidden");
    showTab(tab ?? current);
    closeButton.focus();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove("open");
    root.inert = true;
    root.setAttribute("aria-hidden", "true");
    if (opener?.isConnected) opener.focus();
    opener = null;
  }

  function setExplain(on) {
    explain = on;
    explainBox.checked = on;
    root.classList.toggle("explaining", on);
    card.hidden = !on;
    if (on && !card.firstChild) {
      card.replaceChildren(
        h("p", { class: "help-empty" }, "Click any block, in the workspace or in the toolbox, to see what it does.")
      );
    }
    onExplainChange(on);
  }

  /** Show one block's card (Explain mode) and make sure the drawer is open. */
  function showBlock(type) {
    card.replaceChildren(blockCard(type, { onChip: (t) => showBlock(t) }));
    card.hidden = false;
    if (!isOpen) open();
  }

  const offs = [
    listen(closeButton, "click", close),
    listen(explainBox, "change", () => setExplain(explainBox.checked)),
    listen(document, "keydown", (event) => {
      const e = /** @type {KeyboardEvent} */ (event);
      if (e.key === "Escape" && isOpen && !e.defaultPrevented) {
        e.preventDefault();
        close();
      }
    }),
    listen(tabList, "keydown", (event) => {
      const e = /** @type {KeyboardEvent} */ (event);
      const i = HELP_TABS.findIndex((t) => t.id === current);
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: HELP_TABS.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      const id = HELP_TABS[(next + HELP_TABS.length) % HELP_TABS.length].id;
      showTab(id);
      tabs.find((t) => t.dataset.tab === id)?.focus();
    }),
  ];

  root.inert = true;
  root.setAttribute("aria-hidden", "true");
  showTab("start");
  card.hidden = true;

  return {
    open,
    close,
    toggle: () => (isOpen ? close() : open()),
    isOpen: () => isOpen,
    showTab,
    showBlock,
    setExplain,
    get explain() {
      return explain;
    },
    dispose: () => offs.forEach((off) => off()),
  };
}
