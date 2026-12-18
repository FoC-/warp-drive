// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as Blockly from "blockly/core";
import { registerBlocks } from "../blocks/index.js";

registerBlocks(Blockly);

const state = (value) => ({
  blocks: { languageVersion: 0, blocks: [{ type: "val_number", fields: { VALUE: value } }] },
});
const valueOf = (ws) => ws.getTopBlocks()[0]?.getFieldValue("VALUE");

describe("loading a state with recordUndo (used by Randomize)", () => {
  it("is undone in one step", async () => {
    const ws = new Blockly.Workspace();
    Blockly.serialization.workspaces.load(state(1), ws);
    await new Promise((r) => setTimeout(r, 60)); // let the first load's events settle
    ws.clearUndo();
    Blockly.serialization.workspaces.load(state(2), ws, { recordUndo: true });
    await new Promise((r) => setTimeout(r, 60)); // Blockly delivers events asynchronously
    expect(valueOf(ws)).toBe(2);
    ws.undo(false);
    expect(valueOf(ws)).toBe(1);
    ws.undo(true);
    expect(valueOf(ws)).toBe(2);
  });
});
