import { FLOAT, coerce, defaultCode, widest } from "./types.js";
import { HELPERS } from "./helpers.js";

/**
 * @typedef {{ code: string, type: string }} Typed A GLSL expression and its type id.
 * @typedef {{ type: string, getFieldValue: (name: string) => any,
 *   getInputTargetBlock: (name: string) => any }} BlockLike
 *   The small slice of Blockly's Block API that generators use. Plain objects
 *   with these members work too, which keeps generators testable without Blockly.
 * @typedef {(block: BlockLike, ctx: CodegenContext) => Typed} BlockGenerator
 */

/**
 * Per-generation state: resolves block inputs to typed expressions and
 * records which GLSL helper functions are needed.
 */
export class CodegenContext {
  /** @type {Record<string, BlockGenerator>} */ #generators;
  /** @type {Set<string>} */ #helpers = new Set();

  /** @param {Record<string, BlockGenerator>} generators block type -> generator */
  constructor(generators) {
    this.#generators = generators;
  }

  /** Mark a helper function (see helpers.js) as needed. @param {string} name */
  useHelper(name) {
    if (!(name in HELPERS)) throw new Error(`Unknown GLSL helper: ${name}`);
    this.#helpers.add(name);
  }

  /** @returns {string} Source of all helpers used so far (stable order). */
  helperSource() {
    return [...this.#helpers]
      .sort()
      .map((n) => HELPERS[n])
      .join("\n");
  }

  /**
   * Generate code for a block.
   * @param {BlockLike} block
   * @returns {Typed}
   */
  evalBlock(block) {
    const gen = this.#generators[block.type];
    if (!gen) return { code: defaultCode(FLOAT), type: FLOAT };
    return gen(block, this);
  }

  /**
   * Resolve one value input.
   * @param {BlockLike} block
   * @param {string} name Input name
   * @param {{ type?: string, fallback?: string }} [opts]
   *   `type`: convert the result to this type (float promotion etc.).
   *   `fallback`: GLSL expression of `type` used when the input is empty.
   * @returns {Typed}
   */
  input(block, name, { type, fallback } = {}) {
    const target = block.getInputTargetBlock(name);
    if (!target) {
      const t = type ?? FLOAT;
      return { code: fallback ?? defaultCode(t), type: t };
    }
    const value = this.evalBlock(target);
    if (!type) return value;
    return { code: coerce(value.code, value.type, type), type };
  }

  /**
   * Resolve several inputs and convert them all to the widest type among them
   * (for polymorphic blocks like +, mix, min).
   * @param {BlockLike} block
   * @param {string[]} names
   * @returns {{ codes: string[], type: string }}
   */
  unified(block, names) {
    const values = names.map((n) => this.input(block, n));
    const type = widest(...values.map((v) => v.type));
    return { codes: values.map((v) => coerce(v.code, v.type, type)), type };
  }
}
