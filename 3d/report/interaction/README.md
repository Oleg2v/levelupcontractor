# Studio interaction review

This pass compares local Studio behavior against revision `1fe4b54`. It follows the controls visitors use, including transitions that can look correct once the model stops moving.

## Floor plans, cutaways and camera

| Interaction | Before | After |
| --- | --- | --- |
| Open the New home plan on a 15,000 sq ft SB 9 lot and add an attached ADU on Lot 1 | The selected sheet silently changed from the 1,400 sq ft New home to the 600 sq ft Lot 1 ADU. | The same home and floor stay selected as tabs are inserted. If a selected floor disappears, the plan falls back to the same home's remaining floor. Removing the selected home returns to the site plan. |
| Select Home · Floor 2 on the plan and open Inside | The cutaway showed the ground floor. | The cutaway opens on the upper floor. Selecting ground floor there also updates the sheet on return. |
| Leave a detached upper-floor cutaway for the plan, change the design to Above, then select Outside | The first revealed frame still contained 48 interior parts from the old detached home, including the loft furniture. | The scene settles the requested exterior and camera while covered. The first revealed frame contains zero retired interior parts. A cold shared plan stays opaque until the 3D scene is ready. |
| Add a separate unit while viewing bedroom labels | Two existing bedroom pills moved 50.43 ft and 37.45 ft to other homes with identically named rooms. | Labels track their own home and floor. All three measured bedroom anchors moved 0.00 ft during this addition. |

The paired captures show the reverse operation. Removing the Lot 1 ADU used to take the visitor from the new home's upper floor to a different building on Lot 2. [Desktop comparison](images/lot-plan-selection-desktop.webp) · [Phone comparison](images/lot-plan-selection-phone.webp)

| Full viewport after removing the adjoining unit | Previous revision | Revised selection |
| --- | --- | --- |
| 1440 × 900 | [Before](images/before-1440-removed.webp) | [After](images/after-1440-removed.webp) |
| 390 × 844 | [Before](images/before-390-removed.webp) | [After](images/after-390-removed.webp) |

## Lot input and option availability

The baseline lot slider produced zero intermediate geometry updates on either mouse or touch. A stationary touch on the thumb moved the lot by 250 sq ft, and shrinking then restoring the lot in one touch drag could lose previously selected homes. In the production check, 16 pointer moves produced 55 distinct intermediate lot sizes on desktop and 45 on touch before release. Reversing through the minimum restored the original shareable design in both runs. A stationary thumb tap changed the lot by 0 sq ft, and one arrow key changed it by 250 sq ft.

A fast second choice could arrive before the option checks completed. On a two-story design, pressing the temporarily available one-bath control used to silently remove the upper floor. On the homepage, selecting Full kitchen in a JADU could change the saved kitchen while the control still showed Kitchenette. Both forms now check a pending choice against the current design at activation, keep the original selection and announce the reason.

## Roofs, openings and accessories

Solar panels and skylights now reveal across each fixture's own bounds. The shadow pass clips the same silhouette. Adding a deck to a porch keeps the existing canopy visible. When adding or removing a story, window sashes track the same floor cutoff as the wall and can reverse from their displayed height. [Accessory and story comparison](images/option-geometry.webp)

Gable, shed and flat roofs now share matching roof spans during a change of pitch. The coping follows the wall top and rooftop fixtures retain their width. Geometry checks sample all three roof changes at the start, at two intermediate poses and at the endpoint, using a 0.002 ft tolerance. They check 3.3 ft solar panels and 2.7 ft skylights. [Roof comparison](images/roof-geometry.webp)

An intermediate phone SwiftShader run flagged frame 50 when daylight was restored 120 ms into dusk. The three adjoining captures showed the façade and windows briefly going dark and bright again. Lighting now uses the same eased start as a building edit. At 120 ms the old curve had travelled 56% of the way into dusk. The revised curve travels 24%, then reverses from that brightness. In the first 50 ms of the return its mix changes by about 1.3 percentage points. The transition-state check samples both sides of the reversal.

## Implementation and regression coverage

Paths below are relative to the repository root.

| File | Change or check |
| --- | --- |
| `src/components/configurator/widgets.ts` | Distinguishes resting on the thumb from tapping the track and ends drags on capture loss, cancellation or window blur. |
| `src/components/studio/ui.ts` | Connects lot gestures to preview and settlement, reconciles unit and floor selection and coordinates the visible plan with renderer readiness. |
| `src/components/studio/lite.ts` | Validates a choice made while the asynchronous option check is outstanding. |
| `src/components/studio/scene/stage.ts` | Settles the scene, labels and camera together when a fully opaque plan covers a change. |
| `src/components/studio/scene/build.ts` | Supplies corresponding roof spans, accessory geometry and the cutaway label scope. |
| `src/components/studio/scene/geometry-motion.ts` | Handles local accessory reveals, matching shadow geometry and story transitions. |
| `src/components/studio/scene/inside.ts` | Gives cutaway room labels a home and floor identity. |
| `src/components/studio/scene/multi.ts` | Supplies each unit's key when producing its labels. |
| `3d/tools/checks/view-floor.cjs` | Exercises tab insertion, floor round trips, interrupted view changes, bedroom anchors and the first reveal from a cold plan. |
| `3d/tools/checks/lot-input.cjs` | Measures pointer updates before release, settled and keyboard increments, thumb taps and restoration during a reversed drag. |
| `3d/tools/checks/option-geometry.mjs` | Samples accessory, story and roof geometry between endpoints and during reversal. |
| `3d/tools/checks/transition-state.cjs` | Checks the displayed brightness at a rapid day/dusk reversal along with mixed finish and mode changes. |
| `3d/tools/checks/control-matrix.cjs` | Exercises the rendered controls across eight house types on desktop and touch-phone viewports. |
| `3d/tools/motion.cjs` | Extends the browser motion meter to additional interactions, including equipment changes and lot dragging. |

## Validation and limits

The view/floor regression failed on the baseline at the first wrong-unit selection. The corrected production build passed in Chromium and the project's pinned Windows Playwright WebKit (revision 2359) with ordinary and reduced motion. The cold-start case deliberately delayed the renderer module. On one run with a separate WebKit revision (2388), both sets of view assertions passed, but the browser also reported two resource access-control errors. Two repeats on that revision passed without those errors. TypeScript passed. The phone browser runs used emulated touch.

The preceding pass's four desktop and phone timing records remain available for historical comparison. [Continuity report](../continuity/README.md) · [Historical motion records](../continuity/motion/)

## Final production measurements

Runtime revision `1a72275` built 154 pages. Adding the lot drag and rapid equipment changes brought the meter from 15 to 17 scenarios per viewport. The plan measurement includes the SVG redraws and the visible sheet animation while the WebGL scene is idle. The image thresholds stayed the same.

| Renderer and viewport | Captured frames, before → after | Flickers / blank frames, after | Cuts, before → after | Slowest scenario median, after |
| --- | ---: | ---: | ---: | ---: |
| GTX 1660, 1440 × 900 | 2,498 → 2,820 | 0 / 0 | 0 → 0 | 59.9 fps |
| GTX 1660, 390 × 844 | 2,475 → 2,789 | 0 / 0 | 0 → 0 | 59.9 fps |
| SwiftShader, 1440 × 900 | 928 → 937 | 0 / 0 | 8 → 8 advisory | — |
| SwiftShader, 390 × 844 | 1,573 → 1,825 | 0 / 0 | 0 → 0 | — |

All four production runs passed with zero invalid captures or browser errors. Both physical GPU runs recorded zero intervals over 50 ms. The previous revision also had zero reported flickers and blanks in its 15 scenarios. The new frame and interaction tests exposed issues that aggregate had missed. Desktop SwiftShader still skips intermediate frames on some transitions. The physical GPU tests used the NVIDIA GTX 1660 on Windows for both viewport sizes. [Four final motion reports](motion/)

| Cold Lighthouse performance | Score, before → after | LCP in ms, before → after | TBT in ms, before → after |
| --- | ---: | ---: | ---: |
| Homepage desktop | 100 → 100 | 312 → 316 | 0 → 0 |
| Homepage mobile | 98 → 99 | 966 → 964 | 175 → 116 |
| Studio desktop | 94 → 83 | 507 → 489 | 188 → 385 |
| Studio mobile | 71 → 73 | 1,511 → 1,487 | 2,489 → 1,602 |

These are single cold lab runs on each production build. The standalone desktop Studio recorded more blocking time in the final run. The separate network check found zero optional 3D requests during initial homepage load and zero before the first draw. After that draw it logged 28 optional requests on high and 17 on mid.

| Selected poster and optional 3D transfers | Previous bytes | Final bytes | Difference |
| --- | ---: | ---: | ---: |
| Low | 91,106 | 91,106 | 0 |
| Mid | 1,044,277 | 1,044,275 | −2 |
| High | 2,950,738 | 2,950,735 | −3 |

The control matrix completed **136 desktop actions and 131 emulated touch actions** with zero browser errors. It covered all eight building types, each of the seven extras on and off, room configurations, finishes, both sliders, lighting, camera, unit and floor selection, and reopening a design from the homepage. Both input modes preserved the design when visitors tried unavailable options while validation was pending. [Desktop action record](controls/desktop.json) · [Touch action record](controls/phone.json)

At 320 × 568, 390 × 844, 568 × 320, 768 × 1024, 1024 × 768, 1440 × 900 and 1920 × 1080, all three views were selectable with zero horizontal page overflow and zero page errors. The 15 full Studio functional cases, embedded configurator checks, room-label and frame-continuity regressions, five layout and shader tests, and 154 sitewide image-sizing tests passed. Physical iPhone GPU performance, thermal behavior and native iOS Safari remain unverified.
