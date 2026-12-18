/**
 * GLSL value types used by blocks, and the single place that converts between them.
 * Pure string logic (no Blockly, no WebGL).
 */

/** Type ids. These double as Blockly connection-check names. */
export const FLOAT = "Float";
export const VEC2 = "Vec2";
export const VEC3 = "Vec3";
export const VEC4 = "Vec4";

/** All numeric types, in order of increasing width. */
export const NUMERIC = [FLOAT, VEC2, VEC3, VEC4];

const DIM = { [FLOAT]: 1, [VEC2]: 2, [VEC3]: 3, [VEC4]: 4 };
const GLSL_NAME = { [FLOAT]: "float", [VEC2]: "vec2", [VEC3]: "vec3", [VEC4]: "vec4" };
const COMPONENTS = "xyzw";

/** @param {string} type @returns {number} Number of components (1-4). */
export const dimOf = (type) => DIM[type];

/** @param {string} type @returns {string} GLSL type keyword, e.g. "vec3". */
export const glslName = (type) => GLSL_NAME[type];

/** @param {number} dim 1-4 @returns {string} Type id with that many components. */
export const typeOfDim = (dim) => NUMERIC[dim - 1];

/**
 * The widest of the given types (Float < Vec2 < Vec3 < Vec4).
 * @param {...string} types
 * @returns {string}
 */
export function widest(...types) {
  return typeOfDim(Math.max(1, ...types.map(dimOf)));
}

/**
 * Neutral value for an unconnected input of `type` (alpha is 1 for Vec4).
 * @param {string} type
 * @returns {string} GLSL expression
 */
export function defaultCode(type) {
  switch (type) {
    case VEC2:
      return "vec2(0.0)";
    case VEC3:
      return "vec3(0.0)";
    case VEC4:
      return "vec4(0.0, 0.0, 0.0, 1.0)";
    default:
      return "0.0";
  }
}

/**
 * Convert a GLSL expression from one numeric type to another; the result is
 * always valid GLSL. Floats are splatted (`vec3(x)`), narrowing drops trailing
 * components, widening pads with 0 (and 1 for alpha).
 *
 * @param {string} code GLSL expression of type `from`
 * @param {string} from
 * @param {string} to
 * @returns {string} GLSL expression of type `to`
 */
export function coerce(code, from, to) {
  if (from === to) return code;
  if (from === FLOAT) return `${glslName(to)}(${code})`;
  if (to === FLOAT) return `${code}.x`;
  if (dimOf(to) < dimOf(from)) return `${code}.${COMPONENTS.slice(0, dimOf(to))}`;
  // widening between vectors
  if (from === VEC2 && to === VEC3) return `vec3(${code}, 0.0)`;
  if (from === VEC2 && to === VEC4) return `vec4(${code}, 0.0, 1.0)`;
  return `vec4(${code}, 1.0)`; // VEC3 -> VEC4
}

/**
 * Blockly connection `check` list for an input that wants `type`. Floats are
 * always accepted too, because the generator promotes them.
 * @param {string} type
 * @returns {string[]}
 */
export function checksFor(type) {
  if (type === FLOAT) return [FLOAT];
  if (type === VEC4) return [VEC4, VEC3, FLOAT];
  return [type, FLOAT];
}

/**
 * Pick a component of a value (`x`..`w`). Floats yield themselves for any component.
 * @param {string} code
 * @param {string} type
 * @param {number} index 0-3
 * @returns {{ code: string, type: string }}
 */
export function component(code, type, index) {
  if (type === FLOAT) return { code, type: FLOAT };
  const src = widest(type, typeOfDim(index + 1));
  return { code: `${coerce(code, type, src)}.${COMPONENTS[index]}`, type: FLOAT };
}
