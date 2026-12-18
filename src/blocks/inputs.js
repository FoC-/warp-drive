import { FLOAT, VEC2 } from "../glsl/types.js";
import { categoryStyleOf, STYLE, typed } from "./def.js";

/** GLSL for the centered, aspect-corrected position. Also the default for unconnected position inputs. */
export const UV_CODE = "((fragCoord * 2.0 - iResolution.xy) / iResolution.y)";

/** Shader inputs: where the pixel is, time, mouse. @type {import("./def.js").BlockModule} */
export const inputs = {
  definitions: [
    {
      type: "in_uv",
      message0: "uv (centered)",
      output: VEC2,
      style: STYLE.inputs,
      tooltip: "Pixel position: (0,0) is the center, -1..1 on the short side",
    },
    {
      type: "in_pixel",
      message0: "pixel position",
      output: VEC2,
      style: STYLE.inputs,
      tooltip: "Raw pixel coordinates (fragCoord)",
    },
    {
      type: "in_time",
      message0: "time",
      output: FLOAT,
      style: STYLE.inputs,
      tooltip: "Seconds since the shader started",
    },
    {
      type: "in_resolution",
      message0: "screen size",
      output: VEC2,
      style: STYLE.inputs,
      tooltip: "Canvas size in pixels",
    },
    {
      type: "in_mouse",
      message0: "mouse (centered)",
      output: VEC2,
      style: STYLE.inputs,
      tooltip: "Mouse position while dragging, in the same units as uv",
    },
    {
      type: "in_mouse_down",
      message0: "mouse pressed (0 or 1)",
      output: FLOAT,
      style: STYLE.inputs,
      tooltip: "1 while the mouse button is held down on the canvas, otherwise 0",
    },
  ],
  generators: {
    in_uv: () => typed(UV_CODE, VEC2),
    in_pixel: () => typed("fragCoord", VEC2),
    in_time: () => typed("iTime", FLOAT),
    in_resolution: () => typed("iResolution.xy", VEC2),
    in_mouse: () => typed("((iMouse.xy * 2.0 - iResolution.xy) / iResolution.y)", VEC2),
    in_mouse_down: () => typed("float(iMouse.w > 0.0)", FLOAT),
  },
  category: {
    kind: "category",
    name: "Inputs",
    categorystyle: categoryStyleOf(STYLE.inputs),
    contents: ["in_uv", "in_time", "in_mouse", "in_mouse_down", "in_pixel", "in_resolution"].map((type) => ({
      kind: "block",
      type,
    })),
  },
};
