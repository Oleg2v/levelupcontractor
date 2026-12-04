# ADU Studio follow-up

The shared 1,200 sq ft design now identifies its powder room in both views. Two defects appeared between otherwise correct building shapes during resizing. A replacement window briefly changed width, and a full-height slot opened between wall segments. The captures and geometry checks below cover those intermediate states.

## The missing room

The saved design is a single-story detached ADU with two cozy bedrooms, 2½ baths, a tub, a laundry room and a shed roof. The room between Laundry and Bath 1 is a **3.30 × 12.01 ft powder room**. The cutaway previously omitted rooms under 3.4 ft wide. On the plan the room appeared as “WC.”

Reopen the design on a local preview with this path.

```text
/design-your-adu/?a=1200&ba=2.5&bs=c&sh=t&l=r&r=s&f=lell&x=dkoal&v=in
```

Small-room labels can now move to a free spot near their projected room centers. The placement check reserves the centers and tests the labels against neighboring labels, controls and leader lines. The desktop and touch-phone cutaways both show Laundry, Powder room, Bath 1 and Bath 2. In the plan, the name runs along the long axis of the room, reading “Powder room” on desktop and “Powder” on the phone.

| View | 1440 × 900 | 390 × 844, touch |
| --- | --- | --- |
| Inside | [Before](images/narrow-room-inside-desktop-before.webp) · [After](images/narrow-room-inside-desktop-after.webp) | [Before](images/narrow-room-inside-phone-before.webp) · [After](images/narrow-room-inside-phone-after.webp) |
| Floor plan | [Before](images/narrow-room-plan-desktop-before.webp) · [After](images/narrow-room-plan-desktop-after.webp) | [Before](images/narrow-room-plan-phone-before.webp) · [After](images/narrow-room-plan-phone-after.webp) |

At 320 × 568 and 360 × 640, the cutaway gives the labels more room between the sticky header and view controls and hides the orbit hint. The test checks all nine names before and after scrolling. It also changes a 320 px viewport to 390 px and back with the same design open. [320 × 568 cutaway with the header pinned](images/narrow-room-inside-compact-after.webp)

The same phone rotated to 568 × 320 uses a taller cutaway that scrolls with the page. All nine names remain available when the phone rotates to landscape and back to portrait.

The pairs use the same viewport, scroll position and camera. The phone captures use touch input emulation on Windows.

## Resizing and changing the building type

Watch the solid wall immediately to the right of the front living-room window. The size strip starts at 680 sq ft, moves toward 1,200 sq ft, and reverses at 220 ms toward 700 sq ft. The increase changes the front from one window to two. Two halves of one wall pier followed different paths as the neighboring window was replaced. A valid wall at each endpoint could briefly show the yard through the gap. Related splits on the east elevation required testing along the building depth as well as across its width. [Resize and reversal frames](images/size-motion.webp)

Each elevation now tracks its openings and the solid spans between jambs. When the opening arrangement changes, incoming and outgoing walls share a moving boundary along that elevation. The shadow pass uses the same boundary. Window and door assemblies translate at their physical widths. Wall texture coordinates follow the wall surface so the repeat density stays constant.

At revision `645d99f`, the second front living-room sash was designed to be 4.5 ft wide. Its measured vertex span and the uncovered intervals above the opening heads changed as follows during the 680 to 1,200 sq ft resize.

| Elapsed time | Measured sash width | Uncovered front wall | Uncovered east wall |
| --- | ---: | ---: | ---: |
| 90 ms | 3.715 ft | 3.619 ft | 4.467 ft |
| 220 ms | 4.250 ft | 4.294 ft | 1.509 ft |

At both timestamps in the corrected build, the same sash measured 4.500 ft and both wall gaps measured 0.000 ft to the nearest 0.001 ft. The regression samples five heights on the actual front and east elevations, including the strip above the opening heads. It checks for uncovered intervals larger than 0.002 ft during direct slider edits, reversal, and a seeded sequence of 32 interrupted edits. A separate 4 ft window fixture checks its vertex span during a 24 × 20 ft to 36 × 30 ft footprint change, an interruption and subsequent direct edits. At the halfway frame it measures 4 ft wide and is centered 15 ft across and 25 ft back.

Choosing another building type gives the camera and geometry a 650 ms refit with a gradual start. Each interrupted move starts from the displayed pose. The gallery samples the detached-to-attached change at 0, 110, 245, 420 and 650 ms. [Type-change frames](images/type-motion.webp)

## Camera and controls

On a phone, a sideways swipe starts an orbit. Continuing that gesture up or down tilts the camera toward the horizon or back overhead. A gesture that begins vertically scrolls the page. On desktop, dragging orbits and tilts, and the focused canvas accepts the up and down arrow keys for elevation. A native grab cursor leaves the model visible under the pointer.

Clicking or tapping the size track animates to the selected footprint. Dragging the thumb follows the pointer directly. The input check exercises mouse and emulated touch events, confirms the pitch changes, verifies that vertical page scrolling preserves the camera angle, and checks that both modes change the size.

## Photographic sky

The exterior uses Alexander Scholten's photograph of clouds and a distant tree line. Its projection follows camera orientation and adjusts for height above the yard. Dusk grades the same panorama so the horizon and clouds hold their position through the lighting change. The mid and high tiers load a cropped, tone-mapped 65,794-byte WebP with their other scene assets. The low tier and failed image requests use the base sky. [Poly Haven — Rural Asphalt Road](https://polyhaven.com/a/rural_asphalt_road) · [CC0 license](https://polyhaven.com/license)

| Camera | Image |
| --- | --- |
| Default desktop view | [Exterior](images/sky-default-desktop.webp) |
| Desktop orbit near the horizon | [Day](images/sky-orbit-desktop-day.webp) |
| Phone orbit near the horizon | [Dusk](images/sky-orbit-phone-dusk.webp) |

## Measurements and coverage

Lighthouse 13.7.0 ran on cold localhost production pages with the same Chromium binary and profiles before (`645d99f`) and after (`9d6379a`). These are single-run scores. The intermediate build at `54d8c8e` scored 100 and 99 on the homepage and 89 and 77 on Studio (desktop and mobile respectively).

| Page and profile | Performance | FCP, seconds | LCP, seconds | Speed Index, seconds | Blocking time, ms | CLS |
| --- | --- | --- | --- | --- | --- | --- |
| Homepage desktop | 100 → 100 | 0.334 → 0.319 | 0.334 → 0.319 | 0.892 → 0.715 | 0 → 0 | 0.0009 → 0.0005 |
| Homepage mobile | 99 → 99 | 0.977 → 0.965 | 0.977 → 0.965 | 2.080 → 2.031 | 120.5 → 116.5 | 0.0004 → 0.0004 |
| Studio desktop | 90 → 82 | 0.324 → 0.315 | 0.502 → 0.497 | 1.009 → 0.958 | 264 → 400.2 | 0.0026 → 0.0026 |
| Studio mobile | 74 → 79 | 0.827 → 0.807 | 1.416 → 1.383 | 2.855 → 2.627 | 1,466 → 896.5 | 0.0011 → 0.0011 |

Desktop Studio scored 82, 83 and 81 in three cold runs of the final build. The median of 82 is eight points below the earlier 90. The first run's total blocking time rose from 264 to 400 ms while its largest contentful paint stayed near 0.50 s. The table includes the first run in full. The mobile Studio score rose five points. The homepage held both scores.

### Recorded motion

The original PR head (`645d99f`) covered 14 scenarios. The follow-up covered 15, including a rapid reversal between building types. The phone run now scrubs with touch events and verifies that the actual floor area travels in both directions. Two separate runs of the added scenario on the original head recorded zero cuts on both screens and one frame above 50 ms on the phone viewport.

The feature pass used `4305d48`. The subsequent compact portrait rule applies only at widths up to 390 px and heights up to 700 px. The next four runs tested the `54d8c8e` runtime combined with PR target `966b93d` in a separate production build. The meter checked **7,356 frames** in that intermediate build, before the stalled-label fix. All four runs had **zero flagged flickers, blank frames, invalid captures and console errors**. The phone viewport ran on the same physical GTX 1660 as desktop. Software timing is excluded from the frame-rate result.

| Renderer and viewport | Original frames | Feature frames | Intermediate combined frames | Combined cuts / frames over 50 ms | Active median in every scenario |
| --- | ---: | ---: | ---: | --- | --- |
| GTX 1660, 1440 × 900 | 2,364 | 2,447 | 2,451 | 0 / 0 | 59.9 fps |
| GTX 1660, 390 × 844 | 2,308 | 2,430 | 2,431 | 0 / 0 | 59.9 fps |
| SwiftShader, 1440 × 900 | 877 | 909 | 918 | 6 advisory cuts / — | — |
| SwiftShader, 390 × 844 | 1,514 | 1,519 | 1,556 | 0 advisory cuts / — | — |

The six advisory cuts on desktop SwiftShader are frame-to-frame image differences under software rendering. The hardware runs recorded zero cuts under the same image check. All four feature runs also recorded zero flagged flickers or blanks, and both feature hardware runs recorded zero long frames and 59.9 fps. [Per-scenario follow-up JSON](motion/) · [Original 14-scenario JSON](../motion/)

One hardware regression exposed a separate problem when a frame stalled. During a large camera refit, the outgoing ADU pill could still be visible after its retirement deadline. Reversing the building choice then created a new pill at a different opacity. The fix retains the displayed pill until a rendered frame has actually faded it out. The regression advances the test clock by 850 ms while the sampled frame is held, reverses the edit, and checks the identity, opacity and position of the original DOM element.

The final feature build (`9d6379a`) completed all 15 scenarios on both renderers at both sizes. Across its **7,338 frames**, the meter recorded **zero flickers, blank frames, invalid captures or console errors**.

| Final renderer and viewport | Frames | Image cuts | Frames over 50 ms | Active median across scenarios |
| --- | ---: | ---: | ---: | --- |
| GTX 1660, 1440 × 900 | 2,458 | 0 | 0 | 59.9 fps |
| GTX 1660, 390 × 844 | 2,413 | 0 | 0 | 59.9 fps |
| SwiftShader, 1440 × 900 | 913 | 3 advisory | — | — |
| SwiftShader, 390 × 844 | 1,554 | 0 advisory | — | — |

The final feature build generated 154 pages. Combining its Studio changes with target `966b93d` generated 155. Both production builds passed the short-landscape room-label regression. The paused-frame label regression passed on hardware on the combined build and on both renderers on the feature branch.

### Transfer budget

The production transfer audit counted the optional scene assets and their loaders plus one selected poster on a cold load. The table reports decimal transfer bytes, including request overhead. Each arrow compares the previous production audit with the follow-up build. [Previous transfer audit](../README.md#added-bytes-by-tier) The low-tier scene fetched zero optional resources. The mid and high tiers fetched 17 and 28 respectively.

| Production case | Previous optional look → follow-up | Selected poster | Previous total → follow-up |
| --- | ---: | ---: | ---: |
| Low, desktop 1× | 0 → 0 | 91,106 | 91,106 → 91,106 |
| Mid, 390 × 844, 1× | 955,533 → 1,022,534 | 21,742 | 977,275 → 1,044,276 |
| High, 1440 × 900, 1× | 2,792,595 → 2,859,631 | 91,106 | 2,883,701 → 2,950,737 |

Holding the previously measured high-density poster selections constant gives 1,206,310 bytes at 768 × 1024, 3×, and 3,960,291 bytes at 3840 × 2160, 2×. These estimates use the follow-up scene transfers plus the earlier poster measurements of 183,776 and 1,100,660 bytes. They fit the 2 MB phone and 4 MB desktop budgets.

### Functional checks

The recorded production checks passed all 15 full-Studio cases, all six embedded configurator combinations (three pages at two viewport sizes), four static fit and shader tests, and five transition and recovery cases. The input check passed four mouse, keyboard and emulated-touch cases. The room-label regression passed at 1440 × 900, 390 × 844, 360 × 640, 320 × 568 and 568 × 320, including rotation on the existing scene. The geometry regression checked rigid openings, facade coverage and texture density. The plan check recorded two or three layers during each transition, settling to one under both motion preferences.

The sitewide image-sizing run passed 153 of 154 pages on its first pass. On `/backyard-remodeling/`, nine sections had yet to appear when the checker tried to measure their photos. The isolated rerun on the rebuilt site passed at all four viewport sizes, with all 13 main-content photos rendered and zero unjoined sections.

On the cold homepage, the embedded Studio had yet to initialize at the top of the page. Both tested tiers made zero optional art requests before the first 3D draw. Scrolling to the viewer triggered 28 optional resources on desktop and 17 on the phone profile. A separate test deliberately failed the sky request and verified that the exterior and dusk control still worked with the base sky.

Playwright WebKit 27.2 on Windows showed all nine room labels on the shared design at 1440 × 900 and 390 × 844. The plan powder-room label, exterior switch, photographic sky, day/dusk changes and keyboard tilt all worked, with zero console, page, HTTP or failed-request errors. The phone-sized run selected the mid tier. Hardware frame pacing and native touch in iOS Safari still require a physical iPhone. The numbered frames in the motion strips are deterministic samples of the animation clock. The motion meter measures playback separately.

## Files

| Files | Change |
| --- | --- |
| `scene/build.ts`, `scene/geometry-motion.ts`, `scene/batch.ts` | Wall and opening identities, shared facade coverage, rigid opening placement, texture mapping and geometry finalization. |
| `scene/stage.ts` | Camera timing, touch and keyboard tilt, label placement and sky rendering. |
| `scene/inside.ts`, `plan.ts` | Narrow-room labels in the cutaway and plan. |
| `scene/photo-sky.ts`, `scene/look-assets.ts`, `src/assets/studio/look/clouds.webp` | Panorama projection, day/dusk grading, lazy loading and the compressed image. |
| `ui.ts`, `studio.css`, `src/components/configurator/widgets.ts`, `src/components/configurator/configurator.css`, `src/components/sections/Studio.astro` | Slider input and scheduling, native pointer feedback, keyboard access and touch hints. |
| `3d/tools/checks/size-geometry.mjs`, `room-labels.cjs`, `studio-input.cjs`, `label-motion.cjs` | Geometry, room identification and overlap, gestures, and camera/label timing regression checks. |
| `3d/tools/motion.cjs` | Touch dragging on the phone viewport, verification that the size changes in both directions, and an interrupted type-change scenario. |
| `3d/report/README.md`, `3d/report/polish/` | Follow-up report and comparison images. |

Unqualified studio source paths in the table begin at `src/components/studio/`. Regression check filenames share the `3d/tools/checks/` directory.
