import { glslName } from "./types.js";

/** Prefix for every generated identifier, so user names can never clash with GLSL keywords or built-ins. */
export const NAME_PREFIX = "wd_";

/**
 * Turn what the user typed into a lookup key: lower case, spaces and dashes
 * become `_`, anything else that is not a letter or digit is dropped.
 * `"Big Ring!"` -> `"big_ring"`. Returns `""` when nothing usable is left.
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeName(raw) {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_") // GLSL reserves double underscores
    .replace(/^_|_$/g, "");
}

/** @typedef {{ ident: string, type: string }} NamedValue */

/**
 * The named values defined so far while generating one program. Names are
 * defined in order (top to bottom), so using a name before it is set is an
 * error that callers report instead of emitting invalid GLSL.
 */
export class NameScope {
  /** @type {Map<string, NamedValue>} */ #values = new Map();

  /**
   * Define a name.
   * @param {string} raw Name as typed
   * @param {string} type Value type id
   * @returns {{ ok: true, ident: string, declaration: (code: string) => string } | { ok: false, reason: "invalid" | "duplicate" }}
   */
  define(raw, type) {
    const key = normalizeName(raw);
    if (!key) return { ok: false, reason: "invalid" };
    if (this.#values.has(key)) return { ok: false, reason: "duplicate" };
    const ident = NAME_PREFIX + key;
    this.#values.set(key, { ident, type });
    return { ok: true, ident, declaration: (code) => `${glslName(type)} ${ident} = ${code};` };
  }

  /**
   * @param {string} raw Name as typed
   * @returns {NamedValue | undefined}
   */
  lookup(raw) {
    return this.#values.get(normalizeName(raw));
  }
}
