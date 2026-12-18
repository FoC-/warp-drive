import { h, listen } from "./dom.js";

/**
 * Small status strip showing compile state and short messages.
 *
 * An error can come with a kid-friendly sentence: that is shown first, and the technical message sits
 * under a "Details" toggle. Without one (`setError("text")`) the technical text is shown as before.
 *
 * @param {HTMLElement} element
 * @returns {{
 *   setOk: (message?: string) => void,
 *   setError: (message: string, options?: { friendly?: string }) => void,
 *   setInfo: (message: string) => void,
 *   dispose: () => void
 * }}
 */
export function createStatusBar(element) {
  /** @type {(() => void)[]} */
  let offs = [];
  const set = (state, text) => {
    offs.forEach((off) => off());
    offs = [];
    element.dataset.state = state;
    element.textContent = text;
  };
  return {
    setOk: (message = "Shader compiled OK") => set("ok", message),
    setError(message, { friendly } = {}) {
      if (!friendly) return set("error", message);
      set("error", "");
      const details = h("pre", { class: "status-details", id: "status-details", hidden: true }, message);
      const toggle = h(
        "button",
        {
          type: "button",
          class: "status-toggle",
          "aria-expanded": "false",
          "aria-controls": "status-details",
          title: "Show the technical message from the graphics card",
        },
        "Details"
      );
      offs.push(
        listen(toggle, "click", () => {
          const open = details.hidden;
          details.hidden = !open;
          toggle.setAttribute("aria-expanded", String(open));
        })
      );
      element.append(
        h("div", { class: "status-body" }, h("span", { class: "status-friendly" }, friendly, " ", toggle), details)
      );
    },
    /** Neutral message (e.g. "Link copied"). */
    setInfo: (message) => set("info", message),
    dispose: () => offs.forEach((off) => off()),
  };
}
