import { FLOAT, coerce, defaultCode, widest } from "./types.js";
import { HELPERS, HELPER_DEPS } from "./helpers.js";
import { NameScope } from "./names.js";

/**
 * @typedef {{ code: string, type: string, owners?: (string | null)[] }} Typed A GLSL expression and its type id.
 *   Statement-like roots may add `owners`: for each line of `code`, the id of the block that wrote it (source map).
 * @typedef {{ type: string, getFieldValue: (name: string) => any,
 *   getInputTargetBlock: (name: string) => any,
 *   getNextBlock?: () => any, id?: string }} BlockLike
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
  /** @type {Set<string>} ids of the blocks that were generated */ #visited = new Set();

  /** Named values defined so far (see names.js). */
  names = new NameScope();

  /** Problems found while generating, by block id (first one per block wins). @type {Map<string, string>} */
  diagnostics = new Map();

  /**
   * Pieces of GLSL a block wrote that came straight from the user (see `claim`), so a compile error that
   * mentions them can be traced back to that block.
   * @type {{ blockId: string, text: string }[]}
   */
  claims = [];

  /** Uniform-backed inputs used by the program (e.g. "iAudio"); the template declares only these. @type {Set<string>} */
  uniforms = new Set();

  /** @type {Record<string, string>} */ #helperSources;
  /** @type {Record<string, string[]>} */ #helperDeps;

  /**
   * @param {Record<string, BlockGenerator>} generators block type -> generator
   * @param {{ helpers?: Record<string, string>, deps?: Record<string, string[]> }} [options]
   *   Override the helper library (tests); defaults to helpers.js.
   */
  constructor(generators, { helpers = HELPERS, deps = HELPER_DEPS } = {}) {
    this.#generators = generators;
    this.#helperSources = helpers;
    this.#helperDeps = deps;
  }

  /** Mark a helper function (see helpers.js) as needed. @param {string} name */
  useHelper(name) {
    if (!(name in this.#helperSources)) throw new Error(`Unknown GLSL helper: ${name}`);
    this.#helpers.add(name);
  }

  /** Remember that the program reads a shader uniform such as `iAudio`. @param {string} name */
  useUniform(name) {
    this.uniforms.add(name);
  }

  /**
   * Say "this exact text in the GLSL was typed by the user in this block". Used for source maps: when the
   * graphics card complains about a line, the claimed text tells us which block's code is to blame.
   * @param {BlockLike} block
   * @param {string} text
   */
  claim(block, text) {
    if (block.id !== undefined && text) this.claims.push({ blockId: block.id, text });
  }

  /**
   * @returns {string} Source of all helpers used so far, plus what they depend on. Dependencies
   *   come first; otherwise the order of declaration in helpers.js (stable, never alphabetical).
   */
  helperSource() {
    const wanted = new Set();
    const add = (name, trail = []) => {
      if (wanted.has(name) || trail.includes(name)) return; // already added, or a cycle
      if (!(name in this.#helperSources)) throw new Error(`Unknown GLSL helper: ${name}`);
      for (const dep of this.#helperDeps[name] ?? []) add(dep, [...trail, name]);
      wanted.add(name);
    };
    for (const name of Object.keys(this.#helperSources)) if (this.#helpers.has(name)) add(name);
    return [...wanted].map((n) => this.#helperSources[n]).join("\n");
  }

  /**
   * Generate code for a block.
   * @param {BlockLike} block
   * @returns {Typed}
   */
  evalBlock(block) {
    if (block.id !== undefined) this.#visited.add(block.id);
    const gen = this.#generators[block.type];
    if (!gen) return { code: defaultCode(FLOAT), type: FLOAT };
    return gen(block, this);
  }

  /** Was this block part of the generated program? @param {BlockLike} block */
  visited(block) {
    return this.#visited.has(block.id);
  }

  /**
   * Attach a message to a block (shown as a warning in the editor).
   * @param {BlockLike} block
   * @param {string} message
   */
  warn(block, message) {
    if (block.id !== undefined && !this.diagnostics.has(block.id)) this.diagnostics.set(block.id, message);
  }

  /**
   * Generate the statement stack plugged into a statement input, in order.
   * @param {BlockLike} block
   * @param {string} name Statement input name
   * @returns {string[]} one code string per statement (empty ones are dropped)
   */
  statements(block, name) {
    return this.statementEntries(block, name).map((e) => e.code);
  }

  /**
   * Like `statements`, but each statement also says which block wrote it (for source maps).
   * @param {BlockLike} block
   * @param {string} name Statement input name
   * @returns {{ code: string, owner: string | undefined }[]}
   */
  statementEntries(block, name) {
    const entries = [];
    for (let s = block.getInputTargetBlock(name); s; s = s.getNextBlock?.()) {
      const { code } = this.evalBlock(s);
      if (code) entries.push({ code, owner: s.id });
    }
    return entries;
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
