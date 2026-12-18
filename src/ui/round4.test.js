// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createToast } from "./toast.js";
import { createPromptDialog } from "./prompt-dialog.js";
import { createProjectsDialog, formatWhen, gradientFor } from "./projects-dialog.js";
import { createRecordControls, formatElapsed } from "./record-controls.js";
import { createProjectStore } from "../persistence/projects.js";

beforeEach(() => {
  document.body.innerHTML = "";
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const tick = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe("toast", () => {
  it("shows a message and hides it again by itself", () => {
    document.body.innerHTML = `<div id="t" hidden></div>`;
    const el = document.getElementById("t");
    const toast = createToast(el, { durationMs: 1000 });
    toast.show("Photo saved");
    expect(el.hidden).toBe(false);
    expect(el.textContent).toBe("Photo saved");
    vi.advanceTimersByTime(1000);
    expect(el.hidden).toBe(true);
    toast.show("Oops", { error: true });
    expect(el.dataset.state).toBe("error");
  });
});

const promptMarkup = `<dialog id="p"><form method="dialog">
  <h2 data-prompt-title></h2><p data-prompt-message></p>
  <label data-prompt-field><span data-prompt-label></span><input data-prompt-input></label>
  <button type="button" data-prompt-cancel>Cancel</button><button type="submit" data-prompt-ok>OK</button>
</form></dialog>`;

describe("prompt dialog", () => {
  const make = () => {
    document.body.innerHTML = promptMarkup;
    const dialog = document.getElementById("p");
    return { dialog, prompt: createPromptDialog(dialog), input: dialog.querySelector("input") };
  };

  it("asks for a name and answers with the typed text", async () => {
    const { dialog, prompt, input } = make();
    const answer = prompt.askName({ title: "Save as…", label: "Name", value: "Old", confirmLabel: "Save" });
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.querySelector("[data-prompt-title]").textContent).toBe("Save as…");
    expect(dialog.querySelector("[data-prompt-ok]").textContent).toBe("Save");
    expect(input.value).toBe("Old");
    input.value = "New name";
    dialog.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));
    expect(await answer).toBe("New name");
    expect(dialog.hasAttribute("open")).toBe(false);
  });

  it("answers null on Cancel and on Esc", async () => {
    const { dialog, prompt } = make();
    const first = prompt.askName({ title: "x" });
    dialog.querySelector("[data-prompt-cancel]").click();
    expect(await first).toBeNull();
    const second = prompt.askName({ title: "x" });
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(await second).toBeNull();
  });

  it("confirms with yes/no, hiding the text box, and starts on the safe button", async () => {
    const { dialog, prompt } = make();
    const answer = prompt.confirm({ title: "Delete?", message: "Gone for good", confirmLabel: "Delete", danger: true });
    expect(dialog.querySelector("[data-prompt-field]").hidden).toBe(true);
    expect(dialog.querySelector("[data-prompt-message]").textContent).toBe("Gone for good");
    expect(document.activeElement).toBe(dialog.querySelector("[data-prompt-cancel]"));
    dialog.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));
    expect(await answer).toBe(true);
    const no = prompt.confirm({ title: "Delete?" });
    dialog.querySelector("[data-prompt-cancel]").click();
    expect(await no).toBe(false);
  });
});

const projectsMarkup = `<dialog id="d">
  <button data-projects-close></button><button data-projects-save-as></button><button data-projects-save></button><button data-projects-import></button>
  <input data-projects-file type="file"><p data-projects-current></p><p data-projects-message></p><ul data-projects-list></ul><p data-projects-empty hidden></p>
</dialog>${promptMarkup}`;

const state = (v) => ({
  blocks: {
    languageVersion: 0,
    blocks: [{ type: "out_final", inputs: { COLOR: { block: { type: "val_number", fields: { VALUE: v } } } } }],
  },
});
const memoryStorage = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
};

describe("projects dialog", () => {
  const make = (extra = {}) => {
    document.body.innerHTML = projectsMarkup;
    const dialog = document.getElementById("d");
    const store = createProjectStore({ storage: memoryStorage() });
    const prompt = createPromptDialog(document.getElementById("p"));
    const opened = [];
    const downloads = [];
    const api = createProjectsDialog(dialog, {
      store,
      prompt,
      getState: () => state(5),
      onOpen: (project) => opened.push(project) > 0,
      download: (blob, name) => downloads.push({ blob, name }),
      thumbnail: async () => null,
      confirmRaw: () => true,
      ...extra,
    });
    const $ = (s) => dialog.querySelector(s);
    const answerPrompt = async (text) => {
      await tick();
      const p = document.getElementById("p");
      p.querySelector("input").value = text;
      p.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));
      await tick();
    };
    return { dialog, store, api, opened, downloads, $, answerPrompt, prompt };
  };

  it("shows a friendly empty state", () => {
    const { api, $ } = make();
    api.show();
    expect($("[data-projects-empty]").hidden).toBe(false);
    expect($("[data-projects-list]").children).toHaveLength(0);
  });

  it("saves the current blocks under a name, and lists it with accessible buttons", async () => {
    const { api, $, answerPrompt, store } = make();
    api.show();
    $("[data-projects-save-as]").click();
    await answerPrompt("Space cat");
    expect(store.list().projects.map((p) => p.name)).toEqual(["Space cat"]);
    const card = $(".project-card");
    expect(card.querySelector(".project-name").textContent).toBe("Space cat");
    expect(card.querySelector(".project-open").getAttribute("aria-label")).toBe("Open “Space cat”");
    expect(card.querySelector("[aria-label='Delete “Space cat”']")).not.toBeNull();
    expect($("[data-projects-message]").textContent).toMatch(/Saved/);
    expect($("[data-projects-empty]").hidden).toBe(true);
  });

  it("opens a project through onOpen and closes the dialog", async () => {
    const { api, $, store, opened, dialog } = make();
    store.saveAs("A", state(1));
    api.show();
    $(".project-open").click();
    expect(opened).toHaveLength(1);
    expect(opened[0].state).toEqual(state(1));
    expect(dialog.hasAttribute("open")).toBe(false);
  });

  it("asks before opening raw GLSL and does nothing if declined", () => {
    const confirmRaw = vi.fn(() => false);
    const { api, $, store, opened } = make({ confirmRaw });
    store.saveAs("Raw", { blocks: { languageVersion: 0, blocks: [{ type: "raw_glsl_expr" }] } });
    api.show();
    $(".project-open").click();
    expect(confirmRaw).toHaveBeenCalled();
    expect(opened).toHaveLength(0);
  });

  it("renames, copies and deletes (after a confirmation)", async () => {
    const { api, $, store, answerPrompt } = make();
    store.saveAs("A", state(1));
    api.show();
    $("[aria-label='Rename “A”']").click();
    await answerPrompt("B");
    expect(store.list().projects[0].name).toBe("B");
    $("[aria-label='Copy “B”']").click();
    expect(
      store
        .list()
        .projects.map((p) => p.name)
        .sort()
    ).toEqual(["B", "Copy of B"]);
    $("[aria-label='Delete “B”']").click();
    await tick();
    document.getElementById("p").querySelector("[data-prompt-cancel]").click(); // changed my mind
    await tick();
    expect(store.list().projects).toHaveLength(2);
    $("[aria-label='Delete “B”']").click();
    await tick();
    document
      .getElementById("p")
      .querySelector("form")
      .dispatchEvent(new Event("submit", { cancelable: true }));
    await tick();
    expect(store.list().projects.map((p) => p.name)).toEqual(["Copy of B"]);
  });

  it("downloads a project as .json and imports it back from a file", async () => {
    const { api, $, store, downloads } = make();
    store.saveAs("Moon walk", state(2));
    api.show();
    $("[aria-label='Download “Moon walk”']").click();
    expect(downloads[0].name).toBe("Moon-walk.json");
    const text = await downloads[0].blob.text();
    const file = new File([text], "moon.json", { type: "application/json" });
    Object.defineProperty($("[data-projects-file]"), "files", { value: [file], configurable: true });
    $("[data-projects-file]").dispatchEvent(new Event("change"));
    await tick();
    await tick();
    expect(store.list().projects.map((p) => p.name)).toEqual(["Moon walk", "Moon walk"]);
    expect($("[data-projects-message]").textContent).toMatch(/Imported/);
  });

  it("shows an error for a file that is not a project and keeps going", async () => {
    const { api, $, store } = make();
    api.show();
    Object.defineProperty($("[data-projects-file]"), "files", {
      value: [new File(["hi"], "x.json")],
      configurable: true,
    });
    $("[data-projects-file]").dispatchEvent(new Event("change"));
    await tick();
    await tick();
    expect($("[data-projects-message]").dataset.state).toBe("error");
    expect(store.list().projects).toHaveLength(0);
  });

  it("drops an imported raw project the person does not want", async () => {
    const { api, $, store } = make({ confirmRaw: () => false });
    api.show();
    const text = JSON.stringify({ blocks: { languageVersion: 0, blocks: [{ type: "raw_glsl_expr" }] } });
    Object.defineProperty($("[data-projects-file]"), "files", {
      value: [new File([text], "r.json")],
      configurable: true,
    });
    $("[data-projects-file]").dispatchEvent(new Event("change"));
    await tick();
    await tick();
    expect(store.list().projects).toHaveLength(0);
  });

  it("puts a thumbnail on the card when one is ready, never for raw programs", async () => {
    const thumbnail = vi.fn(async () => "data:image/png;base64,AAAA");
    const { api, $, store } = make({ thumbnail });
    store.saveAs("Normal", state(1));
    store.saveAs("Raw", { blocks: { languageVersion: 0, blocks: [{ type: "raw_glsl_expr" }] } });
    api.show();
    await tick();
    expect(thumbnail).toHaveBeenCalledTimes(1);
    const normal = [...document.querySelectorAll(".project-card")].find((c) => c.textContent.includes("Normal"));
    expect(normal.querySelector(".project-thumb").style.background).toContain("data:image/png");
    expect($("[data-projects-list]").textContent).toContain("raw code");
  });
});

describe("helpers", () => {
  it("formats times kindly", () => {
    const now = 1_000_000_000;
    expect(formatWhen(now - 5_000, now)).toBe("just now");
    expect(formatWhen(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(formatWhen(now - 3 * 3_600_000, now)).toBe("3 h ago");
    expect(formatWhen(now - 86_400_000, now)).toBe("yesterday");
    expect(formatWhen(now - 3 * 86_400_000, now)).toBe("3 days ago");
    expect(formatElapsed(7400)).toBe("0:07");
  });
  it("gives each project a stable gradient", () => {
    expect(gradientFor("a")).toBe(gradientFor("a"));
    expect(gradientFor("a")).not.toBe(gradientFor("b"));
  });
});

describe("record controls", () => {
  const markup = `<button id="r1"></button><button id="r2"></button>
    <div id="ind" hidden><span data-rec-text></span><button data-rec-stop>Stop</button></div>`;
  class Rec {
    static isTypeSupported = (t) => t === "video/webm";
    state = "inactive";
    start() {
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable?.({ data: new Blob(["v"]) });
      this.onstop?.();
    }
  }
  const canvas = { captureStream: () => ({ getTracks: () => [] }) };
  const make = (options = {}) => {
    document.body.innerHTML = markup;
    const say = vi.fn();
    const download = vi.fn();
    const buttons = [document.getElementById("r1"), document.getElementById("r2")];
    const controls = createRecordControls({
      buttons,
      indicator: document.getElementById("ind"),
      getCanvas: () => canvas,
      MediaRecorder: Rec,
      say,
      download,
      ...options,
    });
    return { controls, say, download, buttons, ind: document.getElementById("ind") };
  };

  it("hides the buttons when recording is impossible", () => {
    const { controls, buttons } = make({ MediaRecorder: undefined });
    expect(controls.supported).toBe(false);
    expect(controls.reason).toMatch(/can't record/);
    expect(buttons.every((b) => b.hidden)).toBe(true);
  });

  it("switches the button off (with the reason) under Data Saver", () => {
    const { buttons } = make({ saveData: true });
    expect(buttons[0].disabled).toBe(true);
    expect(buttons[0].title).toMatch(/Data Saver/);
  });

  it("shows the countdown, then the red timer, and saves a video", () => {
    const { buttons, ind, say, download } = make();
    expect(buttons[0].getAttribute("aria-label")).toBe("Record a video");
    buttons[0].click();
    expect(ind.hidden).toBe(false);
    expect(ind.textContent).toMatch(/Get ready… 3/);
    expect(buttons[1].getAttribute("aria-label")).toBe("Cancel recording");
    vi.advanceTimersByTime(2100);
    expect(ind.dataset.phase).toBe("recording");
    vi.advanceTimersByTime(3000);
    expect(ind.textContent).toMatch(/REC 0:0[2-3] \/ 0:10/);
    expect(buttons[1].getAttribute("aria-label")).toBe("Stop recording");
    ind.querySelector("[data-rec-stop]").click();
    expect(ind.hidden).toBe(true);
    expect(download).toHaveBeenCalledTimes(1);
    expect(say).toHaveBeenCalledWith(expect.stringMatching(/Video saved/), false);
    expect(buttons[0].getAttribute("aria-pressed")).toBe("false");
  });

  it("drops the recording when the tab is hidden", () => {
    const { buttons, download, say } = make();
    buttons[0].click();
    vi.advanceTimersByTime(2100);
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    expect(download).not.toHaveBeenCalled();
    expect(say).toHaveBeenCalledWith("Recording cancelled.", false);
  });
});
