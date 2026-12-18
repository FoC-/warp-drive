import { Renderer } from "./renderer/index.js";
import { createWorkspace } from "./blockly/workspace.js";
import { generateProgram } from "./blockly/generator.js";
import { updateWarnings } from "./blockly/warnings.js";
import { createStatusBar } from "./ui/statusbar.js";
import { createExamplesMenu } from "./ui/examples-menu.js";
import { createCodePanel } from "./ui/code-panel.js";
import { createPlaybackButton } from "./ui/playback.js";
import { createFullscreenButton } from "./ui/fullscreen.js";
import { createHistoryButtons } from "./ui/history.js";
import { bindButton } from "./ui/button.js";
import { copyText } from "./ui/clipboard.js";
import { defaultExample, examples } from "./examples/index.js";
import { createStorage } from "./persistence/storage.js";
import { buildShareUrl, readShareHash } from "./persistence/share.js";
import { debounce } from "./util/debounce.js";

const $ = (id) => document.getElementById(id);
const EMPTY_STATE = { blocks: { languageVersion: 0, blocks: [] } };
const AUTOSAVE_DELAY_MS = 400;

const status = createStatusBar($("status"));
const storage = createStorage();
const disposers = [];
/** A message to show after the next successful compile (e.g. "Loaded shared link"). */
let pendingNote = null;

const codePanel = createCodePanel({
  toggle: $("code-toggle"),
  panel: $("code-panel"),
  code: $("code-text"),
  copy: $("code-copy"),
});
disposers.push(codePanel.dispose);

let renderer;
try {
  renderer = new Renderer($("canvas"));
} catch (err) {
  status.setError(err.message);
  throw err;
}
renderer.start();
disposers.push(() => renderer.dispose());

const saveSoon = debounce(() => {
  const result = storage.save(editor.serialize());
  if (!result.ok) status.setInfo(result.error);
}, AUTOSAVE_DELAY_MS);
disposers.push(() => saveSoon.cancel());

let lastGlsl = null;

/**
 * THE refresh path: every source of change (editing, undo, redo, randomize, examples, tidy,
 * share links) ends up here. Generates GLSL from the blocks, updates block warnings, the code
 * panel, the canvas and the status line, and autosaves. A failed compile keeps the last good frame.
 */
function compile(workspace) {
  const { glsl, diagnostics } = generateProgram(workspace);
  updateWarnings(workspace, diagnostics);
  saveSoon();
  if (glsl === lastGlsl && !pendingNote) return; // nothing new to show (e.g. blocks were only moved)
  lastGlsl = glsl;
  codePanel.setCode(glsl);
  const result = renderer.setMainImage(glsl);
  if (result.ok) {
    status.setOk(pendingNote ? `Shader compiled OK · ${pendingNote}` : undefined);
    pendingNote = null;
  } else {
    status.setError(result.error);
  }
}

const editor = createWorkspace($("blockly-root"), compile);
const { workspace } = editor;
disposers.push(editor.dispose);

/**
 * Load a serialized state and compile it immediately (no debounce wait).
 * @returns {boolean} false if Blockly rejected the state
 */
function loadState(state, options) {
  try {
    editor.loadState(state, options);
  } catch (err) {
    console.error("Could not load workspace:", err);
    return false;
  }
  compile(workspace);
  return true;
}

const loadExample = (example) => loadState(example.workspace);

/** Pick what to show at startup: share link, then autosave, then the starter example. */
async function restoreInitialWorkspace() {
  const shared = await readShareHash(location.hash);
  if (shared) {
    // Drop the hash so later edits/reloads use the autosave instead of this link.
    history.replaceState(null, "", location.pathname + location.search);
    if (shared.ok && loadState(shared.state)) {
      pendingNote = "loaded shared link";
      compile(workspace);
      return;
    }
    pendingNote = `shared link could not be opened (${shared.ok ? "invalid blocks" : shared.error})`;
  }

  const saved = storage.load();
  if (saved?.ok && loadState(saved.state)) {
    pendingNote ??= "restored your last session";
    compile(workspace);
    return;
  }
  if (saved) {
    storage.clear();
    pendingNote ??= `${saved.ok ? "saved work could not be opened" : saved.error}; started from the example`;
  }
  loadExample(defaultExample);
}

// --- toolbar ---
disposers.push(
  createExamplesMenu($("examples"), examples, loadExample).dispose,
  createPlaybackButton($("playback"), renderer).dispose,
  createFullscreenButton($("fullscreen"), $("canvas-wrap")).dispose,
  createHistoryButtons({ undo: $("undo"), redo: $("redo") }, editor, () => compile(workspace)).dispose,
  bindButton($("randomize"), () => {
    pendingNote = "randomized (Undo brings it back)";
    editor.randomize();
    compile(workspace);
  }).dispose,
  bindButton($("tidy"), () => workspace.cleanUp()).dispose,
  bindButton($("new"), () => {
    if (confirm("Remove all blocks?")) loadState(EMPTY_STATE);
  }).dispose,
  bindButton($("reset"), () => {
    if (confirm("Go back to the starter example? Your current blocks will be replaced.")) {
      loadExample(defaultExample);
    }
  }).dispose,
  bindButton(
    $("share"),
    async () => {
      const url = await buildShareUrl(location.origin + location.pathname + location.search, editor.serialize());
      if (await copyText(url)) status.setInfo(`Link copied (${url.length} characters)`);
      else prompt("Copy this link:", url);
    },
    (err) => status.setInfo(`Could not create a link: ${err.message}`)
  ).dispose
);

await restoreInitialWorkspace();

// Release GPU/DOM resources when Vite hot-reloads this module.
import.meta.hot?.dispose(() => disposers.forEach((dispose) => dispose()));
