import * as Blockly from "blockly/core";
import * as English from "blockly/msg/en";
import { buildToolbox } from "./toolbox.js";
import { registerBlocks, withBlurb } from "../blocks/index.js";
import { validateWorkspaceState } from "../persistence/validate.js";
import { cockpitTheme } from "./theme.js";
import { debounce } from "../util/debounce.js";
import { randomizeWorkspace } from "./randomize.js";
import { NAMES_CATEGORY_KEY, namesFlyout } from "../blocks/names.js";

Blockly.setLocale(English);

/** Smallest zoom when fitting a big program into view; below this it is unreadable, so we scroll instead. */
const MIN_FIT_SCALE = 0.6;

/**
 * After loading a program: zoom out (never in) so as much of it as is readable fits, and start at its top-left.
 * Does nothing where the workspace has no size (tests, hidden panes). Never throws.
 * @param {Blockly.WorkspaceSvg} workspace
 */
export function fitView(workspace) {
  try {
    const view = workspace.getMetricsManager?.().getViewMetrics(true);
    const box = workspace.getBlocksBoundingBox?.();
    if (!view || !box || view.width < 50 || view.height < 50) return;
    const width = box.right - box.left + 40;
    const height = box.bottom - box.top + 40;
    const scale = Math.max(MIN_FIT_SCALE, Math.min(1, view.width / width, view.height / height));
    workspace.setScale(scale);
    workspace.scroll(20 - box.left * scale, 20 - box.top * scale);
  } catch (err) {
    console.warn("Could not fit the program into view:", err);
  }
}

/** Phone-width screens (same breakpoint as the phone layout in styles.css). */
export const COMPACT_QUERY = "(max-width: 700px)";

/** True on narrow screens: the toolbox then becomes a strip along the bottom instead of a 106px column. */
export function isCompactLayout() {
  return typeof window.matchMedia === "function" && window.matchMedia(COMPACT_QUERY).matches;
}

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
  // Chosen when the editor starts; changing the window across 700px needs a reload.
  const compact = isCompactLayout();
  const workspace = Blockly.inject(container, {
    toolbox: buildToolbox(),
    horizontalLayout: compact,
    toolboxPosition: compact ? "end" : "start",
    theme: cockpitTheme,
    renderer: "zelos",
    trashcan: true,
    grid: { spacing: 24, length: 3, colour: "#1b2145", snap: true },
    move: { scrollbars: true, drag: true, wheel: true },
    zoom: { controls: true, wheel: true, startScale: 1 },
  });

  // The "Names" category lists a `get` block for every name that is set in the workspace right now.
  workspace.registerToolboxCategoryCallback(NAMES_CATEGORY_KEY, (ws) =>
    withBlurb("Names", namesFlyout(ws.getBlocksByType("name_set", false).map((b) => b.getFieldValue("NAME"))))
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
      fitView(workspace);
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
