import { vi } from "vitest";

/**
 * Test support (not a test): a WebGL2 stand-in that records what feedback does to textures and framebuffers.
 * @param {{ float?: boolean, completeFloat?: boolean }} [options] float: EXT_color_buffer_float exists;
 *   completeFloat: a framebuffer with a float texture is complete
 */
export function fakeGl({ float = true, completeFloat = true } = {}) {
  let ids = 0;
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    TRIANGLES: 5,
    FRAMEBUFFER: 6,
    FRAMEBUFFER_COMPLETE: 7,
    TEXTURE_2D: 8,
    RGBA16F: 9,
    RGBA8: 10,
    HALF_FLOAT: 11,
    UNSIGNED_BYTE: 12,
    RGBA: 13,
    COLOR_ATTACHMENT0: 14,
    TEXTURE0: 15,
    COLOR_BUFFER_BIT: 16,
    TEXTURE_MIN_FILTER: 1,
    TEXTURE_MAG_FILTER: 2,
    TEXTURE_WRAP_S: 3,
    TEXTURE_WRAP_T: 4,
    LINEAR: 5,
    CLAMP_TO_EDGE: 6,
    log: [],
    formats: [],
    boundFbo: null,
    failCompile: false,
    nullUniforms: [],
    getExtension: vi.fn((name) => (float && name === "EXT_color_buffer_float" ? {} : null)),
    createTexture: vi.fn(() => ({ tex: ++ids })),
    deleteTexture: vi.fn(),
    bindTexture: vi.fn((_t, tex) => (gl.boundTex = tex)),
    activeTexture: vi.fn(),
    texImage2D: vi.fn((...a) => gl.formats.push(a[2] === gl.RGBA16F ? "rgba16f" : "rgba8")),
    texParameteri: vi.fn(),
    createFramebuffer: vi.fn(() => ({ fbo: ++ids })),
    deleteFramebuffer: vi.fn(),
    bindFramebuffer: vi.fn((_t, fbo) => (gl.boundFbo = fbo)),
    framebufferTexture2D: vi.fn((_t, _a, _tt, tex) => (gl.boundFbo.tex = tex)),
    checkFramebufferStatus: vi.fn(() =>
      gl.formats.at(-1) === "rgba16f" && !completeFloat ? 0 : gl.FRAMEBUFFER_COMPLETE
    ),
    clearColor: vi.fn(),
    clear: vi.fn(() => gl.log.push(["clear", gl.boundFbo?.fbo])),
    createVertexArray: vi.fn(() => ({})),
    bindVertexArray: vi.fn(),
    deleteVertexArray: vi.fn(),
    createShader: vi.fn(() => ({})),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => !gl.failCompile),
    getShaderInfoLog: vi.fn(() => ""),
    deleteShader: vi.fn(),
    createProgram: vi.fn(() => ({ p: ++ids })),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    getProgramInfoLog: vi.fn(() => ""),
    deleteProgram: vi.fn(),
    getUniformLocation: vi.fn((_p, name) => (gl.nullUniforms.includes(name) ? null : { name })),
    viewport: vi.fn(),
    useProgram: vi.fn((p) => (gl.program = p)),
    uniform1f: vi.fn(),
    uniform1i: vi.fn(),
    uniform3f: vi.fn(),
    uniform4f: vi.fn(),
    drawArrays: vi.fn(() =>
      gl.log.push(["draw", gl.program?.p, gl.boundFbo ? gl.boundFbo.fbo : "screen", gl.boundTex?.tex])
    ),
    finish: vi.fn(),
  };
  return gl;
}
