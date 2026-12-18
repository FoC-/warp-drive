import { copyText } from "./clipboard.js";
import { listen } from "./dom.js";

/**
 * Collapsible panel showing the generated GLSL, with a Copy button.
 *
 * @param {{ toggle: HTMLButtonElement, panel: HTMLElement, code: HTMLElement, copy: HTMLButtonElement }} els
 * @returns {{ setCode: (glsl: string) => void, dispose: () => void }}
 */
export function createCodePanel({ toggle, panel, code, copy }) {
  let current = "";
  let timer = 0;

  const setOpen = (open) => {
    panel.hidden = !open;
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
    setCode(glsl) {
      current = glsl;
      code.textContent = glsl;
    },
    dispose() {
      clearTimeout(timer);
      offs.forEach((off) => off());
    },
  };
}
