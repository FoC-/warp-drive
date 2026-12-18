import * as Blockly from "blockly/core";
import { STYLE, categoryStyleOf } from "../blocks/def.js";

/**
 * The "Warp Drive Cockpit" look: every colour of the editor lives here (plus the CSS variables in
 * styles.css for the page around it). Blocks only name a style (see STYLE in blocks/def.js).
 */

/** Primary colour per block style, chosen by meaning (what kind of thing the block is). */
export const PALETTE = Object.freeze({
  [STYLE.inputs]: "#38bdf8",
  [STYLE.values]: "#818cf8",
  [STYLE.names]: "#34d399",
  [STYLE.transforms]: "#a78bfa",
  [STYLE.warps]: "#2dd4bf",
  [STYLE.shapes]: "#f472b6",
  [STYLE.patterns]: "#65a30d",
  [STYLE.math]: "#fb923c",
  [STYLE.motion]: "#facc15",
  [STYLE.color]: "#f87171",
  [STYLE.effects]: "#d946ef",
  [STYLE.output]: "#ef4444",
  [STYLE.advanced]: "#94a3b8",
});

const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));

/**
 * Mix a #rrggbb colour towards white (amount > 0) or black (amount < 0).
 * Used for the secondary (lighter) and tertiary (border) shades so nested blocks stay distinguishable.
 * @param {string} hex
 * @param {number} amount -1..1
 * @returns {string}
 */
export function shade(hex, amount) {
  const target = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${channels
    .map((c) =>
      clamp(c + (target - c) * t)
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;
}

const blockStyles = Object.fromEntries(
  Object.entries(PALETTE).map(([name, primary]) => [
    name,
    { colourPrimary: primary, colourSecondary: shade(primary, 0.35), colourTertiary: shade(primary, -0.45) },
  ])
);

const categoryStyles = Object.fromEntries(
  Object.entries(PALETTE).map(([name, primary]) => [categoryStyleOf(name), { colour: primary }])
);

/** @type {Blockly.Theme} */
export const cockpitTheme = Blockly.Theme.defineTheme("warpDriveCockpit", {
  name: "warpDriveCockpit",
  base: Blockly.Themes.Classic,
  blockStyles,
  categoryStyles,
  fontStyle: { family: "Nunito, system-ui, sans-serif", weight: "800", size: 11 },
  componentStyles: {
    workspaceBackgroundColour: "#0b0d1a",
    toolboxBackgroundColour: "#141833",
    toolboxForegroundColour: "#eef0ff",
    flyoutBackgroundColour: "#1b2145",
    flyoutForegroundColour: "#eef0ff",
    flyoutOpacity: 0.97,
    scrollbarColour: "#8b90c0",
    scrollbarOpacity: 0.45,
    insertionMarkerColour: "#22e4ff",
    insertionMarkerOpacity: 0.35,
    cursorColour: "#22e4ff",
  },
});
