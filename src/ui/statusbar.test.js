// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { createStatusBar } from "./statusbar.js";

let el;
beforeEach(() => {
  document.body.innerHTML = `<div id="s"></div>`;
  el = document.getElementById("s");
});

describe("status bar", () => {
  it("keeps plain messages plain", () => {
    const bar = createStatusBar(el);
    bar.setError("ERROR: line 1: bad");
    expect(el.dataset.state).toBe("error");
    expect(el.textContent).toBe("ERROR: line 1: bad");
    bar.setOk();
    expect(el.textContent).toBe("Shader compiled OK");
    bar.setInfo("hi");
    expect(el.dataset.state).toBe("info");
  });

  it("shows the friendly sentence first and the technical text only after pressing Details", () => {
    const bar = createStatusBar(el);
    bar.setError("ERROR: line 2: 'x' : undeclared identifier", {
      friendly: "Something in the block “depth” doesn't fit.",
    });
    const details = el.querySelector(".status-details");
    const toggle = el.querySelector(".status-toggle");
    expect(el.querySelector(".status-friendly").textContent).toContain("“depth”");
    expect(details.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    toggle.click();
    expect(details.hidden).toBe(false);
    expect(details.textContent).toBe("ERROR: line 2: 'x' : undeclared identifier");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    toggle.click();
    expect(details.hidden).toBe(true);
  });

  it("goes back to a plain OK message when the program compiles again", () => {
    const bar = createStatusBar(el);
    bar.setError("raw", { friendly: "friendly" });
    bar.setOk("Shader compiled OK");
    expect(el.querySelector(".status-details")).toBeNull();
    expect(el.dataset.state).toBe("ok");
  });
});
