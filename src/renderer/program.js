/**
 * Low-level WebGL2 shader/program helpers. None of these throw on bad GLSL;
 * failures are returned as values and GPU objects are always cleaned up.
 */

/**
 * @typedef {{ ok: true, program: WebGLProgram } | { ok: false, error: string }} ProgramResult
 */

/**
 * Compile one shader stage.
 * @param {WebGL2RenderingContext} gl
 * @param {number} type gl.VERTEX_SHADER or gl.FRAGMENT_SHADER
 * @param {string} source
 * @returns {{ ok: true, shader: WebGLShader } | { ok: false, error: string }}
 */
function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return { ok: false, error: "Could not create shader object" };
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    return { ok: true, shader };
  }
  const error = gl.getShaderInfoLog(shader) || "Unknown shader compile error";
  gl.deleteShader(shader);
  return { ok: false, error };
}

/**
 * Compile and link a program. On failure every intermediate GL object is deleted.
 * @param {WebGL2RenderingContext} gl
 * @param {string} vertexSource
 * @param {string} fragmentSource
 * @returns {ProgramResult}
 */
export function createProgram(gl, vertexSource, fragmentSource) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  if (!vs.ok) return vs;
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!fs.ok) {
    gl.deleteShader(vs.shader);
    return fs;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs.shader);
    gl.deleteShader(fs.shader);
    return { ok: false, error: "Could not create program object" };
  }
  gl.attachShader(program, vs.shader);
  gl.attachShader(program, fs.shader);
  gl.linkProgram(program);
  // Shaders are no longer needed once linked (or failed to link).
  gl.deleteShader(vs.shader);
  gl.deleteShader(fs.shader);

  if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return { ok: true, program };
  }
  const error = gl.getProgramInfoLog(program) || "Unknown program link error";
  gl.deleteProgram(program);
  return { ok: false, error };
}
