import * as Blockly from "blockly/core";
import * as English from "blockly/msg/en";
import { buildToolbox } from "./toolbox.js";
import { registerBlocks, withBlurb } from "../blocks/index.js";
import { validateWorkspaceState } from "../persistence/validate.js";
import { alignToolboxLabels } from "./toolbox-labels.js";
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
 * The toolbox layout (a column on desktop, a strip along the bottom on phones) follows the screen width
 * live: when the window crosses the breakpoint, the editor is re-created with the other layout and the
 * blocks are carried over, along with the zoom and scroll position. Blockly cannot move a toolbox in
 * place, so this starts a fresh workspace: the undo history does not survive that switch. `editor.workspace`
 * is then a NEW object; code that holds on to it should listen with `onReinject`.
 *
 * @param {HTMLElement} container Element to fill with the editor.
 * @param {(workspace: Blockly.WorkspaceSvg) => void} onChange
 * @param {{ debounceMs?: number, mediaQuery?: MediaQueryList | null }} [options]
 *   mediaQuery: what decides the layout (defaults to the phone breakpoint); `null` turns live switching off
 * @returns {{
 *   workspace: Blockly.WorkspaceSvg,
 *   loadState: (state: object, options?: { keepUndo?: boolean }) => void,
 *   randomize: (rng?: () => number) => void,
 *   undo: (redo?: boolean) => void,
 *   serialize: () => object,
 *   onReinject: (callback: (workspace: Blockly.WorkspaceSvg) => void) => () => void,
 *   dispose: () => void
 * }}
 */
export function createWorkspace(
  container,
  onChange,
  { debounceMs = 150, mediaQuery = globalThis.matchMedia?.(COMPACT_QUERY) ?? null } = {}
) {
  registerBlocks(Blockly);
  // Every way the program can change (editing, undo, redo, loading, tidy …) raises a
  // non-UI Blockly event, so one listener per workspace is the single source of "something changed".
  const notify = debounce(() => onChange(workspace), debounceMs);

  /** @param {boolean} compact @returns {Blockly.WorkspaceSvg} */
  function inject(compact) {
    const ws = Blockly.inject(container, {
      toolbox: buildToolbox(),
      horizontalLayout: compact,
      toolboxPosition: compact ? "end" : "start",
      // Served by this site (see vite.config.js); Blockly's default is static.blockly.com.
      media: `${import.meta.env.BASE_URL}blockly-media/`,
      theme: cockpitTheme,
      renderer: "zelos",
      trashcan: true,
      grid: { spacing: 24, length: 3, colour: "#1b2145", snap: true },
      move: { scrollbars: true, drag: true, wheel: true },
      zoom: { controls: true, wheel: true, startScale: 1 },
    });
    alignToolboxLabels(container);
    // The "Names" category lists a `get` block for every name that is set in the workspace right now.
    ws.registerToolboxCategoryCallback(NAMES_CATEGORY_KEY, (w) =>
      withBlurb("Names", namesFlyout(w.getBlocksByType("name_set", false).map((b) => b.getFieldValue("NAME"))))
    );
    ws.addChangeListener((event) => {
      if (event.isUiEvent) return;
      notify();
    });
    return ws;
  }

  let compact = mediaQuery ? mediaQuery.matches : isCompactLayout();
  let workspace = inject(compact);
  /** @type {Set<(workspace: Blockly.WorkspaceSvg) => void>} */
  const reinjectListeners = new Set();

  /** Re-create the editor with the layout for `nowCompact`, keeping blocks, zoom and scroll. */
  function relayout(nowCompact) {
    if (nowCompact === compact) return;
    const state = Blockly.serialization.workspaces.save(workspace);
    const { scale, scrollX, scrollY } = workspace;
    workspace.dispose();
    container.replaceChildren(); // nothing of the old editor may stay behind
    compact = nowCompact;
    workspace = inject(compact);
    // Listeners attach first, so they also see the load events of the carried-over blocks.
    for (const callback of reinjectListeners) callback(workspace);
    Blockly.serialization.workspaces.load(state, workspace, { recordUndo: false });
    workspace.clearUndo();
    Blockly.svgResize(workspace);
    workspace.setScale(scale);
    workspace.scroll(scrollX, scrollY);
  }

  const onMediaChange = (event) => relayout(event.matches);
  mediaQuery?.addEventListener?.("change", onMediaChange);

  const resizeObserver = new ResizeObserver(() => Blockly.svgResize(workspace));
  resizeObserver.observe(container);

  return {
    get workspace() {
      return workspace;
    },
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
    /**
     * Run `callback(newWorkspace)` whenever the editor was re-created (see above).
     * @param {(workspace: Blockly.WorkspaceSvg) => void} callback
     * @returns {() => void} stop listening
     */
    onReinject(callback) {
      reinjectListeners.add(callback);
      return () => reinjectListeners.delete(callback);
    },
    dispose() {
      notify.cancel();
      resizeObserver.disconnect();
      mediaQuery?.removeEventListener?.("change", onMediaChange);
      reinjectListeners.clear();
      workspace.dispose();
    },
  };
}
