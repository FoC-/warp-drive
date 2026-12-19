import { describe, expect, it } from "vitest";
import { buildToolbox, collectGenerators, modules } from "./index.js";

const defTypes = modules.flatMap((m) => m.definitions.map((d) => d.type));

describe("block registry", () => {
  it("has unique block types", () => {
    expect(new Set(defTypes).size).toBe(defTypes.length);
  });

  it("has a generator for every defined block, and no orphans", () => {
    const gens = collectGenerators();
    for (const t of defTypes) expect(gens[t], t).toBeTypeOf("function");
    for (const t of Object.keys(gens)) expect(defTypes, t).toContain(t);
  });

  it("lists every defined block in the toolbox, and nothing undefined", () => {
    const used = buildToolbox().contents.flatMap((c) =>
      c.contents.filter((b) => b.kind === "block").map((b) => b.type)
    );
    for (const t of defTypes) expect(used, t).toContain(t);
    for (const t of used) expect(defTypes, t).toContain(t);
  });

  it("only uses shadow and ready-made blocks that exist, at any depth", () => {
    const nested = (entry) =>
      Object.values(entry.inputs ?? {}).flatMap((i) => {
        const child = i.shadow ?? i.block;
        return [child.type, ...nested(child)];
      });
    const used = buildToolbox()
      .contents.flatMap((c) => c.contents)
      .flatMap(nested);
    expect(used.length).toBeGreaterThan(50);
    for (const t of used) expect(defTypes).toContain(t);
  });
});
