/**
 * DEVELOPER ONLY (loaded by `__warp.loadBuggy()` in the dev server, never in production): a program with a
 * deliberate GLSL mistake hidden in a raw-code block, nested several blocks deep, so the error-to-block
 * highlighting can be tried in a browser. Blocks themselves never produce invalid GLSL, so a raw block is the
 * only way to see it. Fix it by editing the raw block's text (or call `loadBuggy("fixed")`).
 */

/** What the raw block says, by kind. */
export const BUGS = {
  undeclared: "vec3(1.0, oops, 0.2)", // 'oops' is not a thing
  type: "vec3(1.0, 0.5) + 2.0", // vec3 constructor with the wrong amount of numbers
  fixed: "vec3(1.0, 0.4, 0.2)",
};

const block = (type, fields, inputs) => ({ type, ...(fields ? { fields } : {}), ...(inputs ? { inputs } : {}) });
const num = (VALUE) => block("val_number", { VALUE });
const plug = (b) => ({ block: b });

/**
 * @param {"undeclared" | "type" | "fixed"} [kind]
 * @returns {object} a workspace state: `set depth to …` and a Final color whose paint is a fill with a raw colour inside
 */
export function buggyProgram(kind = "undeclared") {
  const raw = block("raw_glsl_expr", { EXPR: BUGS[kind] ?? BUGS.undeclared });
  const fill = block("shape_fill", null, {
    D: plug(block("shape_circle", null, { R: plug(block("name_get", { NAME: "depth" })) })),
    C: plug(raw),
  });
  const final = block("out_final", null, {
    STEPS: plug({
      ...block("name_set", { NAME: "depth" }, { VALUE: plug(num(0.35)) }),
      next: plug(block("name_set", { NAME: "glow" }, { VALUE: plug(num(0.1)) })),
    }),
    COLOR: plug(block("math_op", { OP: "ADD" }, { A: plug(block("color_gradient")), B: plug(fill) })),
  });
  return { blocks: { languageVersion: 0, blocks: [final] } };
}
