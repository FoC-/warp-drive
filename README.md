# Warp Drive

A toy that crosses [Blockly](https://developers.google.com/blockly) (visual blocks) with
[Shadertoy](https://www.shadertoy.com) (GPU shaders). Snap blocks together on the left, watch a
WebGL2 shader run live on the right. Made for playing around with kids.

**Play it online:** <https://foc-.github.io/warp-drive/> (live after the first deploy).

- Blocks compile to GLSL on every change (about 150 ms after you stop editing).
- Compile errors show under the canvas, and the last working picture keeps running.
- Your work is autosaved in the browser; **Share** copies a link that contains the whole program.
- **Code** shows the generated GLSL (with a Copy button) so you can paste it into Shadertoy.
- **Advanced** blocks let you paste raw GLSL when blocks are not enough.

## Run it

Requires Node.js 22.12+ and a browser with WebGL2 (see [Browser support](#browser-support-and-safety)).

```sh
npm install
npm start          # dev server with hot reload (http://localhost:5173)
npm test           # unit tests (vitest)
npm run build      # production build into dist/
npm run preview    # serve the production build
npm run lint       # eslint
npm run format     # prettier --write (format:check to only verify)
```

## Privacy

Warp Drive runs entirely in your browser. There is no server behind it, no account, no analytics and no tracking.

- Your work and projects are saved in this browser's `localStorage` (see [the keys](#browser-support-and-safety)).
- The microphone is used only after you press **Turn on microphone**; sound is analysed on your device and never recorded or sent.
- The page loads its code, fonts, icons and sounds from the site it is served from, and sends nothing to other sites.
  Links you click (such as the credit link in an exported page) open as normal links.
- A share link holds the program in the part after `#`, which browsers do not send to the server.

The host of the site (for the online copy, GitHub Pages) receives ordinary web requests, including your IP address, under
its own privacy policy.

## Deploying

`.github/workflows/pages.yml` lints, checks formatting, tests, builds and publishes `dist/` to GitHub Pages on every push
to `master`, and can be started by hand (**Actions → Deploy to GitHub Pages → Run workflow**).

One-time setup in the GitHub repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

The build uses relative URLs (`base: "./"`), so it also works in a fork under another name or on any static host.
To try it locally, run `npm run build && npm run preview`.

## Using it

| Control           | What it does                                                                      |
| ----------------- | --------------------------------------------------------------------------------- |
| Examples          | Load a ready-made program (replaces your blocks).                                 |
| Randomize         | Tweak numbers, colors and operators of the current program. Undo brings it back.  |
| Undo / Redo       | Step through edits (Ctrl+Z / Ctrl+Y also work).                                   |
| Tidy              | Line the loose block stacks up neatly.                                            |
| Share             | Copy a link with the program in the URL hash. Opening it loads the program.       |
| New / Reset       | Remove all blocks / go back to the starter example.                               |
| Code              | Show or hide the generated GLSL.                                                  |
| Pause, Fullscreen | Over the canvas. The animation also pauses while the tab is hidden.               |
| Quality           | Over the canvas. Cycles the picture sharpness 1x / 0.75x / 0.5x (saved).          |
| Photo 📷          | Over the canvas. Downloads the current frame as `warp-drive-YYYYMMDD-HHMMSS.png`. |
| Record ⏺          | Over the canvas. 3-2-1, then up to 10 s of WebM video; press again to stop.       |
| Projects          | Named saves in this browser: open, rename, copy, delete, download/import `.json`. |
| Export page       | One self-contained `.html` file with your shader that runs offline.               |

Click a number to get a slider, click a color swatch to pick any color. Move the pointer over the canvas
to move `mouse`; holding the button down makes `mouse pressed` 1. A program needs a **final color** block (or a **raw shader** block); with neither, a
default gradient is shown. Extra final blocks show a warning because only the first is used.

### Help, onboarding and recipes

- First visit: a **Welcome, pilot!** dialog offers starter programs (reopen it from Help). A small **First flight** checklist tracks your first steps.
- **Help (?)** opens a drawer: Start here, Blocks (what each block does, with "goes with" chips), Shader words, **Recipes** (small block groups you can add to your workspace) and **Challenges**.
- **Explain mode** (in the drawer): click any block, in the workspace or the toolbox, to see its help card. Hovering a block also shows a tooltip.
- All wording lives in `src/help/content.js`; recipes are JSON files in `src/recipes/` (fragments, never a second Final color); block colours live in `src/blockly/theme.js`.

### Photos, videos, exported pages and projects

- **Photo** draws one frame and reads it in the same task, so it is never blank. The PNG has the size of the drawing buffer (so it follows **Quality** and the device pixel ratio, capped at 2x).
- **Record** uses `canvas.captureStream` + `MediaRecorder` (WebM VP9 → VP8 → WebM → MP4, whichever the browser supports). If the browser cannot record, the button is hidden (Help says why); with Data Saver on it is disabled. A paused picture is resumed while recording. The recording is dropped if the tab is hidden or the page is closed.
- **Export page** builds one `.html` with the shader, a small WebGL2 player (`src/export/standalone-runtime.js`, same mouse and size rules as the app, checked by a test), pause with Space or the button, and a friendly message when WebGL2 is missing. It makes no network requests; the only URL is the "Made with Warp Drive" link, which is just a link.
- **Projects** live in `localStorage` under `warp-drive:projects:v1` (`src/persistence/projects.js`): at most 50 projects, 200,000 characters each and about 2,000,000 in total; a full browser storage gives a friendly message. Thumbnails are drawn on demand (never for programs with raw GLSL). Opening a project is a normal load, so safe boot and autosave work as always; importing runs the same validation as share links, and a project with raw GLSL asks before it is kept or opened.
- On screens up to 700px wide the toolbox is a strip along the bottom. Crossing that width re-creates the editor with the other layout and carries the blocks, zoom and scroll over; the undo history does not survive that switch.

### Errors, challenges and sound

- **Errors point at blocks.** Blocks normally cannot make invalid GLSL, but a raw GLSL block can. When the graphics card refuses a program, the status strip says it in plain words ("Something in the block “depth” doesn't fit. Check its sockets."), the five most common error shapes are translated (unknown word, mixed types, wrong number of values, typo, name used twice), and the technical text is under **Details**. The block to blame gets a red pulsing outline, is selected and scrolled into view; it clears as soon as the program compiles. How: `generateProgram` returns a source map (`lineMap`: GLSL line → block id, plus `claims` for text typed inside raw blocks), `src/glsl/diagnose.js` parses and translates the error, `src/blockly/error-highlight.js` marks the block. A raw _shader_ block owns every line and keeps the user's own line numbers. To see it in the dev server, run `await __warp.loadBuggy("undeclared")` (or `"type"`, `"fixed"`) in the console; that helper does not exist in production builds.
- **Challenges** (🎯 in the top bar and phone menu, and a Help tab): nine missions as cards with stars, a goal, a hint behind a button and a progress tick. Starting one loads its blocks; the program is checked after every successful compile, and when the check passes there is a small confetti burst (still with reduced motion), the challenge is remembered in `localStorage` (`warp-drive:challenges:v1`) and **Next challenge** is offered. A challenge being played survives a reload.
- **Sound.** The Sensors blocks **sound loudness**, **bass**, **middle** and **treble** read `iAudio` (a vec4, 0..1 each), declared in the shader only when the program uses it. A **Turn on microphone** button appears on the picture only when a sound block is present. Nothing asks for the microphone until it is pressed; denied, missing or insecure-page cases get a friendly message. Sound is analysed on the device (Web Audio `AnalyserNode`), never recorded, stored or sent, and the microphone is released on the second press, when the tab is hidden and on `pagehide`. Without it, a pretend **demo beat** drives the blocks so the toy still moves. Exported pages carry the same demo beat and their own microphone button.
- **Save / Save as… / New.** The project you opened or saved last is the "current project" (shown in the window title and the Projects dialog). **Save** writes the blocks over it, **Save as…** makes a new one, and **New** (or loading an example, a challenge or a link) detaches it so a stray Save cannot overwrite it.

### Trails (frame feedback)

Four blocks in **Effects** let a program remember the previous frame: **trail** (`max(colour, old picture × fade)`, so anything bright
leaves a fading tail), **echo** (a trail that also zooms, turns and slides the old picture, for tunnels and spirals), **blur trail**
(a trail that softens as it fades) and **previous frame** (the old colour at a position, for your own tricks). Drop one under Final
color with something bright that moves inside it: your mouse, an orbit, a snake. Examples: Comet, Light painting, Orbit trails, Echo
tunnel, Rainbow snake, Sparkle fade. Changing the structure of the blocks wipes the old trail; dragging a slider does not.
How it works is under [Feedback](#feedback-trails).

### Keyboard shortcuts

Click the canvas (or Tab to it) and then:

| Key   | Action       |
| ----- | ------------ |
| Space | Play / pause |
| R     | Randomize    |
| F     | Fullscreen   |

They only work while the canvas has focus, so typing in the editor never triggers them. Ctrl+Z / Ctrl+Y undo and
redo inside the editor. Every button and input shows a focus ring when used from the keyboard, and with the
system setting "reduce motion" the page starts paused (press Play) and skips flashes and fades.

### Named values (keeping big programs readable)

Inside **final color** there is a `steps` stack. Put `set name to …` blocks there to compute
something once and name it; use `get name` anywhere below (the **Names** category lists a `get`
for every name you have set). Steps run top to bottom and a name takes the type of its value
(number, vec2, vec3, vec4), so a program reads like a short recipe. Names are not case sensitive
(`Big Ring` = `big_ring`). A `set` that is empty, badly named, repeated, or outside final color, and a
`get` of a name that is not set above it, show a warning on the block and fall back to a safe value
(`0.0`, or "skipped") so the GLSL is always valid.

## Browser support and safety

**Browser support.** Needs WebGL2: current Chrome, Edge, Firefox, and Safari 15+. Without WebGL2 the editor
still loads and the Code panel still shows the generated GLSL, but no picture is drawn and a message says so.
If the graphics card is reset (`webglcontextlost`) the picture pauses and comes back by itself. Touch works:
one finger moves/presses `mouse`, extra fingers are ignored. The drawing buffer is capped at 2 device pixels per
CSS pixel; the **Quality** button lowers it further, and it drops one step by itself if frames stay slow for
about 2 seconds.

**Raw GLSL can freeze your computer.** The **raw shader** block (Advanced) sends your text to the graphics
card exactly as typed. An endless loop (`while (true) {}`) or a very heavy shader can freeze the tab or even the
screen, and a normal reload would bring the same program back. Protections, none of which can stop a running
loop themselves:

- _Safe boot._ Before a restored, shared or edited program first runs, a "booting" flag is saved. After it has
  drawn 30 frames the flag is cleared. If the page starts and the flag is still there, the last program never
  got going: it is **not** run again, the starter example is loaded instead, a notice explains, and the program
  is kept under **Examples → Recovered program** (plus **Recovered: previous save** if an older autosave was
  replaced). Only the most recent recovery is kept. Opening it asks first.
- _Share links._ A link that contains raw GLSL asks for confirmation before running. Pasting a share link into
  an already open tab (the `hashchange` event) loads it the same way; this one can be undone.
- _Limits._ Loaded programs (links, autosave) are limited to 2000 blocks and a nesting depth of 64; links to
  200,000 characters and 2 MB of decoded data. Bigger input is rejected with a message.
- The one-line **GLSL vec3** block has `/* */` and `//` comments, `;`, braces and `#` removed, and falls back to
  black if parentheses do not match.

**Several tabs.** If another tab saves, this tab stops autosaving (so it cannot silently erase that work) and
shows a notice: reload to use the other version, or press "Keep saving here". Share/Undo still work.

**Share size.** A link holds the whole program (compressed): about 1 kB per 10 blocks. Links longer than about
8000 characters may be cut off by chat apps; the hard limit is 200,000 characters. If copying is blocked a small
dialog shows the link to copy by hand.

**What is stored (localStorage).**

| Key                             | Content                                                      |
| ------------------------------- | ------------------------------------------------------------ |
| `warp-drive:workspace:v1`       | Autosave of your blocks.                                     |
| `warp-drive:booting:v1`         | Present while a new program has not yet proven it can draw.  |
| `warp-drive:recovery:v1`        | The program that failed to start (and the save it replaced). |
| `warp-drive:quality:v1`         | Render scale (1, 0.75 or 0.5).                               |
| `warp-drive:challenges:v1`      | Finished challenges and the one being played.                |
| `warp-drive:current-project:v1` | The project you are working on (for Save).                   |

**Reset.** Stuck on something? Open the browser console and run `localStorage.clear()` (or delete just the keys
above in DevTools → Application → Local Storage), then reload. The **Reset** button only restores the starter
example; the page also recovers on its own after a freeze.

## How it works

```
Blockly workspace ──► generateGlsl() ──► template ──► Renderer ──► WebGL2 canvas
   (src/blockly)       (src/blocks +     (src/glsl)   (src/renderer)
                        src/glsl/codegen)
```

1. Every block type is defined in a **block module** (`src/blocks/*.js`): Blockly JSON definitions,
   generator functions and a toolbox category, all in one file.
2. Generators return `{ code, type }` where `type` is `Float`, `Vec2`, `Vec3` or `Vec4`. The codegen
   context (`src/glsl/codegen.js`) converts between types in one place (`coerce` in
   `src/glsl/types.js`), so a float plugged into a vec input just works.
3. `generateProgram(workspace)` returns `{ glsl, diagnostics }` (`generateGlsl` is the text only): `mainImage` code (plus small helper functions on demand).
   `buildFragmentSource` wraps it into a full `#version 300 es` shader with the Shadertoy uniforms
   `iTime`, `iResolution` and `iMouse`.
4. `Renderer.setFragmentSource` compiles it. On failure it returns `{ ok: false, error }` and keeps
   drawing the previous program. Error line numbers are mapped back to the user's code.

### Feedback (trails)

A program that reads `iPrev` (a `sampler2D`: the previous frame) takes a different path in the renderer; every other program draws
straight to the canvas exactly as before and allocates nothing extra.

- **Detection.** `usesFeedback(source)` in `src/glsl/template.js` is true when the GLSL mentions `iPrev`. A generator says so with
  `ctx.useUniform("iPrev")` (`generateProgram` returns `usesFeedback`); raw code is found by its text. The template declares `iPrev`,
  `iPrevBias` and `iTimeDelta` on the `out vec4 fragColor;` line, each only when mentioned (like `iAudio`), so line numbers stay put.
- **Renderer** (`src/renderer/feedback.js`, used by `renderer.js`). Each frame is drawn into one of two textures (the other is `iPrev`
  on texture unit 0), then the newest is copied to the canvas by a 1:1 blit. Textures are **RGBA16F** when `EXT_color_buffer_float` /
  `EXT_color_buffer_half_float` exist and the framebuffer is complete, so slow fades go all the way down. Otherwise **RGBA8**, and
  `iPrevBias` is 1/255: the trail blocks subtract one step per frame so a fade still reaches black instead of sticking on a residual
  (a limitation: the tail is a little shorter and slightly banded on such cards). Filtering is linear, wrapping clamp-to-edge.
- **`iTimeDelta`** is the seconds since the last frame, clamped to 0..0.1, so fades do not depend on the frame rate: blocks use
  `pow(fade, dt * 60)`. `fade` is limited to 0.995 so a trail can never stay forever (also after a Randomize).
- **When the buffers are created and cleared:** the first time, on any change of the canvas size (resize, Quality, device pixel ratio),
  when a recompile changes the program's structure (see below), and after a lost context. They are freed when the program stops
  using `iPrev`. **Paused frames never advance them**: painting again (mouse move, Photo, resize of nothing) only blits the newest
  frame; a frame is run only for a new program or new buffers, with `iTimeDelta` 0. (While paused, moving the mouse over a trails
  program therefore does not change the picture.)
- **Recompiles.** The old trail would leak into a different program, so it is cleared whenever the GLSL changes apart from its numbers
  (`sameShape`: all numbers are masked). A slider drag, or Randomize, keeps the trail; adding or removing a block wipes it. A failed
  compile keeps both the old program and its trail.
- **Safe boot, Photo, Record, quality, context loss** are unchanged: the canvas always shows the blitted picture, so `captureStream` and
  `toBlob` just work; Photo never advances a trail. `renderer.feedback` (`{ active, format, steps }`) is for debugging; in the dev
  server use `__warp.renderer.feedback`.
- **Thumbnails** (`src/ui/thumbnails.js`) warm a trails program up with 40 simulated frames at 1/60 s that end at the thumbnail time, with a
  mouse sweeping across with its button held (`warmupPlan`); other programs are drawn once.
- **Exported pages** contain the same ping-pong code, between the `feedback:begin` / `feedback:end` comments of
  `standalone-runtime.js`; `buildStandaloneHtml` cuts that part out of pages whose shader does not read `iPrev`. The page still makes no
  network requests; tests drive the exported player against a fake GL.

To add a block that uses the previous frame: write a `wd`-prefixed helper in `helpers.js` that reads `iPrev` (`wdPrev(p)` for a position in
uv units, `wdPrevHere()` for this pixel, `wdFadeStep(fade)` for the frame-rate-independent fade, and subtract `iPrevBias` after fading), list
its dependencies in `HELPER_DEPS`, and in the generator call `ctx.useUniform("iPrev")`, `ctx.useUniform("iPrevBias")`,
`ctx.useUniform("iTimeDelta")` and `ctx.useHelper(...)`. Nothing else is needed: the renderer, thumbnails and exported pages switch on by
themselves. The existing four are in `src/blocks/effects.js` and pinned in `src/blocks/trails.test.js`.

### Folder map

```
index.html                 markup only; loads src/main.js
src/main.js                wiring: renderer, editor, toolbar, startup/restore
src/styles.css             all styles (dark theme, responsive layout)
src/blocks/                block modules + registry (index.js); one file per toolbox category
  def.js                   shared helpers (blockDef layout helper), colors per type, module typedef
  inputs.js values.js names.js transforms.js warps.js shapes.js patterns.js math.js motion.js color.js effects.js output.js advanced.js
src/fields/                custom Blockly fields (slider number, colour picker, code text)
src/blockly/               Blockly glue: workspace.js, generator.js (also the source map), randomize.js, warnings.js, error-highlight.js
src/glsl/                  types.js (type system), names.js (named values), codegen.js, helpers.js (GLSL helper functions),
                           template.js (shader wrapper, error line mapping, iAudio / iPrev / iTimeDelta declarations), diagnose.js (error -> block + plain words), fullscreen.vert
src/audio/                 analysis.js (pure maths: bands, smoothing, demo beat), microphone.js (getUserMedia + analyser wrapper), audio-input.js
src/challenges/            one JSON file per challenge, check.js (declarative rules), progress.js, controller.js, index.js loader
src/dev/                   developer-only helpers (a deliberately broken program), loaded only by the dev server
src/renderer/              Renderer (WebGL2 loop, uniforms, context loss), NullRenderer (no WebGL2), program.js (compile/link),
                           feedback.js (trails: ping-pong targets, fade maths, warm-up plan),
                           mouse.js (iMouse + pointer tracking), quality.js (render scale), timing.js (frame clock, watchdogs)
src/examples/              one JSON file per example + index.js loader
src/persistence/           autosave (storage.js, autosave.js), safe boot (boot-guard.js), settings, URL sharing (share.js, codec.js), validation (validate.js), named projects (projects.js)
src/capture/               download helper, photo (snapshot.js), video recording (recorder.js)
src/export/                standalone page builder (standalone.js) and its in-page player (standalone-runtime.js, read as text)
src/ui/                    small DOM modules (also projects/prompt dialogs, record controls, toast): status bar, notice, code panel, playback, quality, share dialog, shortcuts, ...
src/util/                  debounce
```

Toolbox categories (in order): Sensors, Numbers, Memory, Bend space, Warps, Shapes, Patterns, Math, Motion, Paint, Effects, Launch, Lab. Keep each under about 16 blocks; split a category when it grows. Shapes are distances, **Effects** holds the blocks that paint them (fill, outline, glow), the colour-to-colour effects and the trail blocks (13 blocks), **Patterns** turn a position into a 0..1 number.

On screens up to 700px wide the toolbox becomes one scrolling row along the bottom (it switches live when the window crosses 700px; see `createWorkspace`).

Tests sit next to the code (`*.test.js`). Generators are tested on real headless Blockly workspaces.

## Extending

### Add a block

1. Pick the module in `src/blocks/` that fits (or create a new one, see below).
2. Add a definition to `definitions`. Prefer `blockDef({ type, title, rows, output, colour, tooltip })`
   from `def.js`: `rows` is a list of `[label, valueInput(name, type)]`. Use the `COLOUR` hue for the
   output type, e.g. `COLOUR.float`. (Plain Blockly JSON works too.)
3. Add a generator under the same block type in `generators`. Read inputs with
   `ctx.input(block, "NAME", { type, fallback })`; the fallback is used when nothing is connected.
   Return `typed(code, type)`. Always parenthesize operators and use `toGlslFloat` for numbers.
4. List the block in the module's `category.contents` (add shadow numbers with `shadowNumber` for
   friendly defaults).
5. Run `npm test`: the registry tests fail if a block has no generator, is missing from the toolbox,
   or declares a field Blockly cannot create.

**Layout.** `blockDef` lays a block out one of two ways: _inline_ (`title label [▢] label [▢]` on one
row) or _vertical_ (title on top, one `label [▢]` row per input). By default a block with two or more
value inputs is vertical and everything smaller is inline; force either with the `inline` option
(`inline: true` / `inline: false`), a one-word change per block. A row may carry a third element, the
label to use in the inline layout (`["x", valueInput("X"), "by x"]`).

To add a whole category: create `src/blocks/yourthing.js` exporting a block module
(`{ definitions, generators, category }`) and append it to `modules` in `src/blocks/index.js`.

### Add a helper or transform function

GLSL helpers live in `src/glsl/helpers.js` as named source snippets (prefix `wd`). In a generator call
`ctx.useHelper("wdName")`; it is emitted once, before `mainImage`, only if some block uses it, in declaration order. A helper that calls another helper lists it in `HELPER_DEPS` (`{ wdOuter: ["wdInner"] }`); dependencies are emitted first. Use
helpers instead of repeating a sub-expression, or when GLSL would be undefined for some inputs
(division by zero, `normalize(0)`, and so on). Transform blocks (`src/blocks/transforms.js`) take a
`vec2` and return a `vec2`; unconnected position inputs default to `uv`.

### Add a challenge

Drop `src/challenges/my-challenge.json` in the folder; it appears in the dialog and the Help tab by `order`:

```json
{
  "title": "Wake it up",
  "goal": "One sentence: what the player should achieve.",
  "hint": "A few words of help, shown only when asked.",
  "difficulty": 1,
  "order": 2,
  "workspace": { "blocks": { "languageVersion": 0, "blocks": [] } },
  "check": { "within": { "type": "shape_circle", "input": "R", "has": ["in_time", "motion_pulse"] } }
}
```

`workspace` is the starting program (a Blockly save, like an example). `check` is a JSON rule over the saved program
(see the top of `src/challenges/check.js` for `all`, `any`, `not`, `has`, `count`, `within`, `changed`, `glsl`;
`"shape_*"` matches by prefix). Only the program under the first Final color counts. Then add a known-good solution for
it to `src/challenges/challenges.test.js`: that test applies it to the start, and asserts that the check fails on the start
and passes on the solution.

### Add an audio-driven block

Sound blocks are rows of `SOUND_BLOCKS` in `src/blocks/inputs.js`: each is a type, a label and the `iAudio` channel it reads
(`x` loudness, `y` bass, `z` middle, `w` treble). Add a row, help text in `src/help/content.js` and the toolbox entry
is generated. A generator for a block that needs sound calls `ctx.useUniform("iAudio")`, which declares the uniform and
shows the microphone button. A new measurement (not a new use of the four channels) goes in `src/audio/analysis.js`
(tested with fake data, see `audio.test.js`) and in the `iAudio` upload in `Renderer`'s draw.

### Add an example

Build the program in the editor, then export it with
`Blockly.serialization.workspaces.save(workspace)` (or copy it from localStorage key
`warp-drive:workspace:v1`) and save it as `src/examples/my-example.json`:

```json
{ "name": "Shown in the menu", "order": 12, "workspace": { "blocks": { "languageVersion": 0, "blocks": [] } } }
```

That one file is all it takes. Set `"default": true` on exactly one example to make it the starter.

## Conventions

- Plain ES modules, no TypeScript, no globals. Small, focused modules with JSDoc on exported functions.
- Keep Blockly out of pure logic (type system, codegen, persistence, randomize) so it stays unit-testable.
- Generated GLSL must always compile for any block combination: promote types with `coerce`, guard
  divisions, and give every input a default.
- DOM code lives in `src/ui/`; each module takes its elements as arguments and returns `dispose()`.
- Format with Prettier (`npm run format`), lint with `npm run lint`, and keep `npm test` green.
- LF line endings (`.gitattributes`, `.editorconfig`).

## License

AGPL-3.0-only (see [LICENSE](LICENSE)).

Licences of the libraries and font shipped with the site: [third-party notices](public/third-party-notices.txt).
Where the shader techniques come from: [CREDITS.md](CREDITS.md).
