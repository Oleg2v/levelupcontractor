/** Native controls stay operable by touch and keyboard, including when the 3D view has focus. */
import { TYPES, SQFT_STEP } from '../studio/data';
import { RULES } from '../studio/rules';

export function panelMarkup(hasGarage: boolean) {
  const spec = TYPES.detached;
  return `<section class="lot-design" aria-label="ADU design">
    <div class="lot-design-head"><h2 id="lot-plan-name">Detached ADU</h2><span id="lot-verdict"></span></div>
    <div class="lot-fit-summary" id="lot-fit-summary"><p id="lot-fit-note"></p><button id="lot-fit-action" class="lot-text-action" type="button" hidden></button><button id="lot-size-choice" class="lot-text-action" type="button" hidden></button></div>
    <div class="lot-design-data">
      <label class="lot-value" for="lot-size">Floor area <output id="lot-size-value" for="lot-size"></output></label>
      <input id="lot-size" type="range" min="${spec.min}" max="${spec.max}" step="${SQFT_STEP}" value="${spec.def}">
      <div class="lot-pair">
        <label>Stories<select id="lot-stories"><option value="1">One story</option><option value="2">Two stories</option></select></label>
        <label>Bedrooms<select id="lot-beds"><option value="0">Studio</option><option value="1">1 bedroom</option><option value="2" selected>2 bedrooms</option><option value="3">3 bedrooms</option></select></label>
      </div>
      ${hasGarage ? '<div id="lot-garage-choice"><button class="lot-secondary-action" id="lot-conversion" type="button" aria-pressed="false">Convert my garage</button><p class="lot-garage-help" hidden>Confirm on site that the highlighted accessory building is your garage.</p></div>' : ''}
      <button class="lot-text-action" id="lot-manual-place" type="button" hidden>Choose a position on the lot</button>
      <p id="lot-placement-help" class="lot-garage-help" hidden>Tap the marker to place the ADU here, or tap another position. Use the arrow keys to move the marker and Enter to place.</p>
      <details class="lot-adjust"><summary>Position and sunlight</summary>
        <label class="lot-value" for="lot-angle">Rotation <output id="lot-angle-value" for="lot-angle"></output></label>
        <input id="lot-angle" type="range" min="-180" max="180" step="1">
        <label class="lot-value" for="lot-time">Sun position <output id="lot-time-value" for="lot-time"></output></label>
        <input id="lot-time" type="range" min="0" max="1" step=".005">
        <div class="lot-scale"><span>Sunrise</span><span>Sunset</span></div>
        <p>Drag the ADU to move it. Use its round handle to turn it.</p>
      </details>
      <details class="lot-adjust" id="lot-height"><summary>Height guidance</summary><p>${RULES.detached[2]}</p></details>
    </div>
    <div class="lot-view-actions"><button id="lot-top" type="button" aria-pressed="false">Top view</button><button id="lot-reset" type="button">Reset view</button></div>
    <p id="lot-live" class="lot-sr" role="status" aria-live="polite" aria-atomic="true"></p>
    <p class="lot-sr" id="lot-keyboard-help">Use the arrow keys to move one foot. Hold Shift to move five feet. Press Q or E to turn 15 degrees.</p>
  </section>`;
}
