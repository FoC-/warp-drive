// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createShareDialog } from "./share-dialog.js";
import { createCanvasShortcuts } from "./shortcuts.js";
import { createNotice } from "./notice.js";
import { createQualityButton } from "./quality.js";
import { createExamplesMenu } from "./examples-menu.js";

beforeEach(() => {
  document.body.innerHTML = "";
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("share dialog", () => {
  const make = () => {
    document.body.innerHTML = `<dialog id="d"><textarea data-share-url readonly></textarea>
      <button data-share-copy>Copy</button><button data-share-close>Close</button></dialog>`;
    const dialog = document.getElementById("d");
    return { dialog, ui: createShareDialog(dialog), area: dialog.querySelector("textarea") };
  };

  it("shows the link in a read-only box and opens the dialog", () => {
    const { dialog, ui, area } = make();
    ui.show("http://x/#s=abc");
    expect(area.value).toBe("http://x/#s=abc");
    expect(area.readOnly).toBe(true);
    expect(dialog.hasAttribute("open")).toBe(true); // jsdom has no showModal: the fallback path
  });

  it("uses showModal when the browser has it, and Close hides it", () => {
    const { dialog, ui } = make();
    dialog.showModal = vi.fn(() => dialog.setAttribute("open", ""));
    dialog.close = vi.fn(() => dialog.removeAttribute("open"));
    ui.show("u");
    expect(dialog.showModal).toHaveBeenCalled();
    dialog.querySelector("[data-share-close]").click();
    expect(dialog.close).toHaveBeenCalled();
    expect(dialog.hasAttribute("open")).toBe(false);
  });

  it("Copy copies the text and says so", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const { dialog, ui } = make();
    ui.show("link");
    const copy = dialog.querySelector("[data-share-copy]");
    copy.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(writeText).toHaveBeenCalledWith("link");
    expect(copy.textContent).toBe("Copied!");
    await vi.advanceTimersByTimeAsync(2000);
    expect(copy.textContent).toBe("Copy");
  });
});

describe("canvas shortcuts", () => {
  const press = (el, init) => {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    el.dispatchEvent(event);
    return event;
  };

  it("Space pauses (without scrolling), R randomizes, F goes fullscreen", () => {
    const canvas = document.createElement("canvas");
    const actions = { togglePause: vi.fn(), randomize: vi.fn(), fullscreen: vi.fn() };
    createCanvasShortcuts(canvas, actions);
    expect(press(canvas, { key: " ", code: "Space" }).defaultPrevented).toBe(true);
    press(canvas, { key: "r" });
    press(canvas, { key: "F" });
    expect(actions.togglePause).toHaveBeenCalledTimes(1);
    expect(actions.randomize).toHaveBeenCalledTimes(1);
    expect(actions.fullscreen).toHaveBeenCalledTimes(1);
  });

  it("leaves browser shortcuts and key repeat alone", () => {
    const canvas = document.createElement("canvas");
    const actions = { togglePause: vi.fn(), randomize: vi.fn() };
    createCanvasShortcuts(canvas, actions);
    press(canvas, { key: "r", ctrlKey: true });
    press(canvas, { key: "r", metaKey: true });
    press(canvas, { key: "r", repeat: true });
    press(canvas, { key: "f" }); // no fullscreen action given
    expect(actions.randomize).not.toHaveBeenCalled();
  });

  it("only listens on the canvas, not on the whole page", () => {
    const canvas = document.createElement("canvas");
    const actions = { togglePause: vi.fn(), randomize: vi.fn() };
    createCanvasShortcuts(canvas, actions);
    press(document.body, { key: "r" });
    expect(actions.randomize).not.toHaveBeenCalled();
  });
});

describe("notice", () => {
  it("shows a message, runs onDismiss once when dismissed", () => {
    document.body.innerHTML = `<div id="n" hidden><span data-notice-text></span><button data-notice-close>OK</button></div>`;
    const el = document.getElementById("n");
    const notice = createNotice(el);
    const onDismiss = vi.fn();
    notice.show("hello", { label: "Keep", onDismiss });
    expect(el.hidden).toBe(false);
    expect(el.textContent).toContain("hello");
    el.querySelector("button").click();
    expect(el.hidden).toBe(true);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    el.querySelector("button").click();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    notice.show("plain");
    expect(el.querySelector("button").textContent).toBe("OK");
  });
});

describe("quality button", () => {
  it("cycles the renderer's scale and updates its label", () => {
    const button = document.createElement("button");
    const renderer = { quality: 1, setQuality: vi.fn((s) => (renderer.quality = s)) };
    const ui = createQualityButton(button, renderer);
    expect(button.textContent).toBe("Quality 1x");
    button.click();
    expect(button.textContent).toBe("Quality 0.75x");
    button.click();
    button.click();
    expect(button.textContent).toBe("Quality 1x");
    renderer.quality = 0.5; // changed by the auto watchdog
    ui.sync();
    expect(button.textContent).toBe("Quality 0.5x");
  });
});

describe("examples menu extras", () => {
  it("appends and replaces extra items", () => {
    const select = document.createElement("select");
    const onPick = vi.fn();
    const menu = createExamplesMenu(select, [{ id: "a", name: "A" }], onPick);
    expect(select.options.length).toBe(2);
    menu.setExtras([{ id: "r", name: "Recovered", risky: true }]);
    expect(select.options.length).toBe(3);
    select.value = "r";
    select.dispatchEvent(new Event("change"));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "r", risky: true }));
    menu.setExtras([]);
    expect(select.options.length).toBe(2);
  });
});
