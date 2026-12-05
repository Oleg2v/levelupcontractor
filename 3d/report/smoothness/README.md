# Resuming a drag and combining changes

Runtime `9e4150d` follows `92c5452`. Three short interactions exposed timing differences that a stable frame rate can hide.

| Interaction | Baseline | Revised behavior |
| --- | --- | --- |
| Drag the house or SB 9 lot, hold still for 410 ms, then reverse without lifting | On mouse and emulated touch the whole change arrived in a single geometry frame. The renderer counted the time spent motionless as travel time. | The next movement starts from the displayed footprint. A critically damped response carries velocity between moving samples and settles at the selected size. |
| Open the floor plan or change to another building’s sheet | In the first 16.7 ms the edge moved 9.67% of the sheet. At 120 ms it had travelled 56.10%, while the building’s animation curve had reached 24.5%. | Both reveals travel 0.65% on the first frame and 24.50% at 120 ms. Reversing keeps the exact displayed coverage. The first return frame moves 0.16 percentage points versus 5.43 previously. Reduced motion keeps the 120 ms opacity fade. |
| Switch to dusk while the house is resizing | A geometry rebuild at each of 30 samples restarted the light easing and baked the ongoing finish mix 29 times. At 250 ms the dusk mix was 16.42%, versus 68.75% with the house still. | The sun and materials keep the original clock. At 250 and 350 ms the dusk mix reaches 68.75% and 91.63% with or without resizing. An unchanged finish uses zero intermediate texture bakes. Changing the requested finish mid-drag produces one new source texture. |

The floor-plan comparisons show actual browser captures at the same camera angle on both builds. [Screenshots in PR #1](https://github.com/Oleg2v/levelupcontractor/pull/1)

## Changes by file

| File | Change |
| --- | --- |
| `src/components/studio/design-motion.ts` | Keeps the displayed size and its velocity, integrates the damped response on the render clock and restarts elapsed time when a held thumb leaves rest. |
| `src/components/studio/plan-motion.ts` | Samples the building's easing curve for compositor-driven plan reveals and supplies the reduced-motion timing. |
| `src/components/studio/ui.ts` | Applies that timing to opening, closing and switching plan sheets. |
| `src/components/studio/scene/stage.ts` | Retains the original light timeline and samples new lamp and material endpoints at the displayed progress. |
| `src/components/studio/scene/texture-motion.ts` | Keeps unchanged blends alive during geometry updates and joins new material maps to the remaining transition. |
| `3d/tools/checks/scrub-resume.cjs` | Holds and reverses real mouse and emulated touch on each native slider, sampling the sizes sent to geometry before release. |
| `3d/tools/checks/plan-easing.cjs` | Samples the actual clip or opacity on the first frame, during sub-sheet changes and immediately after reversing. |
| `3d/tools/checks/light-scrub.cjs` | Samples lighting and material blending with and without concurrent geometry builds. |
| `3d/tools/checks/verify.cjs` | Waits for the initial detailed-material and shader handoff before measuring a separate roof or lighting change. The post-edit overlay and brightness assertions are unchanged. |
| `3d/tools/motion.cjs` | Records a new SB 9 scenario in which dusk develops during a lot drag before a held-thumb reversal. |

## Production verification

All four final motion runs passed. The new mixed-action scenario increased coverage from 17 to 18 scenarios per run. Across 8,714 captured frames, the meter found zero flickers, blank frames, capture failures or browser errors. On the physical NVIDIA GTX 1660, both sizes recorded 59.9 fps in every scenario and zero intervals above 50 ms. [Full final measurements](motion/) · [Previous measurements](../interaction/motion/)

| Renderer and viewport | Captured frames, before → after | Flickers / blanks, after | Cuts, before → after |
| --- | ---: | ---: | ---: |
| GTX 1660, 1440 × 900 | 2,820 → 2,868 | 0 / 0 | 0 → 0 |
| GTX 1660, 390 × 844 | 2,789 → 2,925 | 0 / 0 | 0 → 0 |
| SwiftShader, 1440 × 900 | 937 → 1,056 | 0 / 0 | 8 → 4 advisory |
| SwiftShader, 390 × 844 | 1,825 → 1,865 | 0 / 0 | 0 → 0 |

The phone captures use emulated touch and viewport dimensions on Windows. The hardware timing applies to the GTX 1660. Physical iPhone GPU speed, thermal behavior and native iOS Safari remain unverified.

| Cold Lighthouse page | Performance, before → after | LCP in ms, before → after | TBT in ms, before → after |
| --- | ---: | ---: | ---: |
| Homepage desktop | 100 → 100 | 337 → 321 | 41 → 0 |
| Homepage mobile | 98 → 99 | 970 → 971 | 145 → 128 |
| Studio desktop | 92 → 90 | 493 → 497 | 227 → 249 |
| Studio mobile | 71 → 79 | 1,477 → 1,458 | 2,055 → 916 |

These are single cold runs per build and profile. The measured two-point decline on the standalone desktop Studio coincided with 22 ms more blocking time. Both homepage profiles retained or improved their overall score.

Production mouse and touch checks recorded the first geometry sample after holding the thumb for 410 ms. The old build travelled 100% of the reverse move in one sample on all four paths. The new build recorded the following intermediate sizes. The last column starts at the first visible resumed sample.

| Input and slider | Distance travelled on first frame | Samples to settle | Time to 95% |
| --- | ---: | ---: | ---: |
| Mouse, house area | 43.4% | 6 | 33 ms |
| Mouse, SB 9 lot | 41.7% | 8 | 33 ms |
| Touch, house area | 48.0% | 6 | 33 ms |
| Touch, SB 9 lot | 44.1% | 8 | 33 ms |

The selected poster plus optional 3D transfers were **91,106 bytes on low** (unchanged), **1,044,277 on mid** (previously 1,044,275) and **2,950,737 on high** (previously 2,950,735). The homepage made zero optional 3D requests before its first draw. After the draw it made 17 on mid and 28 on high.

Production passed 136 desktop and 131 emulated touch actions with zero browser errors, the embedded configurator checks, all 15 full Studio functional checks, the lighting and plan regressions, normal and reduced motion in pinned Windows WebKit, TypeScript, five layout/shader checks and 154 sitewide image-sizing checks. An initial garage-page test sampled the separate first-load material handoff during its dusk assertion. Waiting for that handoff before the input made the test repeatable while preserving its post-input checks. The standard build generated 154 pages.
