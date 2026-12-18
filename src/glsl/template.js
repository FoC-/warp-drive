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
 *   `void mainImage(out vec4 fragColor, in vec2 fragCoord)` (plus any helpers).
 * @returns {string} Complete `#version 300 es` fragment shader source.
 */
export function buildFragmentSource(mainImageSource) {
  return `${HEADER}\n${mainImageSource.trim()}\n${FOOTER}`;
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
