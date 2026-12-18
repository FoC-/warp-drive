# Warp Drive

A toy that crosses [Blockly](https://developers.google.com/blockly) (visual blocks) with
[Shadertoy](https://www.shadertoy.com) (GPU shaders). Snap blocks together on the left, watch a
WebGL2 shader run live on the right. Made for playing around with kids.

- Blocks compile to GLSL on every change (about 150 ms after you stop editing).
- Compile errors show under the canvas, and the last working picture keeps running.
- Your work is autosaved in the browser; **Share** copies a link that contains the whole program.
- **Code** shows the generated GLSL (with a Copy button) so you can paste it into Shadertoy.
- **Advanced** blocks let you paste raw GLSL when blocks are not enough.

## Run it

Requires Node.js 20+ and a browser with WebGL2.

```sh
npm install
npm start          # dev server with hot reload (http://localhost:5173)
npm test           # unit tests (vitest)
npm run build      # production build into dist/
npm run preview    # serve the production build
npm run lint       # eslint
npm run format     # prettier --write (format:check to only verify)
```

## Using it

| Control           | What it does                                                                     |
| ----------------- | -------------------------------------------------------------------------------- |
| Examples          | Load a ready-made program (replaces your blocks).                                |
| Randomize         | Tweak numbers, colors and operators of the current program. Undo brings it back. |
| Undo / Redo       | Step through edits (Ctrl+Z / Ctrl+Y also work).                                  |
| Tidy              | Line the loose block stacks up neatly.                                           |
| Share             | Copy a link with the program in the URL hash. Opening it loads the program.      |
| New / Reset       | Remove all blocks / go back to the starter example.                              |
| Code              | Show or hide the generated GLSL.                                                 |
| Pause, Fullscreen | Over the canvas. The animation also pauses while the tab is hidden.              |

Click a number to get a slider, click a color swatch to pick any color. Move the pointer over the canvas
to move `mouse`; holding the button down makes `mouse pressed` 1. A program needs a **final color** block (or a **raw shader** block); with neither, a
default gradient is shown. Extra final blocks show a warning because only the first is used.

### Named values (keeping big programs readable)

Inside **final color** there is a `steps` stack. Put `set name to …` blocks there to compute
something once and name it; use `get name` anywhere below (the **Names** category lists a `get`
for every name you have set). Steps run top to bottom and a name takes the type of its value
(number, vec2, vec3, vec4), so a program reads like a short recipe. Names are not case sensitive
(`Big Ring` = `big_ring`). A `set` that is empty, badly named, repeated, or outside final color, and a
`get` of a name that is not set above it, show a warning on the block and fall back to a safe value
(`0.0`, or "skipped") so the GLSL is always valid.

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

### Folder map

```
index.html                 markup only; loads src/main.js
src/main.js                wiring: renderer, editor, toolbar, startup/restore
src/styles.css             all styles (dark theme, responsive layout)
src/blocks/                block modules + registry (index.js); one file per toolbox category
  def.js                   shared helpers (blockDef layout helper), colors per type, module typedef
  inputs.js values.js names.js math.js transforms.js shapes.js motion.js color.js output.js advanced.js
src/fields/                custom Blockly fields (slider number, colour picker, code text)
src/blockly/               Blockly glue: workspace.js, generator.js, randomize.js, warnings.js
src/glsl/                  types.js (type system), names.js (named values), codegen.js, helpers.js (GLSL helper functions),
                           template.js (shader wrapper, error line mapping), fullscreen.vert
src/renderer/              Renderer (WebGL2 loop, uniforms), program.js (compile/link), mouse.js
src/examples/              one JSON file per example + index.js loader
src/persistence/           autosave (storage.js), URL sharing (share.js, codec.js), validation
src/ui/                    small DOM modules: status bar, code panel, playback, fullscreen, ...
src/util/                  debounce
```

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
`ctx.useHelper("wdName")`; it is emitted once, before `mainImage`, only if some block uses it. Use
helpers instead of repeating a sub-expression, or when GLSL would be undefined for some inputs
(division by zero, `normalize(0)`, and so on). Transform blocks (`src/blocks/transforms.js`) take a
`vec2` and return a `vec2`; unconnected position inputs default to `uv`.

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

GPL-3.0-only.
