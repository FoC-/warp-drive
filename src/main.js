import "@fontsource/nunito/400.css";
import "@fontsource/nunito/600.css";
import "@fontsource/nunito/800.css";
import { createRenderer } from "./renderer/index.js";
import { createWorkspace } from "./blockly/workspace.js";
import { generateProgram } from "./blockly/generator.js";
import { updateWarnings } from "./blockly/warnings.js";
import { createErrorHighlight, describeBlock } from "./blockly/error-highlight.js";
import { diagnoseCompileError } from "./glsl/diagnose.js";
import { createStatusBar } from "./ui/statusbar.js";
import { createExamplesMenu } from "./ui/examples-menu.js";
import { createCodePanel } from "./ui/code-panel.js";
import { createPlaybackButton } from "./ui/playback.js";
import { createFullscreenButton } from "./ui/fullscreen.js";
import { createHistoryButtons } from "./ui/history.js";
import { createQualityButton } from "./ui/quality.js";
import { createShareDialog } from "./ui/share-dialog.js";
import { createNotice } from "./ui/notice.js";
import { createCanvasShortcuts } from "./ui/shortcuts.js";
import { bindButton } from "./ui/button.js";
import { copyText } from "./ui/clipboard.js";
import { defaultExample, examples } from "./examples/index.js";
import { STORAGE_KEY, createStorage } from "./persistence/storage.js";
import { createAutosave } from "./persistence/autosave.js";
import { RECOVERY_NAME, createBootGuard } from "./persistence/boot-guard.js";
import { createSettings } from "./persistence/settings.js";
import { buildShareUrl, readShareHash } from "./persistence/share.js";
import { qualityLabel } from "./renderer/quality.js";
import { FLAG_KEYS, createFlags } from "./persistence/flags.js";
import { createToast } from "./ui/toast.js";
import { createRecordControls } from "./ui/record-controls.js";
import { createPromptDialog } from "./ui/prompt-dialog.js";
import { createProjectsDialog } from "./ui/projects-dialog.js";
import { takePhoto } from "./capture/snapshot.js";
import { downloadBlob, timestampName } from "./capture/download.js";
import { buildStandaloneHtml } from "./export/standalone.js";
import { createProjectStore } from "./persistence/projects.js";
import { createHelpPanel } from "./ui/help-panel.js";
import { createChallengesDialog } from "./ui/challenges-dialog.js";
import { createChallengeBar } from "./ui/challenge-bar.js";
import { createMicButton } from "./ui/mic-button.js";
import { createMicrophone } from "./audio/microphone.js";
import { createAudioInput } from "./audio/audio-input.js";
import { challenges } from "./challenges/index.js";
import { createChallengeProgress } from "./challenges/progress.js";
import { createChallengeController } from "./challenges/controller.js";
import { createWelcomeDialog } from "./ui/welcome.js";
import { createThumbnails } from "./ui/thumbnails.js";
import { createChecklist, idsForEvent } from "./ui/checklist.js";
import { createHintStrip } from "./ui/hint-strip.js";
import { createIdleControls } from "./ui/idle-controls.js";
import { createMobileNav } from "./ui/mobile.js";
import { createTopbarCollapse } from "./ui/topbar-collapse.js";
import { createLightspeed } from "./ui/lightspeed.js";
import { attachExplain } from "./blockly/explain.js";
import { insertRecipe } from "./blockly/recipes.js";
import { recipes } from "./recipes/index.js";
import { modules } from "./blocks/index.js";
import { helpByCategory } from "./help/lookup.js";
import { checklist as checklistItems, exampleBlurbs, welcomeExamples } from "./help/content.js";

const $ = (id) => document.getElementById(id);

const EMPTY_STATE = { blocks: { languageVersion: 0, blocks: [] } };
const AUTOSAVE_DELAY_MS = 400;
/** Share links longer than this may be cut off by chat apps. */
const LONG_LINK_CHARS = 8000;

const RAW_SHARE_WARNING =
  "This shared program contains raw GLSL code. Code like that goes straight to your graphics card, " +
  "and a mistake in it can freeze this page or your computer.\n\nRun it anyway?";
const RAW_PROJECT_WARNING =
  "This project contains raw GLSL code. Code like that goes straight to your graphics card, " +
  "and a mistake in it can freeze this page or your computer.\n\nContinue?";
const RISKY_RECOVERY_WARNING =
  "This program stopped the page from starting last time and may freeze it again. Open it anyway?";

const status = createStatusBar($("status"));
const notice = createNotice($("notice"));
const toast = createToast($("toast"));
const storage = createStorage();
const guard = createBootGuard();
const settings = createSettings();
const flags = createFlags();
const disposers = [notice.dispose];

/** A message to show after the next successful compile (e.g. "Loaded shared link"). */
let pendingNote = null;

const codePanel = createCodePanel({
  toggle: $("code-toggle"),
  panel: $("code-panel"),
  code: $("code-text"),
  copy: $("code-copy"),
});
disposers.push(codePanel.dispose);

/** @type {ReturnType<typeof createQualityButton> | undefined} */
let qualityButton;
const renderer = createRenderer($("canvas"), {
  quality: settings.loadQuality(),
  // The program drew enough frames: it did not hang the GPU, so the "booting" flag can go.
  onStable: () => guard.disarm(),
  onContextLost: () =>
    status.setInfo("The graphics card was reset. Waiting for the browser to bring the picture back…"),
  onContextRestored: ({ suspect }) => {
    if (suspect) recoverFromBadProgram("The graphics card was reset while your program was starting.");
    else status.setOk("Graphics restored");
  },
  onQualityChange: (scale, { auto }) => {
    settings.saveQuality(scale);
    qualityButton?.sync();
    if (auto) status.setInfo(`Things were running slowly, so picture quality is now ${qualityLabel(scale)}.`);
  },
});
if (!renderer.supported) {
  // The editor and the Code panel still work; only the picture is missing.
  $("no-webgl").hidden = false;
  for (const id of ["playback", "quality", "fullscreen"]) $(id).hidden = true;
}
// Reduced motion: start with a still picture; the Play button is right there.
if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) renderer.pause();
renderer.start();
disposers.push(() => renderer.dispose());

let lastGlsl = null;
const errorHighlight = createErrorHighlight();
/** Result of the latest compile, so "Export page" does not save a shader that does not run. */
let lastResult = "ok";

/**
 * THE refresh path: every source of change (editing, undo, redo, randomize, examples, tidy,
 * share links) ends up here. Generates GLSL from the blocks, updates block warnings, the code
 * panel, the canvas and the status line, and autosaves. A failed compile keeps the last good frame.
 * Never throws: an unexpected error becomes a friendly status message.
 * @returns {"ok" | "shader-error" | "crashed"} "crashed": the blocks could not be turned into code at all
 */
function compile(workspace) {
  lastResult = compileNow(workspace);
  return lastResult;
}

function compileNow(workspace) {
  let glsl;
  let program;
  try {
    program = generateProgram(workspace);
    glsl = program.glsl;
    updateWarnings(workspace, program.diagnostics);
  } catch (err) {
    console.error("Could not generate code:", err);
    errorHighlight.clear();
    status.setError(`Something went wrong while turning the blocks into code (${err.message}). Try Undo, or Reset.`);
    return "crashed";
  }
  autosave.schedule();
  micButton.setVisible(program.usesAudio);
  // Nothing new to show (e.g. blocks were only moved); but a program that failed to compile must be tried again.
  if (glsl === lastGlsl && !pendingNote && lastResult === "ok") return "ok";
  lastGlsl = glsl;
  codePanel.setCode(glsl);
  if (!renderer.supported) {
    status.setInfo("This browser can't run shaders, but the generated code is in the Code panel.");
    pendingNote = null;
    return "ok";
  }
  // Safe boot: remember what is about to run; cleared once it has drawn a few frames.
  guard.arm(editor.serialize());
  let result;
  try {
    result = renderer.setMainImage(glsl);
  } catch (err) {
    console.error("Renderer failed:", err);
    result = { ok: false, error: `The picture could not be updated (${err.message}).` };
  }
  if (result.ok) {
    errorHighlight.clear();
    status.setOk(pendingNote ? `Shader compiled OK · ${pendingNote}` : undefined);
    pendingNote = null;
    challengeCtl.evaluate(); // only a program that works can complete a challenge
    return "ok";
  }
  // The previous program keeps running; if it is already proven, nothing is left to watch.
  if (renderer.stable) guard.disarm();
  showShaderError(workspace, program, result.error);
  return "shader-error";
}

/** A compile error: say it in plain words, with the technical text under "Details", and mark the block. */
function showShaderError(workspace, program, error) {
  const diagnosis = diagnoseCompileError(error, program, (id) => describeBlock(workspace.getBlockById(id)));
  status.setError(error, { friendly: diagnosis.friendly });
  if (diagnosis.blockId) errorHighlight.show(workspace, diagnosis.blockId);
  else errorHighlight.clear();
}

const editor = createWorkspace($("blockly-root"), compile);
/** The editor is re-created when the window crosses the phone breakpoint, so this can change. */
let workspace = editor.workspace;
// Handy in the browser console while developing (not included in production builds).
if (import.meta.env.DEV) {
  globalThis.__warp = {
    get workspace() {
      return editor.workspace;
    },
    editor,
    compile,
    /** The renderer (e.g. `__warp.renderer.feedback` says whether the trails path is in use). */
    get renderer() {
      return renderer;
    },
    /** Load a program with a deliberate GLSL mistake inside nested blocks, to see the error highlight. */
    async loadBuggy(kind) {
      const { buggyProgram } = await import("./dev/buggy-program.js");
      return loadState(buggyProgram(kind));
    },
  };
}
disposers.push(editor.dispose);

const autosave = createAutosave({
  storage,
  key: STORAGE_KEY,
  getState: () => editor.serialize(),
  delayMs: AUTOSAVE_DELAY_MS,
  onError: (message) => status.setInfo(message),
  onConflict: () =>
    notice.show(
      "Another Warp Drive tab saved a different program, so this tab stopped autosaving to avoid erasing it. " +
        "Reload this tab to use the other version, or keep saving from here (that replaces the other version).",
      {
        label: "Keep saving here",
        onDismiss: () => {
          autosave.takeOver();
          autosave.schedule();
        },
      }
    ),
});
disposers.push(autosave.dispose);

/**
 * Blockly reports the blocks of a freshly loaded program as "created" a moment later (from a timer,
 * which browsers can delay a lot). Those are not the user dragging blocks, so the checklist ignores
 * events until the "finished_loading" event that Blockly fires at the end of that load.
 */
let loading = false;

/**
 * Load a serialized state and compile it immediately (no debounce wait).
 * @returns {boolean} false if the state was rejected (too big, unknown blocks) or could not be compiled to code
 */
function loadState(state, options) {
  // Whatever is loaded here is no longer the open project, and ends a challenge in progress
  // (the challenge's own start goes through the same door and tells the controller first).
  challengeCtl.noteLoad();
  projectsDialog.clearCurrent();
  loading = true;
  try {
    editor.loadState(state, options);
  } catch (err) {
    loading = false;
    console.error("Could not load workspace:", err);
    return false;
  }
  return compile(workspace) !== "crashed";
}

/** Loading an example that reads the mouse completes the "try a mouse example" checklist item. */
const tickMouse = (example) => {
  if (JSON.stringify(example.workspace).includes('"in_mouse')) checklist.complete("mouse");
};
const lightspeed = createLightspeed($("lightspeed"));
const loadExample = (example) => {
  const ok = loadState(example.workspace);
  if (ok) lightspeed.play();
  return ok;
};

/** Show the recovery slot (if any) as extra entries at the end of the Examples menu. */
function refreshRecoveryMenu() {
  const recovery = guard.recovery();
  const extras = [];
  if (recovery?.suspect) {
    extras.push({
      id: "recovery-suspect",
      name: `⚠ ${RECOVERY_NAME} (didn't start)`,
      workspace: recovery.suspect,
      risky: true,
    });
  }
  if (recovery?.previous) {
    extras.push({ id: "recovery-previous", name: "Recovered: previous save", workspace: recovery.previous });
  }
  examplesMenu.setExtras(extras);
}

/**
 * A program refused to start (or reset the GPU): park it in the recovery slot, show the starter.
 * @param {string} reason
 * @param {{ suspect?: object | null, previous?: object | null }} [programs] defaults to what is on screen
 */
function recoverFromBadProgram(reason, programs = { suspect: editor.serialize() }) {
  guard.quarantine(programs.suspect ?? null, programs.previous ?? null);
  guard.disarm();
  loadExample(defaultExample);
  refreshRecoveryMenu();
  notice.show(
    `${reason} We loaded the starter instead. Your program is saved as “${RECOVERY_NAME}” in the Examples menu if you want to look.`
  );
}

/**
 * Apply a successfully decoded share link.
 * @returns {boolean} true if it was loaded
 */
function openShared(shared, options) {
  if (shared.hasRaw && !confirm(RAW_SHARE_WARNING)) return false;
  if (!loadState(shared.state, options)) return false;
  pendingNote = options?.keepUndo ? "loaded shared link (Undo brings your blocks back)" : "loaded shared link";
  compile(workspace);
  return true;
}

/** Remove the share data from the address bar so reloads use the autosave. */
const dropHash = () => history.replaceState(null, "", location.pathname + location.search);

/** Pick what to show at startup: starter after a failed start, else share link, autosave, starter. */
async function restoreInitialWorkspace() {
  const interrupted = guard.interrupted();
  const shared = await readShareHash(location.hash);
  if (shared) dropHash();
  const saved = storage.load();

  if (interrupted) {
    // Last time a program never got to draw a frame: do not run anything restored this time.
    const savedState = saved?.ok ? saved.state : null;
    const suspect = interrupted.state ?? savedState;
    const sameAsSuspect = JSON.stringify(savedState) === JSON.stringify(suspect);
    storage.clear();
    recoverFromBadProgram("Your last program didn't start.", {
      suspect,
      previous: sameAsSuspect ? null : savedState,
    });
    if (shared)
      notice.show(
        "Your last program didn't start, so we loaded the starter. The shared link was skipped too; paste it again to open it."
      );
    return;
  }

  if (shared) {
    if (shared.ok) {
      if (openShared(shared)) return;
      pendingNote = "shared link was not opened";
    } else {
      pendingNote = `shared link could not be opened (${shared.error})`;
    }
  }

  if (saved?.ok) {
    if (loadState(saved.state)) {
      pendingNote ??= "restored your last session";
      compile(workspace);
      // The blocks are what the person left: they are still working on that challenge / project.
      challengeCtl.resume(lastSession.challenge);
      projectsDialog.setCurrent(lastSession.project);
      return;
    }
    guard.quarantine(saved.state); // keep it: do not destroy what we could not open
    pendingNote ??= `saved work could not be opened (kept as “${RECOVERY_NAME}”); started from the example`;
  } else if (saved) {
    storage.clear();
    pendingNote ??= `${saved.error}; started from the example`;
  }
  loadExample(defaultExample);
  refreshRecoveryMenu();
}

/** A share link was pasted into this already-open tab. */
async function onHashChange() {
  const shared = await readShareHash(location.hash);
  if (!shared) return;
  dropHash();
  if (!shared.ok) {
    status.setInfo(`Shared link could not be opened (${shared.error})`);
    return;
  }
  if (!openShared(shared, { keepUndo: true })) status.setInfo("The shared link was not opened.");
}
window.addEventListener("hashchange", onHashChange);
disposers.push(() => window.removeEventListener("hashchange", onHashChange));

// --- toolbar ---

const examplesMenu = createExamplesMenu($("examples"), examples, (example) => {
  if (example.risky && !confirm(RISKY_RECOVERY_WARNING)) return;
  loadExample(example);
  tickMouse(example);
});
const playback = createPlaybackButton($("playback"), renderer);
qualityButton = createQualityButton($("quality"), renderer);
const shareDialog = createShareDialog($("share-dialog"));

function randomize() {
  checklist.complete("randomize");
  pendingNote = "randomized (Undo brings it back)";
  editor.randomize();
  compile(workspace);
}

disposers.push(
  examplesMenu.dispose,
  playback.dispose,
  qualityButton.dispose,
  shareDialog.dispose,
  createFullscreenButton($("fullscreen"), $("canvas-wrap")).dispose,
  createHistoryButtons({ undo: $("undo"), redo: $("redo") }, editor, () => compile(workspace)).dispose,
  createCanvasShortcuts($("canvas"), {
    togglePause: playback.toggle,
    randomize,
    fullscreen: () => $("fullscreen").click(),
  }).dispose,
  bindButton($("randomize"), randomize).dispose,
  bindButton($("tidy"), () => workspace.cleanUp()).dispose,
  bindButton($("new"), () => {
    // loadState detaches the current project too, so a later Save can't overwrite it with an empty page.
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
      if (await copyText(url)) {
        status.setInfo(
          url.length > LONG_LINK_CHARS
            ? `Link copied (${url.length} characters). It is long; some chat apps may cut it off.`
            : `Link copied (${url.length} characters)`
        );
      } else {
        shareDialog.show(url);
      }
    },
    (err) => status.setInfo(`Could not create a link: ${err.message}`)
  ).dispose
);

// --- photo, video, web page, projects ---

const say = (message) => toast.show(message);
/** Click handler errors become a message instead of vanishing. */
const sayError = (message) => (err) => {
  console.error(message, err);
  toast.show(message, { error: true });
};

const photoButtons = [$("photo"), $("photo-menu")];
const recordButtons = [$("record"), $("record-menu")];
const exportButtons = [$("export-page")];

if (!renderer.supported) for (const b of photoButtons) b.hidden = true;

for (const button of photoButtons) {
  disposers.push(
    bindButton(
      button,
      async () => {
        const result = await takePhoto(renderer);
        if (result.ok) say("Photo saved 📷");
        else toast.show(result.error, { error: true });
      },
      sayError("The photo didn't work.")
    ).dispose
  );
}

let resumedForRecording = false;
const recording = createRecordControls({
  buttons: recordButtons,
  indicator: $("rec-indicator"),
  getCanvas: () => renderer.canvas,
  saveData: globalThis.navigator?.connection?.saveData === true,
  say: (message, isError) => toast.show(message, { error: isError }),
  download: downloadBlob,
  // A paused picture would make an empty video: let it run while recording, then pause again.
  onStart: () => {
    if (renderer.paused) {
      resumedForRecording = true;
      playback.toggle();
    }
  },
  onEnd: () => {
    if (resumedForRecording && !renderer.paused) playback.toggle();
    resumedForRecording = false;
  },
});
if (!renderer.supported) for (const b of recordButtons) b.hidden = true;
disposers.push(recording.dispose);

for (const button of exportButtons) {
  disposers.push(
    bindButton(
      button,
      () => {
        if (lastResult !== "ok") {
          toast.show("Fix the red error first, then export.", { error: true });
          return;
        }
        const { glsl } = generateProgram(workspace);
        const html = buildStandaloneHtml(glsl);
        downloadBlob(new Blob([html], { type: "text/html;charset=utf-8" }), timestampName("html"));
        say("Page saved. Double-click the file to play it 🚀");
      },
      sayError("The page could not be exported.")
    ).dispose
  );
}

const projectStore = createProjectStore();
const promptDialog = createPromptDialog($("prompt-dialog"));
const projectsDialog = createProjectsDialog($("projects-dialog"), {
  store: projectStore,
  prompt: promptDialog,
  getState: () => editor.serialize(),
  // Opening a project is an ordinary load: it compiles through the same safe-boot path as everything else.
  onOpen: (project) => {
    const ok = loadState(project.state);
    if (ok) {
      lightspeed.play();
      pendingNote = `opened “${project.name}”`;
      compile(workspace);
    }
    return ok;
  },
  thumbnail: (example) => thumbnails.thumbnail(example),
  download: downloadBlob,
  say,
  confirmRaw: () => confirm(RAW_PROJECT_WARNING),
  onCurrentChange: (project) => {
    flags.set(FLAG_KEYS.currentProject, project?.id ?? null);
    document.title = project ? `${project.name} · Warp Drive` : "Warp Drive";
    const save = $("save-project");
    save.title = project
      ? `Save your blocks over “${project.name}”`
      : "Save your blocks as a project (asks for a name the first time)";
    $("projects").title = project
      ? `Projects. You are working on “${project.name}”`
      : "Save your work with a name, and open it again later";
  },
});
disposers.push(promptDialog.dispose, projectsDialog.dispose, toast.dispose);
disposers.push(
  bindButton($("projects"), () => projectsDialog.show()).dispose,
  bindButton($("save-project"), () => projectsDialog.save(), sayError("The project could not be saved.")).dispose
);

// --- sound: the microphone is only asked for after a click on the button on the picture ---

const mic = createMicrophone();
const audioInput = createAudioInput({ mic });
renderer.setAudioSource((t) => audioInput.read(t));
const micButton = createMicButton($("mic"), {
  mic,
  say: (message, isError) => toast.show(message, { error: isError }),
});
disposers.push(micButton.dispose);

// --- challenges ---

const challengeProgress = createChallengeProgress(flags, FLAG_KEYS.challenges, (id) =>
  challenges.some((c) => c.id === id)
);
const challengeBar = createChallengeBar($("challenge-bar"), {
  onRestart: () => challengeCtl.restart(),
  onQuit: () => challengeCtl.quit(),
  onNext: () => challengeCtl.next(),
  onOpenList: () => challengesDialog.show(),
});
const challengeCtl = createChallengeController({
  challenges,
  progress: challengeProgress,
  load: (workspace) => {
    const ok = loadState(workspace);
    if (ok) lightspeed.play();
    return ok;
  },
  getState: () => editor.serialize(),
  getGlsl: () => lastGlsl ?? "",
  bar: challengeBar,
  dialog: { refresh: () => challengesDialog.refresh() },
  say: (message, isError) => toast.show(message, { error: isError }),
});
/** What was open last time; read before the restore below, because loading detaches both. */
const lastSession = { challenge: challengeProgress.active(), project: flags.get(FLAG_KEYS.currentProject, null) };
/** Start a challenge; on a phone, switch to the blocks screen where the work happens. */
const startChallenge = (challenge) => {
  helpPanel.close();
  if (!challengeCtl.start(challenge.id)) return;
  if (phone?.matches) mobileNav.setView("blocks");
};
const challengesDialog = createChallengesDialog($("challenges-dialog"), {
  challenges,
  progress: challengeProgress,
  onStart: startChallenge,
});
disposers.push(
  challengeBar.dispose,
  challengesDialog.dispose,
  bindButton($("challenges"), () => challengesDialog.show()).dispose
);

// --- onboarding, help and first-run extras ---

const thumbnails = createThumbnails();
const phone = globalThis.matchMedia?.("(max-width: 700px)");

const checklist = createChecklist($("checklist"), { items: checklistItems, flags, key: FLAG_KEYS.checklist });
const hints = createHintStrip($("hint-strip"), flags, FLAG_KEYS.hintsSeen);
const idle = createIdleControls($("canvas-wrap"));
const mobileNav = createMobileNav({
  tabs: $("tabbar"),
  more: $("more"),
  topbar: $("topbar"),
  onView: (view) => codePanel.setOpen(view === "code"),
});
createTopbarCollapse({
  topbar: $("topbar"),
  toolbar: /** @type {HTMLElement} */ (document.querySelector("#topbar .toolbar")),
  overflow: $("toolbar-overflow"),
  examples: $("examples").closest("label"),
  phoneQuery: phone,
  onLevel: () => mobileNav.closeMenu(),
});

const welcome = createWelcomeDialog($("welcome-dialog"), {
  cards: () =>
    welcomeExamples
      .map((id) => examples.find((e) => e.id === id))
      .filter(Boolean)
      .map((example) => ({ id: example.id, name: example.name, blurb: exampleBlurbs[example.id] ?? "", example })),
  thumbnail: (example) => thumbnails.thumbnail(example),
  onPick: (example) => {
    helpPanel.close();
    loadExample(example);
    tickMouse(example);
  },
  onClose: () => {
    flags.set(FLAG_KEYS.welcomed, true);
    hints.show();
  },
});

function addRecipe(recipe) {
  const { attached } = insertRecipe(workspace, recipe);
  pendingNote = attached
    ? `added “${recipe.title}” to Final color (Undo takes it out)`
    : `added “${recipe.title}” to the middle of your workspace: drag it where you want (Undo takes it out)`;
  compile(workspace);
  if (phone?.matches) {
    helpPanel.close();
    mobileNav.setView("blocks");
  }
}

const helpPanel = createHelpPanel($("help-panel"), {
  byCategory: helpByCategory(modules),
  recipes,
  onAddRecipe: addRecipe,
  onWelcome: () => welcome.show(),
  onExplainChange: (on) => flags.set(FLAG_KEYS.explain, on),
  challenges,
  challengeProgress,
  onStartChallenge: startChallenge,
});
helpPanel.setExplain(flags.get(FLAG_KEYS.explain, false) === true);
const explainOptions = { isOn: () => helpPanel.explain, onBlock: helpPanel.showBlock };
let explain = attachExplain(workspace, explainOptions);

// Tick the checklist from what the user does in the editor (UI events and Randomize are ignored).
const onWorkspaceEvent = (event) => {
  if (event.type === "finished_loading") {
    loading = false;
    return;
  }
  if (loading) return;
  const ids = idsForEvent(event, (id) => workspace.getBlockById(id));
  for (const id of ids) checklist.complete(id);
  if (ids.length) hints.dismiss();
};
workspace.addChangeListener(onWorkspaceEvent);

// The editor is re-created when the window crosses the phone breakpoint (toolbox moves). Point everything
// that listens to the editor at the new one; the carried-over blocks are a load, not the user's work.
disposers.push(
  editor.onReinject((fresh) => {
    loading = true;
    workspace = fresh;
    workspace.addChangeListener(onWorkspaceEvent);
    explain.dispose();
    explain = attachExplain(workspace, explainOptions);
  })
);

disposers.push(
  thumbnails.dispose,
  checklist.dispose,
  hints.dispose,
  idle.dispose,
  mobileNav.dispose,
  welcome.dispose,
  lightspeed.dispose,
  helpPanel.dispose,
  () => explain.dispose(),
  () => workspace.removeChangeListener(onWorkspaceEvent),
  bindButton($("help-toggle"), helpPanel.toggle).dispose
);

refreshRecoveryMenu();
await restoreInitialWorkspace();
if (!flags.get(FLAG_KEYS.welcomed, false)) welcome.show();
else hints.show();

// Release GPU/DOM resources when Vite hot-reloads this module.
import.meta.hot?.dispose(() => disposers.forEach((dispose) => dispose()));
