import { modules } from "../blocks/index.js";

/**
 * Describe every editable field of every block, derived from the block definitions
 * so randomizing never needs updating when blocks are added.
 *
 * @param {import("../blocks/def.js").BlockModule[]} [mods]
 * @returns {Record<string, Record<string, object>>} block type -> field name -> kind
 */
export function describeFields(mods = modules) {
  const out = {};
  for (const def of mods.flatMap((m) => m.definitions)) {
    for (const arg of def.args0 ?? []) {
      if (!arg.name) continue;
      let kind = null;
      if (arg.type === "field_slider_number" || arg.type === "field_number") {
        kind = {
          kind: "number",
          min: arg.min ?? -Infinity,
          max: arg.max ?? Infinity,
          precision: arg.precision ?? 0.01,
        };
      } else if (arg.type === "field_dropdown") {
        kind = { kind: "dropdown", options: arg.options.map((o) => o[1]) };
      } else if (arg.type === "field_colour_picker") {
        kind = { kind: "colour" };
      }
      if (kind) (out[def.type] ??= {})[arg.name] = kind;
    }
  }
  return out;
}

const hex = (n) => Math.round(n).toString(16).padStart(2, "0");

/** Random bright-ish colour (random hue, decent saturation and value). */
export function randomColour(rng) {
  const h = rng() * 6;
  const s = 0.55 + rng() * 0.45;
  const v = 0.6 + rng() * 0.4;
  const f = (n) => {
    const k = (n + h) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return `#${hex(f(5) * 255)}${hex(f(3) * 255)}${hex(f(1) * 255)}`;
}

/** Nudge a number by up to roughly +-50%, keeping it inside the field's limits and precision. */
export function randomNumber(value, { min, max, precision }, rng) {
  const base = Number(value) || 0;
  const next = base === 0 ? (rng() - 0.5) * 2 : base * (0.5 + rng()) + (rng() - 0.5) * 0.1;
  const snapped = Math.round(next / precision) * precision;
  const clamped = Math.min(max, Math.max(min, snapped));
  return Number(clamped.toFixed(6));
}

/**
 * Return a copy of a serialized workspace with numbers, colours and drop-downs
 * mutated. Only field values change, never block types or connections, and all
 * values stay inside the field's valid set, so the result always compiles.
 *
 * @param {object} state Blockly serialization state
 * @param {() => number} [rng] Random source in [0, 1)
 * @param {Record<string, Record<string, object>>} [fields] From `describeFields()`
 * @returns {object}
 */
export function randomizeState(state, rng = Math.random, fields = describeFields()) {
  const copy = structuredClone(state);

  const visit = (block) => {
    if (!block || typeof block !== "object") return;
    const kinds = fields[block.type] ?? {};
    for (const [name, kind] of Object.entries(kinds)) {
      if (!block.fields || !(name in block.fields)) continue;
      if (kind.kind === "number" && rng() < 0.75) {
        block.fields[name] = randomNumber(block.fields[name], kind, rng);
      } else if (kind.kind === "colour" && rng() < 0.8) {
        block.fields[name] = randomColour(rng);
      } else if (kind.kind === "dropdown" && rng() < 0.3) {
        block.fields[name] = kind.options[Math.floor(rng() * kind.options.length)];
      }
    }
    for (const input of Object.values(block.inputs ?? {})) {
      visit(input.block);
      visit(input.shadow);
    }
    visit(block.next?.block);
  };

  for (const block of copy.blocks?.blocks ?? []) visit(block);
  return copy;
}
