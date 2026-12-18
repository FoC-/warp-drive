// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { modules, registerBlocks, buildToolbox } from "../blocks/index.js";
import { blocks, categories, checklist, glossary, welcomeExamples } from "./content.js";
import { blockCategories, tooltipFor } from "./lookup.js";
import { examples } from "../examples/index.js";

const types = modules.flatMap((m) => m.definitions.map((d) => d.type));

describe("help content", () => {
  it("has an entry for every registered block, and no orphans", () => {
    for (const t of types) {
      expect(blocks[t], t).toBeDefined();
      expect(blocks[t].name, t).toBeTruthy();
      expect(blocks[t].what.length, t).toBeGreaterThan(10);
      expect(blocks[t].example, t).toBeTruthy();
    }
    for (const t of Object.keys(blocks)) expect(types, t).toContain(t);
  });

  it("only suggests blocks that exist", () => {
    for (const [t, entry] of Object.entries(blocks)) {
      for (const other of entry.goesWith) expect(types, `${t} -> ${other}`).toContain(other);
      expect(entry.goesWith, t).not.toContain(t);
    }
  });

  it("has a category entry for every toolbox category", () => {
    for (const m of modules) {
      const c = categories[m.category.name];
      expect(c, m.category.name).toBeDefined();
      expect(c.emoji && c.title && c.blurb).toBeTruthy();
    }
    expect(blockCategories(modules).size).toBe(types.length);
  });

  it("has glossary terms, checklist items and welcome examples that exist", () => {
    expect(glossary.length).toBeGreaterThanOrEqual(10);
    expect(new Set(checklist.map((c) => c.id)).size).toBe(checklist.length);
    for (const id of welcomeExamples) expect(examples.map((e) => e.id)).toContain(id);
  });
});

describe("tooltips and toolbox", () => {
  it("formats what + Try + nerd note", () => {
    const text = tooltipFor("in_time", "Seconds since start");
    expect(text.split("\n")).toHaveLength(3);
    expect(text).toContain("Try: ");
    expect(text).toContain("Nerd note: Seconds since start");
    expect(tooltipFor("nope", "x")).toBe("x");
  });

  it("registers blocks whose tooltip is the help text", () => {
    registerBlocks(Blockly);
    const ws = new Blockly.Workspace();
    const block = ws.newBlock("shape_circle");
    const tip = block.tooltip;
    expect(typeof tip === "function" ? tip() : tip).toContain("Try: ");
    ws.dispose();
  });

  it("shows friendly category names with a blurb label at the top of each flyout", () => {
    const toolbox = buildToolbox();
    for (const c of toolbox.contents) {
      expect(c.name).toMatch(/^\S+ \S/);
      expect(c.contents[0].kind).toBe("label");
      expect(c.categorystyle).toMatch(/_category$/);
    }
  });
});
