import { describe, expect, it } from "vitest";
import { splitToolboxLabel } from "./toolbox-labels.js";

describe("splitToolboxLabel", () => {
  it("separates the emoji from the name", () => {
    expect(splitToolboxLabel("👁 Sensors")).toEqual({ emoji: "👁", name: "Sensors" });
    expect(splitToolboxLabel("🌀 Bend space")).toEqual({ emoji: "🌀", name: "Bend space" });
  });

  it("leaves plain labels alone", () => {
    expect(splitToolboxLabel("Sensors")).toBeNull();
  });
});
