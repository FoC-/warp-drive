/**
 * Fill a `<select>` with examples and call `onPick(example)` when one is chosen.
 * The select returns to its placeholder afterwards so the same example can be re-loaded.
 *
 * @param {HTMLSelectElement} select
 * @param {import("../examples/index.js").Example[]} examples
 * @param {(example: import("../examples/index.js").Example) => void} onPick
 * @returns {{ dispose: () => void }}
 */
export function createExamplesMenu(select, examples, onPick) {
  select.replaceChildren(new Option("Examples…", "", true, true));
  select.options[0].disabled = true;
  for (const ex of examples) select.add(new Option(ex.name, ex.id));
  const onChange = () => {
    const example = examples.find((e) => e.id === select.value);
    select.selectedIndex = 0;
    if (example) onPick(example);
  };
  select.addEventListener("change", onChange);
  return { dispose: () => select.removeEventListener("change", onChange) };
}
