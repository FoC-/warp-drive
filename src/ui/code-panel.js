import { copyText } from "./clipboard.js";
import { listen } from "./dom.js";

/** Briefly highlight an element so a change is noticeable (restarts the CSS animation). */
function flash(el) {
  if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  el.classList.remove("flash");
  void el.offsetWidth; // let the browser see the class removal
  el.classList.add("flash");
}

/**
 * Collapsible panel showing the generated GLSL, with a Copy button.
 *
 * @param {{ toggle: HTMLButtonElement, panel: HTMLElement, code: HTMLElement, copy: HTMLButtonElement }} els
 * @returns {{ setCode: (glsl: string) => void, setOpen: (open: boolean) => void, isOpen: () => boolean, dispose: () => void }}
 */
export function createCodePanel({ toggle, panel, code, copy }) {
  let current = "";
  let timer = 0;

  /** Show the interesting part: the helper functions on top rarely change, mainImage does. */
  let mainStart = null;
  const scrollToMain = () => {
    code.scrollTop = mainStart ? mainStart.offsetTop : 0;
  };

  const setOpen = (open) => {
    panel.hidden = !open;
    if (open) scrollToMain();
    toggle.setAttribute("aria-expanded", String(open));
  };
  setOpen(false);

  const offs = [
    listen(toggle, "click", () => setOpen(panel.hidden)),
    listen(copy, "click", async () => {
      const label = copy.dataset.label ?? copy.textContent;
      copy.dataset.label = label;
      copy.textContent = (await copyText(current)) ? "Copied!" : "Copy failed";
      clearTimeout(timer);
      timer = setTimeout(() => (copy.textContent = label), 1200);
    }),
  ];

  return {
    setOpen,
    isOpen: () => !panel.hidden,
    setCode(glsl) {
      const changed = glsl !== current;
      current = glsl;
      const at = glsl.lastIndexOf("void mainImage");
      mainStart = null;
      if (at <= 0) {
        code.textContent = glsl;
      } else {
        mainStart = document.createElement("span");
        mainStart.textContent = glsl.slice(at);
        code.replaceChildren(glsl.slice(0, at), mainStart);
      }
      scrollToMain();
      if (changed) flash(code);
    },
    dispose() {
      clearTimeout(timer);
      offs.forEach((off) => off());
    },
  };
}
