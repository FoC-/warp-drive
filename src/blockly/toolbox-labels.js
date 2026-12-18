/** A leading emoji (or pictograph) followed by a space, then the name: "👁 Sensors". */
const EMOJI_LABEL = /^(\P{ASCII}\S*)\s+(.+)$/u;

/**
 * Split a toolbox label into its emoji and its name.
 * @param {string} text
 * @returns {{ emoji: string, name: string } | null} null when the label does not start with an emoji
 */
export function splitToolboxLabel(text) {
  const match = EMOJI_LABEL.exec(text.trim());
  return match ? { emoji: match[1], name: match[2] } : null;
}

/**
 * Put the emoji of every toolbox category in its own fixed-width column (`.toolbox-emoji`, see styles.css)
 * so the names start at the same x no matter how wide each emoji glyph is. Safe to call twice.
 * @param {ParentNode} root the element Blockly was injected into
 */
export function alignToolboxLabels(root) {
  for (const label of root.querySelectorAll(".blocklyToolboxCategoryLabel")) {
    if (label.querySelector(".toolbox-emoji")) continue;
    const parts = splitToolboxLabel(label.textContent ?? "");
    if (!parts) continue;
    const emoji = document.createElement("span");
    emoji.className = "toolbox-emoji";
    emoji.setAttribute("aria-hidden", "true");
    emoji.textContent = parts.emoji;
    // Screen readers still get the plain name; the emoji is decoration.
    label.replaceChildren(emoji, document.createTextNode(parts.name));
  }
}
