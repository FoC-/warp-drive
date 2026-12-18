import * as Blockly from "blockly/core";
import { applyDropDownColours, registerField } from "./register.js";

/**
 * Shorten (possibly multi-line) code to a one-line label for the block face.
 * @param {string} text
 * @param {number} [max]
 * @returns {string}
 */
export function summarize(text, max = 28) {
  const first =
    String(text)
      .split("\n")
      .find((l) => l.trim() !== "") ?? "";
  const line = first.trim();
  const truncated = line.length > max || String(text).trim() !== line;
  return truncated ? `${line.slice(0, max)}…` : line;
}

/**
 * A multi-line text field for code. The block shows a one-line summary; clicking
 * opens a monospace text area. Serialized as a plain string.
 */
export class FieldCodeText extends Blockly.Field {
  SERIALIZABLE = true;

  /** @param {string} [value] @param {Function} [validator] @param {object} [config] */
  constructor(value = "", validator, config) {
    super(String(value), validator, config);
  }

  /** @param {{ text?: string }} options */
  static fromJson(options) {
    return new this(options.text, undefined, options);
  }

  /** @override */
  doClassValidation_(newValue) {
    return typeof newValue === "string" ? newValue : null;
  }

  /** @override */
  getText_() {
    return summarize(String(this.getValue()));
  }

  /** @override */
  showEditor_() {
    Blockly.DropDownDiv.clearContent();
    const div = Blockly.DropDownDiv.getContentDiv();
    applyDropDownColours(this);

    const area = Object.assign(document.createElement("textarea"), {
      value: String(this.getValue()),
      spellcheck: false,
      rows: 14,
      cols: 56,
    });
    area.className = "wdCodeEditor";
    area.addEventListener("input", () => this.setValue(area.value));
    div.append(area);
    Blockly.DropDownDiv.showPositionedByField(this);
    area.focus();
  }
}

registerField("field_code_text", FieldCodeText);
