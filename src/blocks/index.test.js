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

  it("only uses shadow blocks that exist", () => {
    const shadows = buildToolbox()
      .contents.flatMap((c) => c.contents)
      .flatMap((b) => Object.values(b.inputs ?? {}))
      .map((i) => i.shadow.type);
    for (const t of shadows) expect(defTypes).toContain(t);
  });
});
