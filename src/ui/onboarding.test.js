// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChecklist, idsForEvent } from "./checklist.js";
import { createHintStrip } from "./hint-strip.js";
import { createIdleControls } from "./idle-controls.js";
import { createMobileNav } from "./mobile.js";
import { createWelcomeDialog } from "./welcome.js";
import { createHelpPanel } from "./help-panel.js";
import { createFlags } from "../persistence/flags.js";
import { createThumbnails } from "./thumbnails.js";
import { helpByCategory } from "../help/lookup.js";
import { modules } from "../blocks/index.js";
import { checklist as items } from "../help/content.js";

const memory = () => {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
};

beforeEach(() => {
  document.body.innerHTML = "";
  document.body.removeAttribute("data-view");
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("idsForEvent", () => {
  const block = (type) => () => ({ type });
  it("maps events to checklist items and ignores UI, undo and randomize events", () => {
    expect(idsForEvent({ type: "create" }, block("x"))).toEqual(["block"]);
    expect(idsForEvent({ type: "change", element: "field", name: "VALUE", blockId: "a" }, block("val_number"))).toEqual(
      ["number"]
    );
    expect(
      idsForEvent({ type: "change", element: "field", name: "COLOUR", blockId: "a" }, block("color_picker"))
    ).toEqual(["colour"]);
    expect(
      idsForEvent({ type: "change", element: "field", name: "VALUE", blockId: "a" }, block("val_number")).length
    ).toBe(1);
    expect(idsForEvent({ type: "create", isUiEvent: true }, block("x"))).toEqual([]);
    expect(idsForEvent({ type: "create", recordUndo: false }, block("x"))).toEqual([]);
    expect(
      idsForEvent(
        { type: "change", element: "field", name: "VALUE", blockId: "a", group: "randomize-1-0" },
        block("val_number")
      )
    ).toEqual([]);
    expect(idsForEvent({ type: "change", element: "field", name: "OP", blockId: "a" }, block("math_op"))).toEqual([]);
  });
});

describe("checklist", () => {
  const make = (flags = createFlags(memory())) => {
    document.body.innerHTML = `<aside id="c"><button data-checklist-toggle></button><strong data-checklist-title>First</strong><span data-checklist-count></span><button data-checklist-close></button><ul data-checklist-list></ul></aside>`;
    const root = document.getElementById("c");
    return { root, flags, ui: createChecklist(root, { items, flags, key: "k" }) };
  };

  it("ticks items once, remembers them and celebrates when all are done", () => {
    const { root, flags, ui } = make();
    ui.complete("number");
    ui.complete("number");
    expect(ui.done()).toEqual(["number"]);
    expect(root.querySelector('[data-id="number"]').classList.contains("done")).toBe(true);
    expect(flags.get("k").done).toEqual(["number"]);
    for (const i of items) ui.complete(i.id);
    expect(root.classList.contains("celebrate")).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(root.classList.contains("celebrate")).toBe(false);
    expect(make(flags).ui.done()).toHaveLength(items.length);
  });

  it("can be dismissed for good, and starts collapsed", () => {
    const { root, flags } = make();
    expect(root.hasAttribute("data-collapsed")).toBe(true);
    root.querySelector("[data-checklist-close]").click();
    expect(root.hidden).toBe(true);
    expect(make(flags).root.hidden).toBe(true);
  });
});

describe("hint strip", () => {
  it("shows once until dismissed", () => {
    document.body.innerHTML = `<div id="h"><button data-hint-close></button></div>`;
    const flags = createFlags(memory());
    const strip = createHintStrip(document.getElementById("h"), flags, "hints");
    strip.show();
    expect(document.getElementById("h").hidden).toBe(false);
    strip.dismiss();
    expect(document.getElementById("h").hidden).toBe(true);
    strip.show();
    expect(document.getElementById("h").hidden).toBe(true);
  });
});

describe("idle controls", () => {
  it("marks the canvas idle after a still pointer and wakes on movement", () => {
    document.body.innerHTML = `<div id="w"></div>`;
    const wrap = document.getElementById("w");
    wrap.matches = (q) => q === ":hover";
    const ui = createIdleControls(wrap, { idleMs: 1000 });
    wrap.dispatchEvent(new Event("pointermove"));
    vi.advanceTimersByTime(1000);
    expect(wrap.dataset.idle).toBe("true");
    wrap.dispatchEvent(new Event("pointermove"));
    expect(wrap.dataset.idle).toBeUndefined();
    ui.dispose();
  });
});

describe("mobile nav", () => {
  it("switches views and toggles the overflow menu", () => {
    document.body.innerHTML = `<header id="t"><button id="m"></button><div id="toolbar-overflow"><button id="x"></button></div></header>
      <nav id="tabs"><button data-view="blocks"></button><button data-view="preview"></button><button data-view="code"></button></nav>`;
    const onView = vi.fn();
    const nav = createMobileNav({
      tabs: document.getElementById("tabs"),
      more: document.getElementById("m"),
      topbar: document.getElementById("t"),
      onView,
    });
    expect(document.body.dataset.view).toBe("blocks");
    document.querySelector('[data-view="code"]').click();
    expect(document.body.dataset.view).toBe("code");
    expect(onView).toHaveBeenLastCalledWith("code");
    document.getElementById("m").click();
    expect(document.getElementById("t").dataset.menu).toBe("open");
    document.getElementById("x").click();
    expect(document.getElementById("t").dataset.menu).toBeUndefined();
    nav.dispose();
  });
});

describe("welcome dialog", () => {
  it("builds cards, falls back to a gradient and reports the pick", async () => {
    document.body.innerHTML = `<dialog id="d"></dialog>`;
    const dialog = document.getElementById("d");
    const cards = [
      { id: "a", name: "A", blurb: "one", example: { id: "a" } },
      { id: "b", name: "B", blurb: "two", example: { id: "b" } },
    ];
    const onPick = vi.fn();
    const onClose = vi.fn();
    const ui = createWelcomeDialog(dialog, {
      cards: () => cards,
      thumbnail: async (e) => (e.id === "a" ? "data:image/png;base64,xx" : null),
      onPick,
      onClose,
    });
    ui.show();
    await vi.advanceTimersByTimeAsync(0);
    const buttons = dialog.querySelectorAll(".welcome-card");
    expect(buttons).toHaveLength(2);
    expect(dialog.querySelector(".welcome-thumb").style.backgroundImage).toContain("data:image/png");
    buttons[1].click();
    expect(onPick).toHaveBeenCalledWith({ id: "b" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Skip closes it", () => {
    document.body.innerHTML = `<dialog id="d"></dialog>`;
    const onClose = vi.fn();
    const ui = createWelcomeDialog(document.getElementById("d"), {
      cards: () => [],
      thumbnail: async () => null,
      onPick() {},
      onClose,
    });
    ui.show();
    document.querySelector("[data-welcome-skip]").click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("thumbnails", () => {
  it("resolves null when WebGL is unavailable", async () => {
    const t = createThumbnails({ createCanvas: () => ({ getContext: () => null }), toGlsl: () => "" });
    const p = t.thumbnail({ id: "x", workspace: {} });
    await vi.advanceTimersByTimeAsync(5);
    expect(await p).toBeNull();
    expect(t.thumbnail({ id: "x", workspace: {} })).toBe(p); // cached
  });
});

describe("help panel", () => {
  const make = () => {
    document.body.innerHTML = `<button id="opener"></button><aside id="p"><button data-help-close></button><input type="checkbox" data-help-explain><div data-help-card hidden></div><div data-help-tabs></div><div data-help-body></div></aside>`;
    const onAdd = vi.fn();
    const onExplainChange = vi.fn();
    const panel = createHelpPanel(document.getElementById("p"), {
      byCategory: helpByCategory(modules),
      recipes: [{ id: "r", title: "R", summary: "s", explain: "e", blocks: [] }],
      onAddRecipe: onAdd,
      onWelcome: vi.fn(),
      onExplainChange,
    });
    return { panel, onAdd, onExplainChange, root: document.getElementById("p") };
  };

  it("opens, moves focus in, closes on Escape and returns focus", () => {
    const { panel, root } = make();
    const opener = document.getElementById("opener");
    opener.focus();
    panel.open();
    expect(root.classList.contains("open")).toBe(true);
    expect(document.activeElement).toBe(root.querySelector("[data-help-close]"));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(panel.isOpen()).toBe(false);
    expect(document.activeElement).toBe(opener);
    panel.dispose();
  });

  it("has four tabs operated with the arrow keys, and renders every block", () => {
    const { panel, root } = make();
    panel.open();
    const tabs = root.querySelectorAll('[role="tab"]');
    expect(tabs).toHaveLength(4);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    root
      .querySelector("[data-help-tabs]")
      .dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    expect(root.querySelectorAll("details.help-block").length).toBe(modules.flatMap((m) => m.definitions).length);
    panel.dispose();
  });

  it("explain mode shows a block card, and a recipe can be added", () => {
    const { panel, root, onAdd, onExplainChange } = make();
    panel.setExplain(true);
    expect(onExplainChange).toHaveBeenCalledWith(true);
    panel.showBlock("shape_circle");
    expect(panel.isOpen()).toBe(true);
    expect(root.querySelector("[data-help-card]").textContent).toContain("Circle");
    panel.showTab("recipes");
    root.querySelector(".recipe button").click();
    expect(onAdd).toHaveBeenCalled();
    panel.dispose();
  });
});
