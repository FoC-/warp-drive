import { Renderer } from "./renderer.js";
import { NullRenderer } from "./null-renderer.js";

export { Renderer, NullRenderer };

/**
 * Create the real renderer, or a `NullRenderer` if this browser cannot run WebGL2.
 * @param {HTMLCanvasElement} canvas
 * @param {import("./renderer.js").RendererOptions} [options]
 * @returns {Renderer | NullRenderer}
 */
export function createRenderer(canvas, options) {
  try {
    return new Renderer(canvas, options);
  } catch (err) {
    console.warn("WebGL2 unavailable:", err);
    return new NullRenderer(err instanceof Error ? err.message : String(err));
  }
}
