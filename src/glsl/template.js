/**
 * Builds complete Shadertoy-style fragment shaders from user `mainImage` code.
 * Pure string logic: no WebGL access, so it is unit-testable.
 */

const HEADER = `#version 300 es
precision highp float;

uniform float iTime;
uniform vec3 iResolution;
uniform vec4 iMouse;
out vec4 fragColor;
`;

/**
 * Declared only when the program reads it (sound blocks, or raw code that mentions it). It goes on the same
 * line as `out vec4 fragColor;` so the line count of the header, and with it every error line number, never changes.
 */
const AUDIO_DECLARATION = " uniform vec4 iAudio; // loudness, bass, middle, treble (0..1)";
const READS_AUDIO = /\biAudio\b/;
const DECLARES_AUDIO = /\buniform\s+(?:\w+\s+)*vec4\s+iAudio\b/;

/**
 * Feedback uniforms, declared the same way (same line, so error line numbers never move), each only when the
 * program mentions it: `iPrev` (the previous frame; this is what turns on the renderer's feedback path),
 * `iPrevBias` (how much to subtract per frame so 8-bit trails still reach black) and `iTimeDelta`
 * (seconds since the last frame, clamped, so fades do not depend on the frame rate). These lines carry no
 * `//` comment, because the next declaration continues on the same line.
 */
const FEEDBACK_UNIFORMS = [
  { name: "iPrev", type: "sampler2D" },
  { name: "iPrevBias", type: "float" },
  { name: "iTimeDelta", type: "float" },
].map(({ name, type }) => ({
  name,
  line: ` uniform ${type} ${name};`,
  reads: new RegExp(`\\b${name}\\b`),
  declares: new RegExp(`\\buniform\\s+(?:\\w+\\s+)*${type}\\s+${name}\\b`),
}));

/**
 * Does this program read the previous frame (`iPrev`)? Then it needs the renderer's feedback path (a pair of
 * textures it draws into in turn). Works on `mainImage` code or on a complete fragment shader.
 * @param {string} source
 */
export function usesFeedback(source) {
  return FEEDBACK_UNIFORMS[0].reads.test(source);
}

const FOOTER = `
void main() {
  mainImage(fragColor, gl_FragCoord.xy);
}
`;

/**
 * Number of lines the template adds before user code. Subtract this from GLSL
 * error line numbers to map them back to the user's `mainImage` source.
 */
export const USER_CODE_LINE_OFFSET = HEADER.split("\n").length;

/**
 * Wrap Shadertoy-style code into a full WebGL2 fragment shader.
 *
 * @param {string} mainImageSource Code defining
 *   `void mainImage(out vec4 fragColor, in vec2 fragCoord)` (plus any helpers). It may read `iAudio`
 *   (vec4: loudness, bass, middle, treble); that uniform is declared for it when it does. The same goes for
 *   `iPrev` (sampler2D, the previous frame), `iPrevBias` and `iTimeDelta`.
 * @returns {string} Complete `#version 300 es` fragment shader source.
 */
export function buildFragmentSource(mainImageSource) {
  const source = mainImageSource.trim();
  const audio = READS_AUDIO.test(source) && !DECLARES_AUDIO.test(source);
  const extra =
    FEEDBACK_UNIFORMS.filter((u) => u.reads.test(source) && !u.declares.test(source))
      .map((u) => u.line)
      .join("") + (audio ? AUDIO_DECLARATION : ""); // audio last: its line ends in a comment
  const header = extra ? HEADER.replace("out vec4 fragColor;", `out vec4 fragColor;${extra}`) : HEADER;
  return `${header}\n${source}\n${FOOTER}`;
}

/**
 * Rewrite WebGL info-log line references (`ERROR: 0:12: ...`) so they point at the
 * line within the user's code (`ERROR: line 3: ...`) instead of the full template.
 * Lines inside the template header are left unchanged.
 *
 * @param {string} log Shader info log
 * @param {number} [offset] Lines the template adds before user code
 * @returns {string}
 */
export function mapErrorLines(log, offset = USER_CODE_LINE_OFFSET) {
  return log.replace(/\b(ERROR|WARNING): (\d+):(\d+):/g, (match, level, _source, line) => {
    const userLine = Number(line) - offset;
    return userLine >= 1 ? `${level}: line ${userLine}:` : match;
  });
}
