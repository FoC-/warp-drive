// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChallengeProgress } from "./progress.js";
import { createChallengeController } from "./controller.js";
import { createChallengeBar } from "../ui/challenge-bar.js";

const memoryFlags = () => {
  const data = new Map();
  return {
    get: (k, f = null) => (data.has(k) ? structuredClone(data.get(k)) : f),
    set: (k, v) => data.set(k, structuredClone(v)),
    data,
  };
};

const list = [
  {
    id: "a",
    title: "Alpha",
    goal: "Do a.",
    hint: "Hint for alpha, quite long.",
    difficulty: 1,
    order: 1,
    workspace: { start: "a" },
    check: { has: "x" },
  },
  {
    id: "b",
    title: "Beta",
    goal: "Do b.",
    hint: "Hint for beta, quite long.",
    difficulty: 2,
    order: 2,
    workspace: { start: "b" },
    check: { has: "y" },
  },
];

describe("challenge progress", () => {
  it("remembers finished challenges and the active one, ignores unknown ids", () => {
    const flags = memoryFlags();
    const known = (id) => id === "a" || id === "b";
    const p = createChallengeProgress(flags, "k", known);
    expect(p.done()).toEqual([]);
    expect(p.complete("a")).toBe(true);
    expect(p.complete("a")).toBe(false);
    p.setActive("b");
    const again = createChallengeProgress(flags, "k", known); // "after a reload"
    expect(again.done()).toEqual(["a"]);
    expect(again.isDone("a")).toBe(true);
    expect(again.active()).toBe("b");
    flags.set("k", { done: ["a", "gone", 5, "a"], active: "gone" });
    const cleaned = createChallengeProgress(flags, "k", known);
    expect(cleaned.done()).toEqual(["a"]);
    expect(cleaned.active()).toBeNull();
  });

  it("survives junk in storage", () => {
    const flags = memoryFlags();
    flags.set("k", "nonsense");
    expect(createChallengeProgress(flags, "k", () => true).done()).toEqual([]);
  });
});

describe("challenge controller", () => {
  let state;
  let glsl;
  let root;
  let ctl;
  let progress;
  let said;
  let loads;
  const known = () => true;

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = `<div id="bar" hidden></div>`;
    root = document.getElementById("bar");
    state = {};
    glsl = "";
    said = [];
    loads = [];
    progress = createChallengeProgress(memoryFlags(), "k", known);
    const bar = createChallengeBar(root, {
      onRestart: () => ctl.restart(),
      onQuit: () => ctl.quit(),
      onNext: () => ctl.next(),
      onOpenList: () => {},
    });
    ctl = createChallengeController({
      challenges: list,
      progress,
      load: (workspace) => {
        loads.push(workspace);
        state = structuredClone(workspace);
        return true;
      },
      getState: () => state,
      getGlsl: () => glsl,
      bar,
      say: (m, e) => said.push([m, e]),
    });
  });
  afterEach(() => vi.useRealTimers());

  // The fake check is "has x": make evaluateCheck see it through a tiny serialized program.
  const solveA = () =>
    (state = { blocks: { blocks: [{ type: "out_final", inputs: { COLOR: { block: { type: "x" } } } }] } });

  it("start loads a copy of the starting blocks and shows the goal", () => {
    expect(ctl.start("a")).toBe(true);
    expect(loads[0]).toEqual({ start: "a" });
    expect(loads[0]).not.toBe(list[0].workspace);
    expect(ctl.current.id).toBe("a");
    expect(progress.active()).toBe("a");
    expect(root.hidden).toBe(false);
    expect(root.textContent).toContain("Alpha");
    expect(root.textContent).toContain("Do a.");
    expect(ctl.start("zzz")).toBe(false);
  });

  it("does not celebrate before the check passes", () => {
    ctl.start("a");
    expect(ctl.evaluate()).toBe(false);
    expect(progress.done()).toEqual([]);
  });

  it("celebrates once, saves progress, offers the next challenge", () => {
    ctl.start("a");
    solveA();
    expect(ctl.evaluate()).toBe(true);
    expect(progress.done()).toEqual(["a"]);
    expect(progress.active()).toBeNull();
    expect(root.dataset.state).toBe("done");
    expect(root.classList.contains("celebrate")).toBe(true);
    expect(root.textContent).toContain("Challenge complete: Alpha");
    expect(said.at(-1)[0]).toMatch(/Challenge complete: Alpha/);
    expect(ctl.evaluate()).toBe(false); // already celebrated
    vi.advanceTimersByTime(3000);
    expect(root.classList.contains("celebrate")).toBe(false);
    root.querySelector("button.btn-primary").click(); // Next challenge
    expect(ctl.current.id).toBe("b");
    expect(loads.at(-1)).toEqual({ start: "b" });
  });

  it("the last challenge has no Next, and quit closes the strip", () => {
    ctl.start("b");
    state = { blocks: { blocks: [{ type: "out_final", inputs: { COLOR: { block: { type: "y" } } } }] } };
    ctl.evaluate();
    expect(root.textContent).toMatch(/last one/);
    ctl.quit();
    expect(root.hidden).toBe(true);
    expect(ctl.current).toBeNull();
  });

  it("loading anything else ends the challenge, but its own start does not", () => {
    ctl.start("a");
    ctl.noteLoad();
    expect(ctl.current).toBeNull();
    expect(progress.active()).toBeNull();
    expect(root.hidden).toBe(true);
    solveA();
    expect(ctl.evaluate()).toBe(false); // nothing to complete
  });

  it("restart reloads the start; resume after a reload shows the strip again", () => {
    ctl.start("a");
    ctl.restart();
    expect(loads).toHaveLength(2);
    ctl.noteLoad();
    ctl.resume("b");
    expect(ctl.current.id).toBe("b");
    expect(progress.active()).toBe("b");
    ctl.resume("nope");
    expect(ctl.current.id).toBe("b");
  });

  it("a failed load says so and does not start", () => {
    const failing = createChallengeController({
      challenges: list,
      progress,
      load: () => false,
      getState: () => ({}),
      getGlsl: () => "",
      bar: { showPlaying() {}, showDone() {}, hide() {} },
      say: (m, e) => said.push([m, e]),
    });
    expect(failing.start("a")).toBe(false);
    expect(said.at(-1)[1]).toBe(true);
    expect(progress.active()).toBeNull();
  });

  it("the hint is hidden until asked for", () => {
    ctl.start("a");
    const hint = root.querySelector("#challenge-bar-hint");
    expect(hint.hidden).toBe(true);
    root.querySelector("[aria-controls='challenge-bar-hint']").click();
    expect(hint.hidden).toBe(false);
    expect(hint.textContent).toContain("Hint for alpha");
  });
});
