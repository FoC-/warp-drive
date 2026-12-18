// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { recipes } from "./index.js";
import { insertRecipe, blockTypesIn } from "../blockly/recipes.js";
import { generateProgram } from "../blockly/generator.js";
import { ROOT_BLOCK_TYPES, modules, registerBlocks } from "../blocks/index.js";

registerBlocks(Blockly);
const known = modules.flatMap((m) => m.definitions.map((d) => d.type));
const load = (blocks) => {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks } }, ws);
  return ws;
};

describe("recipes", () => {
  it("has at least 10 recipes with titles and explanations", () => {
    expect(recipes.length).toBeGreaterThanOrEqual(10);
    expect(new Set(recipes.map((r) => r.id)).size).toBe(recipes.length);
    for (const r of recipes) {
      expect(r.title && r.summary && r.explain, r.id).toBeTruthy();
      expect(r.blocks.length, r.id).toBeGreaterThan(0);
    }
  });

  it("never contains a root block and only uses blocks that exist", () => {
    for (const r of recipes) {
      for (const b of r.blocks) {
        for (const t of blockTypesIn(b)) {
          expect(ROOT_BLOCK_TYPES, `${r.id}: ${t}`).not.toContain(t);
          expect(known, `${r.id}: ${t}`).toContain(t);
        }
      }
    }
  });

  it.each(recipes.map((r) => [r.id, r]))(
    "%s loads headless and makes clean GLSL when plugged into Final color",
    (_id, r) => {
      const ws = load([{ type: "out_final", inputs: { COLOR: { block: r.blocks[0] } } }]);
      const { glsl, diagnostics } = generateProgram(ws);
      expect(diagnostics.size).toBe(0);
      expect(glsl).toMatch(/fragColor = /);
      expect(glsl).not.toMatch(/undefined|NaN|\[object/);
      expect(glsl.split("(").length).toBe(glsl.split(")").length);
      ws.dispose();
    }
  );
});

describe("insertRecipe", () => {
  const recipe = recipes[0];

  it("plugs into an empty Final color without adding a second one", () => {
    const ws = load([{ type: "out_final" }]);
    const result = insertRecipe(ws, recipe);
    expect(result.attached).toBe(true);
    expect(ws.getBlocksByType("out_final").length).toBe(1);
    expect(ws.getBlocksByType("out_final")[0].getInputTargetBlock("COLOR")).toBe(result.blocks[0]);
    ws.dispose();
  });

  it("leaves the existing program alone and floats the fragment when the socket is taken", () => {
    const ws = load([{ type: "out_final", inputs: { COLOR: { block: { type: "in_time" } } } }]);
    const before = JSON.stringify(Blockly.serialization.workspaces.save(ws));
    const result = insertRecipe(ws, recipe);
    expect(result.attached).toBe(false);
    expect(ws.getTopBlocks(false)).toHaveLength(2);
    expect(ws.getBlocksByType("out_final").length).toBe(1);
    const after = Blockly.serialization.workspaces.save(ws);
    expect(JSON.stringify(after.blocks.blocks.find((b) => b.type === "out_final"))).toBe(
      JSON.stringify(JSON.parse(before).blocks.blocks[0])
    );
    ws.dispose();
  });

  it("adds fragments to an empty workspace and can be added twice", () => {
    const ws = new Blockly.Workspace();
    insertRecipe(ws, recipe);
    insertRecipe(ws, recipe);
    expect(ws.getTopBlocks(false)).toHaveLength(2);
    ws.dispose();
  });
});
