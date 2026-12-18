import * as Blockly from "blockly/core";
import { applyDropDownColours, registerField } from "./register.js";

/**
 * Slider range around a value: symmetric, rounded up to a power of ten (1, 10, 100, ...),
 * and never wider than the field's own min/max.
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {{ lo: number, hi: number }}
 */
export function sliderRange(value, min = -Infinity, max = Infinity) {
  const reach = Math.max(1, Math.abs(value) * 2);
  const span = 10 ** Math.ceil(Math.log10(reach));
  return { lo: Math.max(min, -span), hi: Math.min(max, span) };
}

/**
 * A number field that opens a slider (plus an exact text box) instead of just a
 * keyboard editor. Every movement calls `setValue`, so the shader updates live.
 * Serializes exactly like a normal number field.
 */
export class FieldSliderNumber extends Blockly.FieldNumber {
  /** @override */
  showEditor_() {
    Blockly.DropDownDiv.clearContent();
    const div = Blockly.DropDownDiv.getContentDiv();
    applyDropDownColours(this);

    const value = Number(this.getValue()) || 0;
    const step = this.getPrecision() || 0.01;
    const { lo, hi } = sliderRange(value, this.getMin(), this.getMax());

    const wrap = document.createElement("div");
    wrap.className = "wdSliderEditor";
    const slider = Object.assign(document.createElement("input"), {
      type: "range",
      min: String(lo),
      max: String(hi),
      step: String(step),
      value: String(Math.min(hi, Math.max(lo, value))),
    });
    const text = Object.assign(document.createElement("input"), {
      type: "number",
      step: String(step),
      value: String(value),
    });

    slider.addEventListener("input", () => {
      this.setValue(Number(slider.value));
      text.value = String(this.getValue());
    });
    text.addEventListener("input", () => {
      if (text.value === "" || Number.isNaN(Number(text.value))) return;
      this.setValue(Number(text.value));
      slider.value = String(this.getValue());
    });
    text.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === "Escape") Blockly.DropDownDiv.hideIfOwner(this);
    });

    wrap.append(slider, text);
    div.append(wrap);
    Blockly.DropDownDiv.showPositionedByField(this);
    slider.focus();
  }
}

registerField("field_slider_number", FieldSliderNumber);
