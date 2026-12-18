import { FLOAT, VEC2 } from "../glsl/types.js";
import { COLOUR, typed } from "./def.js";

/** GLSL for the centered, aspect-corrected position. Also the default for unconnected position inputs. */
export const UV_CODE = "((fragCoord * 2.0 - iResolution.xy) / iResolution.y)";

/** Shader inputs: where the pixel is, time, mouse. @type {import("./def.js").BlockModule} */
export const inputs = {
  definitions: [
    {
      type: "in_uv",
      message0: "uv (centered)",
      output: VEC2,
      colour: COLOUR.vec2,
      tooltip: "Pixel position: (0,0) is the center, -1..1 on the short side",
    },
    {
      type: "in_pixel",
      message0: "pixel position",
      output: VEC2,
      colour: COLOUR.vec2,
      tooltip: "Raw pixel coordinates (fragCoord)",
    },
    {
      type: "in_time",
      message0: "time",
      output: FLOAT,
      colour: COLOUR.float,
      tooltip: "Seconds since the shader started",
    },
    {
      type: "in_resolution",
      message0: "screen size",
      output: VEC2,
      colour: COLOUR.vec2,
      tooltip: "Canvas size in pixels",
    },
    {
      type: "in_mouse",
      message0: "mouse (centered)",
      output: VEC2,
      colour: COLOUR.vec2,
      tooltip: "Mouse position while dragging, in the same units as uv",
    },
  ],
  generators: {
    in_uv: () => typed(UV_CODE, VEC2),
    in_pixel: () => typed("fragCoord", VEC2),
    in_time: () => typed("iTime", FLOAT),
    in_resolution: () => typed("iResolution.xy", VEC2),
    in_mouse: () => typed("((iMouse.xy * 2.0 - iResolution.xy) / iResolution.y)", VEC2),
  },
  category: {
    kind: "category",
    name: "Inputs",
    colour: String(COLOUR.vec2),
    contents: ["in_uv", "in_time", "in_mouse", "in_pixel", "in_resolution"].map((type) => ({
      kind: "block",
      type,
    })),
  },
};
