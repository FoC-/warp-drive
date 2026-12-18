// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createChallengesDialog } from "./challenges-dialog.js";
import { challengeCard, progressText, stars } from "./challenges-view.js";
import { createHelpPanel, HELP_TABS } from "./help-panel.js";
import { challenges } from "../challenges/index.js";
import { createChallengeProgress } from "../challenges/progress.js";
import { helpByCategory } from "../help/lookup.js";
import { modules } from "../blocks/index.js";

const memoryFlags = () => {
  const data = new Map();
  return { get: (k, f = null) => (data.has(k) ? data.get(k) : f), set: (k, v) => data.set(k, v) };
};

beforeEach(() => {
  document.body.innerHTML = `<dialog id="d"><button data-challenges-close></button><p data-challenges-progress></p><ul data-challenges-list></ul></dialog>`;
});

describe("challenge cards", () => {
  it("show title, stars, goal and a tick, with the hint hidden", () => {
    const c = challenges[0];
    const card = challengeCard(c, { index: 0, done: true, active: false, onStart: () => {} });
    expect(card.querySelector(".challenge-title").textContent).toContain(c.title);
    expect(card.querySelector(".challenge-badge").textContent).toBe("✔");
    expect(card.querySelector(".challenge-stars").getAttribute("aria-label")).toBe(`Difficulty ${c.difficulty} of 3`);
    expect(card.querySelector(".challenge-goal").textContent).toBe(c.goal);
    expect(card.querySelector(".challenge-hint").hidden).toBe(true);
    card.querySelector(".challenge-hint-btn").click();
    expect(card.querySelector(".challenge-hint").hidden).toBe(false);
    expect(card.querySelector(".challenge-hint").textContent).toBe(c.hint);
    expect(card.querySelector("[data-challenge-start]").textContent).toBe("Play again");
  });

  it("formats stars and progress", () => {
    expect(stars(2)).toBe("★★☆");
    expect(progressText(3, 8)).toBe("3 of 8 challenges done");
    expect(progressText(8, 8)).toMatch(/All 8/);
  });
});

describe("challenges dialog", () => {
  it("lists all eight missions with progress, and starting one closes the dialog", () => {
    const progress = createChallengeProgress(memoryFlags(), "k", () => true);
    progress.complete(challenges[1].id);
    const onStart = vi.fn();
    const dialog = createChallengesDialog(document.getElementById("d"), { challenges, progress, onStart });
    dialog.show();
    const el = document.getElementById("d");
    expect(el.hasAttribute("open")).toBe(true);
    expect(el.querySelectorAll(".challenge-card")).toHaveLength(8);
    expect(el.querySelectorAll("[data-done='true']")).toHaveLength(1);
    expect(el.querySelector("[data-challenges-progress]").textContent).toBe("1 of 8 challenges done");
    el.querySelectorAll("[data-challenge-start]")[2].click();
    expect(onStart).toHaveBeenCalledWith(challenges[2]);
    expect(el.hasAttribute("open")).toBe(false);
    dialog.dispose();
  });

  it("refresh shows new progress", () => {
    const progress = createChallengeProgress(memoryFlags(), "k", () => true);
    const dialog = createChallengesDialog(document.getElementById("d"), { challenges, progress, onStart: () => {} });
    dialog.show();
    progress.complete(challenges[0].id);
    dialog.refresh();
    expect(document.querySelectorAll("[data-done='true']")).toHaveLength(1);
  });
});

describe("help drawer: Challenges tab", () => {
  it("is the fifth tab and shows fresh progress each time it opens", () => {
    expect(HELP_TABS.map((t) => t.id)).toContain("challenges");
    document.body.innerHTML = `<aside id="p"><button data-help-close></button><input type="checkbox" data-help-explain><div data-help-card hidden></div><div data-help-tabs></div><div data-help-body></div></aside>`;
    const progress = createChallengeProgress(memoryFlags(), "k", () => true);
    const onStart = vi.fn();
    const panel = createHelpPanel(document.getElementById("p"), {
      byCategory: helpByCategory(modules),
      recipes: [],
      onAddRecipe: () => {},
      onWelcome: () => {},
      challenges,
      challengeProgress: progress,
      onStartChallenge: onStart,
    });
    panel.showTab("challenges");
    const root = document.getElementById("p");
    expect(root.querySelectorAll(".challenge-card")).toHaveLength(8);
    progress.complete(challenges[0].id);
    panel.showTab("start");
    panel.showTab("challenges");
    expect(root.querySelectorAll("[data-done='true']")).toHaveLength(1);
    root.querySelector("[data-challenge-start]").click();
    expect(onStart).toHaveBeenCalled();
    expect(panel.isOpen()).toBe(false); // starting closes the drawer
    panel.dispose();
  });
});
