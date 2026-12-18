import * as Blockly from "blockly/core";

/**
 * Register a custom field type once (safe against Vite hot reloads and repeated imports).
 * @param {string} name Field type name used in block JSON (e.g. "field_slider_number")
 * @param {{ fromJson: Function }} fieldClass
 */
export function registerField(name, fieldClass) {
  try {
    Blockly.fieldRegistry.register(name, fieldClass);
  } catch {
    // already registered
  }
}

/**
 * Colours for a drop-down editor, taken from the block the field belongs to.
 * @param {Blockly.Field} field
 */
export function applyDropDownColours(field) {
  const block = field.getSourceBlock();
  const owner = block?.isShadow?.() ? block.getParent() : block;
  if (owner?.getColour) {
    Blockly.DropDownDiv.setColour(owner.getColour(), owner.getColourTertiary());
  }
}
