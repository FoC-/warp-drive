import * as Blockly from "blockly/core";
import * as English from "blockly/msg/en";
import { buildToolbox } from "./toolbox.js";
import { registerBlocks } from "../blocks/index.js";
import { validateWorkspaceState } from "../persistence/validate.js";
import { debounce } from "../util/debounce.js";
import { randomizeWorkspace } from "./randomize.js";
import { NAMES_CATEGORY_KEY, namesFlyout } from "../blocks/names.js";

Blockly.setLocale(English);

const darkTheme = Blockly.Theme.defineTheme("warpDark", {
  name: "warpDark",
  base: Blockly.Themes.Classic,
  componentStyles: {
    workspaceBackgroundColour: "#17171a",
    toolboxBackgroundColour: "#1f1f24",
    toolboxForegroundColour: "#e6e6ea",
    flyoutBackgroundColour: "#26262c",
    flyoutForegroundColour: "#e6e6ea",
    flyoutOpacity: 0.95,
    scrollbarColour: "#8d8d99",
    scrollbarOpacity: 0.4,
    insertionMarkerColour: "#ffffff",
    insertionMarkerOpacity: 0.3,
    cursorColour: "#d0d0d0",
  },
});

/**
 * Inject a Blockly workspace and call `onChange` (debounced) whenever the
 * program changes. UI-only events (selection, scrolling, toolbox) are ignored.
 *
 * @param {HTMLElement} container Element to fill with the editor.
 * @param {(workspace: Blockly.WorkspaceSvg) => void} onChange
 * @param {{ debounceMs?: number }} [options]
 * @returns {{
 *   workspace: Blockly.WorkspaceSvg,
 *   loadState: (state: object, options?: { keepUndo?: boolean }) => void,
 *   randomize: (rng?: () => number) => void,
 *   undo: (redo?: boolean) => void,
 *   serialize: () => object,
 *   dispose: () => void
 * }}
 */
export function createWorkspace(container, onChange, { debounceMs = 150 } = {}) {
  registerBlocks(Blockly);
  const workspace = Blockly.inject(container, {
    toolbox: buildToolbox(),
    theme: darkTheme,
    renderer: "zelos",
    trashcan: true,
    grid: { spacing: 24, length: 3, colour: "#2c2c33", snap: true },
    move: { scrollbars: true, drag: true, wheel: true },
    zoom: { controls: true, wheel: true, startScale: 1 },
  });

  // The "Names" category lists a `get` block for every name that is set in the workspace right now.
  workspace.registerToolboxCategoryCallback(NAMES_CATEGORY_KEY, (ws) =>
    namesFlyout(ws.getBlocksByType("name_set", false).map((b) => b.getFieldValue("NAME")))
  );

  // Every way the program can change (editing, undo, redo, loading, tidy …) raises a
  // non-UI Blockly event, so this one listener is the single source of "something changed".
  const notify = debounce(() => onChange(workspace), debounceMs);
  workspace.addChangeListener((event) => {
    if (event.isUiEvent) return;
    notify();
  });

  const resizeObserver = new ResizeObserver(() => Blockly.svgResize(workspace));
  resizeObserver.observe(container);

  return {
    workspace,
    /**
     * Replace the workspace contents with a serialized state (e.g. an example).
     * Throws if the state is too big or deeply nested (see validate.js) or Blockly cannot load it
     * (unknown block type, bad structure).
     * @param {object} state
     * @param {{ keepUndo?: boolean }} [options] keepUndo: make the load a single undoable step
     */
    loadState(state, { keepUndo = false } = {}) {
      const check = validateWorkspaceState(state);
      if (!check.ok) throw new Error(check.error);
      // recordUndo makes the whole load one undoable step; otherwise history is reset.
      Blockly.serialization.workspaces.load(state, workspace, { recordUndo: keepUndo });
      if (!keepUndo) workspace.clearUndo();
    },
    /**
     * Randomize field values in place as ONE undoable step (recorded immediately).
     * @param {() => number} [rng]
     */
    randomize(rng) {
      randomizeWorkspace(workspace, Blockly.Events, rng);
    },
    /** Undo or redo one step. @param {boolean} [redo] */
    undo(redo = false) {
      workspace.undo(redo);
    },
    /** @returns {object} The current program as a serializable state. */
    serialize: () => Blockly.serialization.workspaces.save(workspace),
    dispose() {
      notify.cancel();
      resizeObserver.disconnect();
      workspace.dispose();
    },
  };
}
