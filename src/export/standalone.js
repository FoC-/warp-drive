import vertexSource from "../glsl/fullscreen.vert";
import runtimeSource from "./standalone-runtime.js?raw";
import { buildFragmentSource, usesFeedback } from "../glsl/template.js";

/** The trails part of the player, cut out of pages that never read the previous frame. */
const FEEDBACK_BLOCK = /[ \t]*\/\* feedback:begin \*\/[\s\S]*?\/\* feedback:end \*\/\n?/;

/** Where the credit link in every exported page points. */
export const CREDIT_URL = "https://github.com/FoC-/warp-drive";

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** JSON that is safe inside a <script> element (no `</script>`, no line-separator surprises). */
const scriptJson = (value) =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

const STYLE = `
  html, body { margin: 0; height: 100%; background: #05060f; overflow: hidden; }
  canvas { display: block; width: 100vw; height: 100vh; touch-action: none; outline: none; }
  #problem { position: fixed; inset: 0; display: grid; place-items: center; padding: 24px; box-sizing: border-box;
    text-align: center; color: #eef0ff; font: 18px/1.5 system-ui, sans-serif; background: #0b0d1a; }
  #problem[hidden] { display: none; }
  #pause, #credit { position: fixed; bottom: 12px; padding: 6px 12px; color: #eef0ff; font: 700 14px system-ui, sans-serif;
    background: rgba(11, 13, 26, 0.55); border: 1px solid rgba(238, 240, 255, 0.25); border-radius: 10px; opacity: 0.55;
    transition: opacity 0.2s; }
  #pause { right: 12px; cursor: pointer; }
  #mic { position: fixed; bottom: 12px; left: 50%; transform: translateX(-50%); padding: 6px 12px; color: #eef0ff;
    font: 700 14px system-ui, sans-serif; background: rgba(11, 13, 26, 0.55); border: 1px solid rgba(238, 240, 255, 0.25);
    border-radius: 10px; cursor: pointer; opacity: 0.75; }
  #mic[hidden] { display: none; }
  #mic:hover, #mic:focus-visible { opacity: 1; }
  #mic:focus-visible { outline: 2px solid #22e4ff; outline-offset: 2px; }
  #credit { left: 12px; text-decoration: none; font-weight: 600; font-size: 13px; }
  #pause:hover, #pause:focus-visible, #credit:hover, #credit:focus-visible { opacity: 1; }
  #pause:focus-visible, #credit:focus-visible { outline: 2px solid #22e4ff; outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { #pause, #credit { transition: none; } }
`;

/**
 * Build ONE self-contained HTML page that plays a shader: no network requests, no libraries, no fonts.
 * The shader comes from the same template (`buildFragmentSource`) and the same full-screen vertex shader
 * as the app, so the page draws exactly what the preview draws.
 *
 * Shaders that read `iPrev` (trail blocks) get the ping-pong player code too; all others get a page without it.
 *
 * @param {string} mainImageSource GLSL defining `mainImage` (plus helpers), as shown in the Code panel
 * @param {{ title?: string }} [options]
 * @returns {string} complete HTML document
 */
export function buildStandaloneHtml(mainImageSource, { title = "My Warp Drive shader" } = {}) {
  const audio = /\biAudio\b/.test(mainImageSource);
  const feedback = usesFeedback(mainImageSource);
  const runtime = feedback ? runtimeSource : runtimeSource.replace(FEEDBACK_BLOCK, "");
  const data = scriptJson({ vertex: vertexSource, fragment: buildFragmentSource(mainImageSource), audio, feedback });
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<canvas id="view" tabindex="0" aria-label="Animated shader. Space plays or pauses."></canvas>
<div id="problem" role="alert" hidden></div>
<button id="pause" type="button" aria-pressed="false" title="Pause (Space)">⏸ Pause</button>
<button id="mic" type="button" aria-pressed="false" hidden title="Use your microphone to move the picture. Your sound stays on this device and is never saved or recorded."><span>🎤 Turn on microphone (demo beat plays)</span></button>
<a id="credit" href="${CREDIT_URL}" target="_blank" rel="noopener noreferrer">Made with Warp Drive</a>
<script type="application/json" id="warp-data">${data}</script>
<script>
${runtime}
</script>
</body>
</html>
`;
}
