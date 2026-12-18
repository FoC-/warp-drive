import * as Blockly from "blockly/core";
import { applyDropDownColours, registerField } from "./register.js";

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Normalise a colour string to lowercase `#rrggbb`, or null if invalid.
 * Accepts `#rgb` shorthand.
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeHex(value) {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (/^#[0-9a-f]{3}$/i.test(v)) return `#${[...v.slice(1)].map((c) => c + c).join("")}`.toLowerCase();
  return HEX.test(v) ? v.toLowerCase() : null;
}

/**
 * A colour swatch field. Clicking opens the browser's native colour picker
 * (any colour), and the shader updates live while you drag in it.
 * Serialized as a `#rrggbb` string.
 */
export class FieldColourPicker extends Blockly.Field {
  SERIALIZABLE = true;

  /** @param {string} [value] @param {Function} [validator] @param {object} [config] */
  constructor(value, validator, config) {
    super(normalizeHex(value) ?? "#ff8800", validator, config);
  }

  /** @param {{ colour?: string }} options */
  static fromJson(options) {
    return new this(options.colour, undefined, options);
  }

  /** @override */
  doClassValidation_(newValue) {
    return normalizeHex(newValue);
  }

  /** @override */
  initView() {
    this.createBorderRect_();
    this.getBorderRect().style.fillOpacity = "1";
    this.updateSize_();
    this.applyColour();
  }

  /** @override */
  applyColour() {
    const rect = this.borderRect_;
    if (rect) rect.style.fill = String(this.getValue());
  }

  /** @override */
  doValueUpdate_(newValue) {
    super.doValueUpdate_(newValue);
    this.applyColour();
  }

  /** @override */
  updateSize_() {
    const constants = this.getConstants();
    this.size_.width = constants?.FIELD_COLOUR_DEFAULT_WIDTH ?? 26;
    this.size_.height = constants?.FIELD_COLOUR_DEFAULT_HEIGHT ?? 18;
    this.positionBorderRect_();
  }

  /** @override */
  render_() {
    this.updateSize_();
    this.applyColour();
  }

  /** @override */
  getText_() {
    return String(this.getValue());
  }

  /** @override */
  showEditor_() {
    Blockly.DropDownDiv.clearContent();
    const div = Blockly.DropDownDiv.getContentDiv();
    applyDropDownColours(this);

    const input = Object.assign(document.createElement("input"), {
      type: "color",
      value: String(this.getValue()),
    });
    input.className = "wdColourEditor";
    input.addEventListener("input", () => this.setValue(input.value));
    div.append(input);
    Blockly.DropDownDiv.showPositionedByField(this);
    input.focus();
  }
}

registerField("field_colour_picker", FieldColourPicker);
