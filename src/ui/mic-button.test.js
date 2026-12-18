// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMicButton, MIC_PRIVACY } from "./mic-button.js";
import { createMicrophone, MIC_PROBLEMS } from "../audio/microphone.js";

beforeEach(() => {
  document.body.innerHTML = `<button id="mic" hidden><span>🎤</span> <span data-mic-label></span><span data-mic-tag></span></button>`;
});
afterEach(() => vi.restoreAllMocks());

function setup({ reject } = {}) {
  const track = { stop: vi.fn(), onended: null };
  const getUserMedia = vi.fn(async () => {
    if (reject) throw Object.assign(new Error("x"), { name: reject });
    return { getTracks: () => [track] };
  });
  const analyser = { frequencyBinCount: 8, getByteFrequencyData() {} };
  const context = {
    sampleRate: 48000,
    resume: async () => {},
    close: async () => {},
    createAnalyser: () => analyser,
    createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
  };
  const mic = createMicrophone({
    mediaDevices: { getUserMedia },
    AudioContextClass: function () {
      return context;
    },
    isSecure: true,
  });
  const say = vi.fn();
  const button = document.getElementById("mic");
  const ui = createMicButton(button, { mic, say });
  return { mic, say, button, ui, getUserMedia, track };
}
const settle = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

describe("mic button", () => {
  it("is hidden until the program has a sound block, and never asks on its own", () => {
    const { button, ui, getUserMedia } = setup();
    ui.setVisible(false);
    expect(button.hidden).toBe(true);
    ui.setVisible(true);
    expect(button.hidden).toBe(false);
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it("says what it does, labels the demo beat and promises privacy in the tooltip", () => {
    const { button } = setup();
    expect(button.querySelector("[data-mic-label]").textContent).toBe("Turn on microphone");
    expect(button.querySelector("[data-mic-tag]").textContent).toBe("demo beat");
    expect(button.title).toContain("never leaves this device");
    expect(MIC_PRIVACY).toMatch(/never saved or recorded/);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.dataset.state).toBe("off");
  });

  it("a click turns the microphone on, another turns it off and releases the tracks", async () => {
    const { button, mic, say, track } = setup();
    button.click();
    await settle();
    expect(mic.on).toBe(true);
    expect(button.dataset.state).toBe("on");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.querySelector("[data-mic-tag]").textContent).toBe("listening");
    button.click();
    await settle();
    expect(mic.on).toBe(false);
    expect(track.stop).toHaveBeenCalled();
    expect(button.dataset.state).toBe("off");
    expect(say).toHaveBeenCalledWith("Microphone off", false);
  });

  it("explains a refusal in friendly words and keeps the demo beat", async () => {
    const { button, mic, say } = setup({ reject: "NotAllowedError" });
    button.click();
    await settle();
    expect(mic.on).toBe(false);
    expect(say).toHaveBeenCalledWith(MIC_PROBLEMS.denied, true);
    expect(button.dataset.state).toBe("blocked");
    expect(button.querySelector("[data-mic-tag]").textContent).toBe("demo beat");
    expect(button.disabled).toBe(false);
  });

  it("lets go of the microphone when the page is hidden or closed", async () => {
    const { button, mic, say } = setup();
    button.click();
    await settle();
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(mic.on).toBe(false);
    expect(say).toHaveBeenLastCalledWith(expect.stringMatching(/turned off/), false);
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    button.click();
    await settle();
    expect(mic.on).toBe(true);
    window.dispatchEvent(new Event("pagehide"));
    expect(mic.on).toBe(false);
  });

  it("turns the microphone off when the sound blocks go away", async () => {
    const { button, mic, ui } = setup();
    ui.setVisible(true);
    button.click();
    await settle();
    ui.setVisible(false);
    expect(mic.on).toBe(false);
  });

  it("dispose releases everything", async () => {
    const { button, mic, ui } = setup();
    button.click();
    await settle();
    ui.dispose();
    expect(mic.on).toBe(false);
    button.click();
    await settle();
    expect(mic.on).toBe(false);
  });
});
