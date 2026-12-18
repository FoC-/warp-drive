/**
 * Challenge checks: small declarative rules over the saved program (Blockly's serialized state) and the GLSL it
 * makes. Pure functions, no Blockly, so every rule is unit-testable. A check is JSON, for example:
 *
 *   { "all": [
 *       { "within": { "type": "shape_circle", "input": "R", "has": ["in_time", "motion_pulse"] } },
 *       { "changed": { "field": "VALUE", "min": 3 } }
 *   ] }
 *
 * Rules (a rule object has exactly one key):
 *  - `all: [rule]`, `any: [rule]`, `not: rule`
 *  - `has: type | [type]`                 some block has one of these types, anywhere
 *  - `count: { type, min }`               at least `min` blocks of that type
 *  - `within: { type, input?, has }`      some block of `type` has, in its `input` (or any input), a block of a
 *                                          type in `has` at any depth
 *  - `changed: { field, min?, type? }`    at least `min` (default 1) values of that field differ from the start
 *                                          program (same place in the block tree, same block type)
 *  - `glsl: "regex"`                      the generated GLSL matches (flags `s` and `m` are not set)
 *
 * Wherever a block type is expected, `"shape_*"` matches every type with that prefix, and a list matches any.
 */

/**
 * @typedef {object} CheckContext
 * @property {object} state serialized workspace (`Blockly.serialization.workspaces.save`)
 * @property {object} [start] the challenge's starting workspace (for `changed`)
 * @property {string} [glsl] the generated GLSL
 *
 * @typedef {object} Node a serialized block
 * @property {string} type
 * @property {Record<string, any>} [fields]
 * @property {Record<string, { block?: Node, shadow?: Node }>} [inputs]
 * @property {{ block?: Node }} [next]
 */

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/** @param {string | string[]} spec @param {string} type */
export function matchesType(spec, type) {
  const list = Array.isArray(spec) ? spec : [spec];
  return list.some((s) => (s.endsWith("*") ? type.startsWith(s.slice(0, -1)) : s === type));
}

/** Blocks that can be the program (the first one is used, like the generator does). */
const PROGRAM_ROOTS = ["out_final", "raw_glsl_shader"];

/**
 * The program: its first "final color" (or raw shader) block. Loose blocks lying around are not part of the
 * picture, so they never count toward a challenge.
 * @param {any} state
 * @returns {Node[]}
 */
const roots = (state) => {
  const top = Array.isArray(state?.blocks?.blocks) ? state.blocks.blocks.filter(isObject) : [];
  const root = top.find((b) => PROGRAM_ROOTS.includes(b.type));
  return root ? [root] : [];
};

/** The block actually plugged into an input (a real block hides its shadow). @param {Node} block @param {string} name */
const plugged = (block, name) => {
  const input = block.inputs?.[name];
  return input?.block ?? input?.shadow ?? null;
};

/**
 * Every block in a stack (the block and its `next` chain) with everything plugged into them, depth first.
 * Iterative, so a hostile deeply nested program cannot overflow the stack.
 * @param {Node | null | undefined} first
 * @returns {Node[]}
 */
export function walk(first) {
  const out = [];
  const todo = first ? [first] : [];
  while (todo.length) {
    const block = /** @type {Node} */ (todo.pop());
    if (!isObject(block)) continue;
    out.push(block);
    if (block.next?.block) todo.push(block.next.block);
    for (const input of Object.values(block.inputs ?? {})) {
      const child = input?.block ?? input?.shadow;
      if (child) todo.push(child);
    }
  }
  return out;
}

/** All blocks of a workspace state. @param {any} state */
const allBlocks = (state) => roots(state).flatMap((r) => walk(r));

/** The blocks inside one input of `block` (or inside all of its inputs). */
function inside(block, input) {
  const names = input ? [input] : Object.keys(block.inputs ?? {});
  return names.flatMap((name) => walk(plugged(block, name)));
}

/**
 * Field values by place: "0/COLOR.A.D~next…" style paths so the same spot can be compared between two programs.
 * @param {any} state
 * @param {string} field
 * @returns {Map<string, { type: string, value: unknown }>}
 */
export function fieldsByPath(state, field) {
  const map = new Map();
  const todo = roots(state).map((block, i) => ({ block, path: String(i) }));
  while (todo.length) {
    const { block, path } = /** @type {{ block: Node, path: string }} */ (todo.pop());
    if (!isObject(block)) continue;
    if (block.fields && field in block.fields)
      map.set(`${path}:${field}`, { type: block.type, value: block.fields[field] });
    if (block.next?.block) todo.push({ block: block.next.block, path: `${path}>` });
    for (const [name, input] of Object.entries(block.inputs ?? {})) {
      const child = input?.block ?? input?.shadow;
      if (child) todo.push({ block: child, path: `${path}/${name}` });
    }
  }
  return map;
}

const same = (a, b) => (typeof a === "string" && typeof b === "string" ? a.toLowerCase() === b.toLowerCase() : a === b);

/** @type {Record<string, (arg: any, ctx: CheckContext) => boolean>} */
const RULES = {
  all: (rules, ctx) => Array.isArray(rules) && rules.every((r) => evaluateCheck(r, ctx)),
  any: (rules, ctx) => Array.isArray(rules) && rules.some((r) => evaluateCheck(r, ctx)),
  not: (rule, ctx) => !evaluateCheck(rule, ctx),
  has: (spec, ctx) => allBlocks(ctx.state).some((b) => matchesType(spec, b.type)),
  count: ({ type, min = 1 }, ctx) => allBlocks(ctx.state).filter((b) => matchesType(type, b.type)).length >= min,
  within: ({ type, input, has }, ctx) =>
    allBlocks(ctx.state)
      .filter((b) => matchesType(type, b.type))
      .some((b) => inside(b, input).some((d) => matchesType(has, d.type))),
  changed: ({ field, min = 1, type }, ctx) => {
    const before = fieldsByPath(ctx.start, field);
    let changed = 0;
    for (const [path, now] of fieldsByPath(ctx.state, field)) {
      const was = before.get(path);
      if (!was || was.type !== now.type || (type && !matchesType(type, now.type))) continue;
      if (!same(was.value, now.value)) changed++;
    }
    return changed >= min;
  },
  glsl: (pattern, ctx) => {
    try {
      return new RegExp(pattern).test(ctx.glsl ?? "");
    } catch {
      return false;
    }
  },
};

/**
 * Does the program satisfy a check? Unknown or malformed rules count as "not yet" (never throws).
 * @param {object | undefined} check
 * @param {CheckContext} ctx
 * @returns {boolean}
 */
export function evaluateCheck(check, ctx) {
  if (!isObject(check)) return false;
  const keys = Object.keys(check);
  if (keys.length !== 1 || !(keys[0] in RULES)) return false;
  try {
    return RULES[keys[0]](check[keys[0]], ctx);
  } catch {
    return false;
  }
}

/** Rule names this module understands (for validating challenge files). */
export const RULE_NAMES = Object.keys(RULES);

/**
 * Collect problems with a check's shape (unknown rule names, wrong argument types), for tests.
 * @param {any} check
 * @param {string} [path]
 * @returns {string[]}
 */
export function validateCheck(check, path = "check") {
  if (!isObject(check)) return [`${path}: not an object`];
  const keys = Object.keys(check);
  if (keys.length !== 1) return [`${path}: needs exactly one rule, has ${keys.length}`];
  const [name] = keys;
  const arg = check[name];
  if (!RULE_NAMES.includes(name)) return [`${path}: unknown rule "${name}"`];
  if (name === "all" || name === "any") {
    return Array.isArray(arg) && arg.length
      ? arg.flatMap((r, i) => validateCheck(r, `${path}.${name}[${i}]`))
      : [`${path}: ${name} needs a list`];
  }
  if (name === "not") return validateCheck(arg, `${path}.not`);
  if (name === "has") return typeof arg === "string" || Array.isArray(arg) ? [] : [`${path}: has needs a type or list`];
  if (name === "glsl") return typeof arg === "string" ? [] : [`${path}: glsl needs a pattern`];
  if (name === "count") return isObject(arg) && arg.type ? [] : [`${path}: count needs { type, min }`];
  if (name === "within") return isObject(arg) && arg.type && arg.has ? [] : [`${path}: within needs { type, has }`];
  if (name === "changed")
    return isObject(arg) && typeof arg.field === "string" ? [] : [`${path}: changed needs { field }`];
  return [];
}
