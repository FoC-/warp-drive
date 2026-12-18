/**
 * Fill a `<select>` with examples and call `onPick(example)` when one is chosen.
 * The select returns to its placeholder afterwards so the same example can be re-loaded.
 * `setExtras` adds items after the examples (e.g. the recovered program), replacing earlier extras.
 *
 * @param {HTMLSelectElement} select
 * @param {import("../examples/index.js").Example[]} examples
 * @param {(example: import("../examples/index.js").Example) => void} onPick
 * @returns {{ setExtras: (extras: { id: string, name: string }[]) => void, dispose: () => void }}
 */
export function createExamplesMenu(select, examples, onPick) {
  /** @type {{ id: string, name: string }[]} */
  let all = examples;
  const render = () => {
    select.replaceChildren(new Option("Examples…", "", true, true));
    select.options[0].disabled = true;
    for (const ex of all) select.add(new Option(ex.name, ex.id));
  };
  render();
  const onChange = () => {
    const example = all.find((e) => e.id === select.value);
    select.selectedIndex = 0;
    if (example) onPick(/** @type {any} */ (example));
  };
  select.addEventListener("change", onChange);
  return {
    setExtras(extras) {
      all = [...examples, ...extras];
      render();
    },
    dispose: () => select.removeEventListener("change", onChange),
  };
}
