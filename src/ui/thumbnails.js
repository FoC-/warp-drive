import * as Blockly from "blockly/core";
import vertexSource from "../glsl/fullscreen.vert";
import { buildFragmentSource } from "../glsl/template.js";
import { createProgram } from "../renderer/program.js";
import { centreUntouched, createMouseState } from "../renderer/mouse.js";
import { generateGlsl } from "../blockly/generator.js";

/** The moment of each example that is photographed (seconds into the animation). */
export const THUMBNAIL_TIME = 2;
const WIDTH = 240;
const HEIGHT = 135;

/** GLSL for an example, built headless (no editor needed). @param {{ workspace: object }} example */
export function glslForExample(example) {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(example.workspace, ws);
    return generateGlsl(ws);
  } finally {
    ws.dispose();
  }
}

/**
 * Renders tiny preview pictures of examples on a throw-away offscreen canvas, one frame at
 * t = THUMBNAIL_TIME. Results are cached in memory as data URLs. If WebGL is missing or a shader
 * fails, `thumbnail()` resolves to `null` and the caller shows a gradient instead. Never throws.
 *
 * @param {{ createCanvas?: () => HTMLCanvasElement, toGlsl?: (example: any) => string }} [options]
 * @returns {{ thumbnail: (example: { id: string, workspace: object }) => Promise<string | null>, dispose: () => void }}
 */
export function createThumbnails({
  createCanvas = () => document.createElement("canvas"),
  toGlsl = glslForExample,
} = {}) {
  /** @type {Map<string, Promise<string | null>>} */
  const cache = new Map();
  /** @type {WebGL2RenderingContext | null | undefined} */
  let gl;
  let canvas;
  let queue = Promise.resolve();

  function context() {
    if (gl !== undefined) return gl;
    try {
      canvas = createCanvas();
      canvas.width = WIDTH;
      canvas.height = HEIGHT;
      gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false });
    } catch {
      gl = null;
    }
    return gl ?? null;
  }

  function draw(example) {
    const g = context();
    if (!g) return null;
    const program = createProgram(g, vertexSource, buildFragmentSource(toGlsl(example)));
    if (!program.ok) return null;
    try {
      const vao = g.createVertexArray();
      g.bindVertexArray(vao);
      g.viewport(0, 0, WIDTH, HEIGHT);
      g.useProgram(program.program);
      const at = (name) => g.getUniformLocation(program.program, name);
      const mouse = createMouseState();
      centreUntouched(mouse, WIDTH, HEIGHT);
      g.uniform1f(at("iTime"), THUMBNAIL_TIME);
      g.uniform3f(at("iResolution"), WIDTH, HEIGHT, 1);
      g.uniform4f(at("iMouse"), mouse.x, mouse.y, mouse.z, mouse.w);
      g.drawArrays(g.TRIANGLES, 0, 3);
      const url = canvas.toDataURL("image/png");
      g.deleteVertexArray(vao);
      return url;
    } finally {
      g.deleteProgram(program.program);
    }
  }

  return {
    thumbnail(example) {
      let result = cache.get(example.id);
      if (!result) {
        // One at a time, with a breath between so the page stays responsive.
        result = queue.then(
          () =>
            new Promise((resolve) =>
              setTimeout(() => {
                try {
                  resolve(draw(example));
                } catch (err) {
                  console.warn("Thumbnail failed:", err);
                  resolve(null);
                }
              }, 0)
            )
        );
        queue = result.then(
          () => {},
          () => {}
        );
        cache.set(example.id, result);
      }
      return result;
    },
    dispose() {
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      gl = null;
      cache.clear();
    },
  };
}
