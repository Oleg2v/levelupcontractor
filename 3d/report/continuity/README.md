# ADU Studio motion continuity

The owner reported that windows still moved awkwardly during resizing and that room changes were difficult to follow. Both endpoints could look correct while an existing window moved sideways to make room for a new one, or a bedroom switched sides of the hall during a one-square-foot edit. This report compares the intermediate states with commit `8d5cfd9`. [Previous studio report and baseline measurements](../polish/README.md)

## What moved

| Check | Before | After |
| --- | --- | --- |
| Default detached home, 860 → 861 sq ft | Bedroom 2 moved 12.98 ft as the solver switched it to the other row. | The solver keeps the row while it fits. In a 680–1,200 sq ft sweep, Bedroom 2 moved less than 0.05 ft in each one-square-foot step. |
| Owner’s 1,200 sq ft design, desktop drag and reversal | When one front living-room sash became two, the outgoing and incoming versions of the retained sash had centers up to 2.9081 ft apart. | Their greatest measured separation was below 0.000001 ft. The 4.5-ft sash keeps its width as the new bay opens. |
| Two → three bedrooms at 1,200 sq ft and two bathrooms | With the slab dimensions unchanged, the renderer skipped the calculation that aligns openings between layouts. | The two retained front windows and the entry follow their corresponding jambs through the edit. The midpoint geometry check compares both versions to within 0.0001 ft. |

Touch input previously needed 6 px of sideways movement to start a drag, even when the finger began on the thumb. A thumb grab now responds after 0.5 px of predominantly horizontal movement. A touch starting elsewhere on the track keeps its scroll tolerance. The thumb follows the pointer, while the model samples intermediate floor areas on each animation frame. Release settles at the selected legal size. Reduced motion uses the current target immediately.

The same native input sequence moved the thumb 13.75 CSS pixels in 25 small steps, continued over 41% of the track and then reversed. "First visible change" is the first composited frame in which the house pixels differed from the starting frame by a mean of more than 0.7 on a 0–255 scale. Dwell is the longest time between changed slab positions during the delivered gesture. Both builds ran with the same GTX 1660, Chromium and viewport.

| Observation | Desktop before → after | Touch viewport before → after |
| --- | ---: | ---: |
| First visible house change from the first moving pointer event | 51 → 45 ms | 201 → 38 ms |
| Distinct slab positions during 28 frames of a small drag | 18 → 24 | 10 → 24 |
| Longest dwell across the small, fast and reversing motions | 36.3 → 22.8 ms | 50.7 → 18.9 ms |

During the fast drag and its reversal, the corrected slab changed on every recorded animation frame on both screens. Individual event spacing still varies. The largest single desktop reversal step was 1.26 ft, compared with 1.12 ft in the earlier recording.

In the cutaway, the shared floor stays opaque while individual partitions and furnishings move. A retained bed moves as a rigid object. A newly added bed rises through the floor with its base thickness intact. The floor plan uses one SVG for the transition. Corresponding walls, openings, furniture and labels move in floor coordinates, and an interrupted edit starts from their displayed positions.

## Matched captures

**Exterior resize and reversal.** Follow the front living-room window beside the entry.

![Exterior window positions during the same resize and reversal](images/exterior-window-trajectory.webp)

**Cutaway bedroom edit.** Follow the floor and the retained bed as the third bedroom appears.

![Cutaway frames during a two-to-three-bedroom edit](images/cutaway-bedroom-trajectory.webp)

**Floor plan.** Follow the partition, bedroom furnishings and labels through the same room change.

![Plan geometry and room labels during the bedroom edit](images/plan-bedroom-trajectory.webp)

**Touch resize.** Compare the first small thumb movements and the subsequent change in footprint.

![Footprint response to the touch size gesture](images/touch-size-trajectory.webp)

## Implementation

| File | Change |
| --- | --- |
| `src/components/configurator/widgets.ts` | Recognizes a horizontal thumb grab separately from a touch on the track. |
| `src/components/studio/design-motion.ts` | Supplies frame-timed size sampling and a shared easing curve for discrete layout edits. |
| `src/components/studio/ui.ts` | Samples the current area, solves the full studio layout and presents the selected view. Checks intermediate SB 9 layouts against lot constraints. |
| `src/components/studio/lite.ts` | Applies the same size sampling to the homepage configurator. |
| `src/components/studio/layout.ts` | Keeps a feasible bedroom row, refines room proportions between feasible size classes and identifies corresponding rooms and partition spans. |
| `src/components/studio/openings.ts` | Keeps the first living-room sash when a second fits. Keeps the existing house's entry centered as its width changes. |
| `src/components/studio/furnish.ts` | Identifies furnishings by room and function so retained items can move together. |
| `src/components/studio/scene/build.ts` | Emits separate interior floor, finish and partition parts. |
| `src/components/studio/scene/inside.ts` | Emits identifiable fixtures and supplies rigid poses for furnishings. |
| `src/components/studio/scene/geometry-motion.ts` | Aligns shared jambs across facade variants and handles furniture and partition arrivals independently of the floor. |
| `src/components/studio/scene/stage.ts` | Uses the controller's animation-frame timestamp to present a direct resize and coordinates discrete edits with the camera and labels. |
| `src/components/studio/plan.ts` | Identifies corresponding plan elements across edits. |
| `src/components/studio/plan-motion.ts` | Interpolates matched SVG geometry and samples it on interruption. |
| `3d/tools/checks/size-geometry.mjs` | Checks sash identity, width, jamb alignment and continuous wall coverage through resizing, reversal and fixed-footprint room changes. |
| `3d/tools/checks/plan-transition.cjs` | Checks the sampled cutaway floor, bed dimensions and corresponding elements in the plan. |
| `3d/tools/checks/studio-input.cjs` | Checks that a two-pixel touch movement changes the model and that release lands on a legal size without restarting a refit. |
| `tests/studio-fit.spec.ts` | Sweeps the default home one square foot at a time and measures the path of each retained room. |

## Verification

The sash trajectory came from a timed pointer drag on a GTX 1660. The room-position sweep and dimensional tolerances are geometry measurements. The touch captures exercise a Chromium phone viewport with touch input; they do not establish physical iPhone frame rates.

### Motion meter

All four local production runs of `ab06902` recorded **zero flickers, blanks, invalid captures and console errors** in **7,474 compositor frames**. The baseline used the same 15 scenarios, viewports and renderers. The GTX figure is the active median in each individual scenario. SwiftShader image cuts are advisory. [Baseline reports](../polish/motion/) · [Current per-scenario reports](motion/)

| Renderer and viewport | Frames before → after | Image cuts before → after | GTX frames over 50 ms before → after | Active median after |
| --- | ---: | ---: | ---: | ---: |
| GTX 1660, 1440 × 900 | 2,458 → 2,498 | 0 → 0 | 0 → 0 | 59.9 fps |
| GTX 1660, 390 × 844 | 2,413 → 2,475 | 0 → 0 | 0 → 0 | 59.9 fps |
| SwiftShader, 1440 × 900 | 913 → 928 | 3 → 8 | — | — |
| SwiftShader, 390 × 844 | 1,554 → 1,573 | 0 → 0 | — | — |

### Page loading

Cold Lighthouse 13.7 production runs used the same local Chromium and desktop/mobile profiles as the previous report. Scores are single runs. LCP is largest contentful paint and TBT is total blocking time.

| Page and viewport | Performance before → after | LCP in seconds | TBT in milliseconds |
| --- | ---: | ---: | ---: |
| Homepage desktop | 100 → 100 | 0.319 → 0.317 | 0 → 0 |
| Homepage mobile | 99 → 98 | 0.965 → 0.967 | 117 → 145 |
| Studio desktop | 82 → 88 | 0.497 → 0.494 | 400 → 285 |
| Studio mobile | 79 → 76 | 1.383 → 1.469 | 897 → 1217 |

Both homepage mobile runs requested 26 resources totaling 1,019,908 decoded bytes. The measured transfers were 609,509 and 609,517 bytes. None of the new Studio geometry or plan animation code ran above the fold.

The initial mobile homepage score moved one point. We rebuilt the exact earlier revision (`8d5cfd9`) and alternated six cold mobile audits between that preview and the final feature. The earlier build scored 100, 98 and 99. The final build scored 99, 100 and 99. **The mobile homepage median was 99 for each.** Median LCP went from 972 to 966 ms and median TBT from 132 to 129 ms. On the standalone Studio, the final mobile runs scored 76, 75 and 76, compared with the previous reported 79. The desktop Studio score rose from 82 to 88.

### Functional and compatibility checks

A separate build combined these changes with target branch revision `47b6e57`. It generated 155 pages and passed the same five layout, build-seed and shader tests.

The production build generated 154 pages. All 154 sitewide image-sizing tests passed. The full Studio passed 15 functional cases. The embedded configurator passed on the homepage, ADU and garage pages at both viewport sizes. The five layout, build-seed and shader tests passed. On the shared design the compact-room test checked 320 × 568 through 1440 × 900, including portrait to landscape rotation.

The regression for the bedroom edit held the animation at three times and measured the incoming bed base at 1.05 ft thick in each frame. The retained floor stayed opaque, the existing bed kept its edge lengths, and a reversed SVG plan started at the recorded coordinates of the preceding frame. Chromium and Playwright WebKit on Windows passed the room-change tests in both motion preferences. The reduced-motion plan transition lasted 120 ms. The existing camera, label and recovery tests also passed on the GTX 1660 and SwiftShader.

### Asset transfer

The cold transfer audit counted optional scene art and its loaders plus the selected 1× poster. Low remained at 91,106 bytes with zero optional requests. Mid measured 1,044,277 bytes compared with 1,044,276 before. High measured 2,950,738 bytes compared with 2,950,737 before. The selected poster and art files are the same in both builds. The homepage requested zero optional 3D resources before the first draw. The remaining 17 mid-tier and 28 high-tier resources followed that draw.
