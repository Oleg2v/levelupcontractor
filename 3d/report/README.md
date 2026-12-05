# ADU Studio upgrade

The [drag and transition measurements](smoothness/README.md) compare a held-thumb reversal, floor-plan reveals and dusk while resizing.

The [interaction review](interaction/README.md) covers continuous lot resizing, roof and story changes, accessories, floor selection, responsive controls and the latest production measurements.

The [latest motion comparisons](continuity/README.md) follow the same window, bedroom and floor-plan partitions through a resize or layout change. They include real touch-input measurements and before/after frames.

The [follow-up report](polish/README.md) covers the photographic sky, the missing powder-room label and a wall seam discovered by inspecting intermediate resize frames. The original upgrade measurements below are from revision `645d99f`.

The default 800 sq ft detached ADU now has recessed windows and doors, stucco walls, a shingle roof, a furnished patio, planted borders and neighboring houses composed against the supplied Blender reference. Changing the size moves walls and recomputes the plan while openings retain their dimensions and textures retain their scale. Camera, lights, moving geometry and label transitions resume from their displayed state when an edit interrupts them.

## Motion

On the NVIDIA GeForce GTX 1660, all 14 scenarios at each viewport recorded an active median of 59.9 fps. The two final reports contain 4,672 captured frames, zero flagged flickers, blanks, cuts or frames longer than 50 ms, zero invalid captures, and zero console errors. Each final captured image matched the independent endpoint image. Chromium identified the renderer as NVIDIA via ANGLE D3D11 on Windows. The phone viewport used the same physical graphics card.

| Renderer and viewport | Scenarios before → after | Captured frames before → after | Flicker / blank before → after | Cuts / long frames before → after | Median during actions after |
| --- | ---: | ---: | --- | --- | ---: |
| GTX, 1440 × 900 | 7 → 14 | 1,301 → 2,364 | 0 / 0 → 0 / 0 | 2 / 1 → 0 / 0 | 59.9 fps |
| GTX, 390 × 844 | 7 → 14 | 1,293 → 2,308 | 0 / 0 → 0 / 0 | 3 / 1 → 0 / 0 | 59.9 fps |
| SwiftShader, 1440 × 900 | 7 → 14 | 312 → 877 | 0 / 0 → 0 / 0 | 7 → 6 advisory cuts | — |
| SwiftShader, 390 × 844 | 7 → 14 | 866 → 1,514 | 0 / 0 → 0 / 0 | 6 → 1 advisory cut | — |

The after-runs exercise the size slider, outside/inside/plan, day/dusk, building type, roof, bedrooms, finish, plan edits, options, stories, Two ADUs, SB 9, interrupted changes and orbit. Frame timing comes from the action windows and capture order from CDP timestamps. The older meter omitted comparable action-window medians. Both final SwiftShader runs had valid captures and zero flagged flickers or blanks. Software rendering supplies visual evidence only; its advisory cut count is not a measure of smoothness. The fake GPU name in those two JSON files is the test hook, while Chromium runs with the SwiftShader flags.

The unmodified development desktop run flagged flicker in four scenarios under build load. An independent instrumented recording found CDP timestamp inversions coinciding with its flicker flags. The before columns use the production preview. See `3d/BASELINE.md` for both sets of measurements.

## Loading

Lighthouse ran sequentially on localhost production builds. The baseline is the first passing Windows build after correcting path separators in the first-paint integration. Each cell gives baseline → final. FCP, LCP and Speed Index are seconds, TBT is milliseconds, and CLS is unitless.

| Page and profile | Performance | FCP | LCP | Speed Index | TBT | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Homepage desktop | 100 → 100 | 0.322 → 0.320 | 0.322 → 0.320 | 0.761 → 0.711 | 0 → 0 | 0.01923 → 0.000005 |
| Homepage mobile | 97 → 98 | 0.970 → 0.962 | 0.970 → 0.962 | 2.069 → 2.155 | 201.5 → 154 | 0.00022 → 0 |
| Studio desktop | **100 → 90** | 0.309 → 0.311 | 0.396 → 0.493 | 1.009 → 0.936 | **46 → 254.5** | 0.00001 → 0.00259 |
| Studio mobile | 77 → 77 | 0.811 → 0.813 | 1.457 → 1.467 | 2.674 → 2.542 | 1,100 → 1,046 | 0.00112 → 0.00112 |

Homepage LCP held within 8 ms of baseline on both profiles. Mobile Speed Index increased 0.086 s. The standalone Studio desktop added about 209 ms of blocking time and 97 ms of LCP. These Lighthouse results are individual lab runs. QA observed that the homepage deferred Stage initialization until the embedded viewer approached the viewport. The optional look assets began loading after the first scene draw.

### Added bytes by tier

The baseline had no scanned scene package or photographic Studio poster. The figures count the new look resources, their optional loader code and one selected poster on a cold production load with Brotli. Existing application and renderer bytes are outside this incremental budget. Values are decimal bytes.

| Tier and measured case | Optional look | Selected poster | Combined |
| --- | ---: | ---: | ---: |
| Low, desktop 1× | 0 | 91,106 | 91,106 |
| Mid, Studio 390 × 844, 1× / 3× | 955,533 | 21,742 / 91,610 | 977,275 / 1,047,143 |
| Mid, Studio 768 × 1024, 3× | 955,533 | 183,776 | 1,139,309 |
| High, Studio 1440 × 900, 1× / 2× | 2,792,595 | 91,106 / 172,612 | 2,883,701 / 2,965,207 |
| High, Studio 1920 × 1080, 2× | 2,792,595 | 308,398 | 3,100,993 |
| High, embedded 1920 × 1080, 2× | 2,792,595 | 322,994 | 3,115,589 |
| High, Studio 3840 × 2160, 2× | 2,792,595 | 1,100,660 | **3,893,255** |

All 13 density-selection cases requested one poster across Studio, the detached embed and the garage-conversion embed. A separate 3840 × 2160 boundary check selected a 4608 × 4320 WebP for a 2304 × 2160 CSS-pixel view at DPR 2. The final row adds that measured poster to the established high-tier look transfer. The largest measured mid-tier and high-tier combinations fit within the respective 2,000,000 and 4,000,000 byte targets.

## Screenshot gallery

The before images use the same default exterior camera and viewport as the corresponding after images. Both show the default 800 sq ft, two-bedroom design; the historical default used Signature finishes and a porch, while the new default uses Essential finishes and an uncovered entry. The gallery includes all three final views under both light settings at desktop and phone sizes. Images reside in `3d/report/images/`.

| Viewport | View | Before, day | After, day | After, dusk |
| --- | --- | --- | --- | --- |
| 1440 × 900 | Outside | [before-desktop.webp](images/before-desktop.webp) | [desktop-outside-day.webp](images/desktop-outside-day.webp) | [desktop-outside-dusk.webp](images/desktop-outside-dusk.webp) |
| 1440 × 900 | Inside | — | [desktop-inside-day.webp](images/desktop-inside-day.webp) | [desktop-inside-dusk.webp](images/desktop-inside-dusk.webp) |
| 1440 × 900 | Floor plan | — | [desktop-floor-plan-day.webp](images/desktop-floor-plan-day.webp) | [desktop-floor-plan-dusk.webp](images/desktop-floor-plan-dusk.webp) |
| 390 × 844 | Outside | [before-phone.webp](images/before-phone.webp) | [phone-outside-day.webp](images/phone-outside-day.webp) | [phone-outside-dusk.webp](images/phone-outside-dusk.webp) |
| 390 × 844 | Inside | — | [phone-inside-day.webp](images/phone-inside-day.webp) | [phone-inside-dusk.webp](images/phone-inside-dusk.webp) |
| 390 × 844 | Floor plan | — | [phone-floor-plan-day.webp](images/phone-floor-plan-day.webp) | [phone-floor-plan-dusk.webp](images/phone-floor-plan-dusk.webp) |

## File inventory

Source paths are relative to the repository. The asset inventory below identifies each scene resource and the available pixel-density versions of each poster composition.

### Studio and section interface

| File | Change |
| --- | --- |
| `src/components/StudioPoster.astro` | Selects a camera-matched WebP using the actual layout, viewport height and aspect ratio. Width-descriptor sources account for covered width and height and select a single appropriate 1×, 2× or 3× file. The standalone studio loads its image eagerly. Embedded sections load theirs lazily. |
| `src/components/sections/Hero.astro` | Aligns local subtitle fallback font widths with Allura. Gives the two desktop calls to action their final two rows before DM Sans loads. |
| `src/components/sections/Studio.astro` | Uses the studio poster variants in the initial 3D view and embeds exact default and SB 9 layout fit estimates computed during static rendering. |
| `src/components/sections/Configurator.astro` | Replaces the line drawing with a detached or garage-conversion poster matching the section’s initial configuration. |
| `src/components/configurator/configurator.css` | Sizes the responsive poster and keeps one image layer opaque throughout its handoff. Handles lost-context presentation and the embedded loading status. |
| `src/components/configurator/widgets.ts` | Tracks fine pointer movement on size sliders and preserves keyboard stepping and the settled value. |
| `src/components/studio/studio.css` | Coordinates studio poster, tags, plan transitions and loading states across layout sizes and motion preferences. |
| `src/components/studio/ui.ts` | Connects the full studio to gesture-aware builds, asynchronous option checks and context recovery. Reuses the build-time fit estimates before solving the design. Floor-plan drawings and view transitions can be interrupted and retargeted. |
| `src/components/studio/lite.ts` | Updates the embedded sections during size gestures and wires the matching poster and current-view recovery into the shared stage. |
| `src/components/studio/data.ts` | Starts new designs with Essential finishes and an uncovered entry, matching the reference house. |
| `src/components/studio/codec.ts` | Preserves the historical Signature finish and porch defaults for existing share links that omit those fields. |
| `src/components/studio/layout.ts` | Exposes compact feasibility estimates for reuse across the worker boundary and preserves the full precision of footprint constraints. Collects unique hits and misses for the static Studio seed so earlier build pages cannot affect its contents. |
| `src/components/studio/option-checker.ts` | Coalesces speculative option checks, retains the current design when older work returns, and falls back when the worker is unavailable. |
| `src/components/studio/option-check.worker.ts` | Runs room and lot feasibility checks in a browser worker and returns the results and reusable estimates. |
| `src/components/studio/openings.ts` | Assigns stable opening identifiers and uses standard widths so windows and doors retain their dimensions as walls move. |

### Procedural scene and rendering

| File | Change |
| --- | --- |
| `src/components/studio/scene/batch.ts` | Records named parts, transforms and material ranges for animation. Exposes wall-face geometry, decoration anchors and building footprints to the renderer. |
| `src/components/studio/scene/build.ts` | Builds walls around actual openings, adds recessed sashes, door and eave details, and creates the reference patio, boundary walls, planting and varied neighboring houses. Keeps all dimensions and selected options procedural. |
| `src/components/studio/scene/inside.ts` | Uses the exterior opening identifiers, widths and sill heights to build the corresponding openings in the cutaway. |
| `src/components/studio/scene/multi.ts` | Gives lot elements and units stable identities across Two ADUs and SB 9 changes, shares the ground/primary-home transition identities, and places planting through the common builder. |
| `src/components/studio/scene/geometry-motion.ts` | Matches parts across builds, moves rigid or changing geometry, and handles entering and departing pieces, section cuts and shadow coverage. Retains warmed material variants and preserves occlusion for solid surfaces during changes. |
| `src/components/studio/scene/texture-motion.ts` | Blends selectable finish maps in the material shader and captures an interrupted blend into a bounded local texture. |
| `src/components/studio/scene/materials.ts` | Defines Essential, Signature and Luxe surface treatments and applies the scanned maps, glass, masonry, trim and lower-detail substitutes. Keeps material instances for finish and lighting transitions. |
| `src/components/studio/scene/textures.ts` | Adds procedural shingles, masonry and glazing detail used for selectable finishes and the lightweight path. |
| `src/components/studio/scene/look-assets.ts` | Loads the tier’s optimized textures, HDR lighting and models after the base scene has drawn. Uses Meshopt and Basis where applicable and disposes abandoned resources. |
| `src/components/studio/scene/garden.ts` | Instances scanned plants and furniture, uses camera-facing trees on phones, adds detailed lawn and building contact shadows on the high tier, and follows changing lot geometry. |
| `src/components/studio/scene/stage.ts` | Coordinates framing, labels, geometry, lighting, porch lamps and materials during interrupted edits. Schedules label fades from projected collision and boundary checks on the same camera curve, including mid-refit interruptions and resizes. Measures warmed GPU work before enriching the scene, limits rendering cost on slow devices, suspends offscreen work and recovers the most recent settled view after context loss. |

### Verification and build

| File | Change |
| --- | --- |
| `3d/BASELINE.md` | Records measurements from the handoff revision, the test environment and limitations of the original production build. |
| `integrations/first-paint.mjs` | Normalizes Windows path separators when comparing the build integration’s ignore list. |
| `3d/tools/motion.cjs` | Checks a broader set of studio changes, preserves screencast arrival and capture times, orders frames by capture time, verifies real-GPU runs and compares the final captured state with an independent endpoint screenshot. |
| `3d/tools/checks/lite.cjs` | Exercises the embedded section’s GPU and low-tier paths, scrolls the active page controller and returns a failing exit status when a check fails. |
| `3d/tools/checks/verify.cjs` | Exercises shared-link cases under the GPU-path context and propagates failed checks through the exit status. |
| `3d/tools/checks/transition-state.cjs` | Checks interrupted lights and finishes, stale lot results, context-loss fallback imagery and restoration. |
| `3d/tools/checks/label-motion.cjs` | Exercises a wide camera refit, validates one initial geometry upload, incoming and outgoing opacity, exact projected pins, interrupted pill reuse and the resized view. |
| `3d/tools/checks/plan-transition.cjs` | Checks interrupted floor-plan changes and shorter reduced-motion transitions. |
| `tests/sizing.spec.ts` | Checks the actual available pixel crop of the selected responsive composition, including its height under object-fit cover. The original density limits also apply to posters. |
| `tests/studio-fit.spec.ts` | Covers precise feasibility thresholds when an estimate computed in the worker is reused, verifies identical static seeds from cold and previously populated caches, and checks the emitted SB 9 seed against the full solver. |
| `tests/studio-warmup.spec.ts` | Verifies that retained transition materials adopt detailed textures and normals before the first geometry edit. |

### Web-ready scene assets

The following files are in `src/assets/studio/look/`. The models, scanned materials and lighting use Poly Haven CC0 sources.

| Files | Scene use |
| --- | --- |
| `island-tree.glb` | Detailed instanced tree |
| `patio-set.glb` | Outdoor table and seating |
| `entry-pot.glb` | Potted entrance plant |
| `shrub.glb` | Low shrubs |
| `shrub-round.glb` | Rounded shrubs |
| `periwinkle.glb` | Flowering groundcover |
| `daylight.ktx2` | Six prefiltered roughness levels across six half-float environment faces |
| `cedar.ktx2`, `cedar-normal.ktx2`, `cedar.webp` | Cedar color, normal and WebP color |
| `concrete.ktx2`, `concrete-normal.ktx2`, `concrete.webp` | Paving color, normal and WebP color |
| `lawn.ktx2`, `lawn-normal.ktx2`, `lawn.webp` | Grass color, normal and WebP color |
| `mulch.ktx2`, `mulch-normal.ktx2`, `mulch.webp` | Planting-bed color, normal and WebP color |
| `stucco.ktx2`, `stucco-normal.ktx2`, `stucco.webp` | Wall color, normal and WebP color |
| `jacaranda.webp` | Distant tree silhouette |
| `tree-lod-0.webp`, `tree-lod-1.webp` | Lower-cost tree silhouettes |

### Poster files

In `src/assets/studio/posters/`, each composition has one base WebP, one full-resolution rerender in `dense/` and one intermediate image in `retina2/`. The last column lists the compositions also available in `retina3/`. Every density folder uses the base filename `poster-<family>-<composition>.webp`. This accounts for all 139 WebPs. The browser chooses one file for the active family.

| Family | Compositions with base, dense and retina2 files | Additional retina3 files |
| --- | --- | --- |
| `studio` | `compact`, `desktop`, `landscape-narrow`, `landscape-tall`, `landscape-wide-short`, `landscape-wide`, `landscape`, `laptop`, `medium`, `narrow`, `phone`, `phonewide`, `short`, `smalltablet`, `tablet`, `wide` | `landscape-narrow`, `landscape`, `phone`, `phonewide`, `short`, `smalltablet`, `tablet` |
| `lite` | `compact`, `desktop`, `landscape`, `laptop`, `medium`, `narrow`, `phone`, `phonewide`, `short`, `smalltablet`, `tablet`, `wide` | `landscape`, `phone`, `phonewide`, `short`, `smalltablet`, `tablet` |
| `conversion` | `compact`, `desktop`, `landscape`, `laptop`, `medium`, `narrow`, `phone`, `phonewide`, `short`, `smalltablet`, `tablet`, `wide` | `landscape`, `phone`, `phonewide`, `short`, `smalltablet`, `tablet` |

## Verification and limits

- The full responsive image-sizing suite passed **154/154**, matching the baseline. It includes crop, source-density and coverage checks.
- The final production build passed 66 embedded-section assertions, 15 Studio checks, plan interrupts with both motion preferences, label motion on SwiftShader and the GTX 1660, and five transition-state assertions on each renderer. The physical GPU test exercised custom-view recovery after WebGL context loss.
- Playwright WebKit 27.2 on Windows passed the outside, inside, floor-plan, dusk and size-edit smoke at both viewport sizes. A second high-density run confirmed one successful poster request at 390 × 844 DPR 3 and 1440 × 900 DPR 2, correct view changes, and zero request, console or page errors.
- Physical iOS Safari, thermal behavior on actual phones and sustained performance on other GPUs remain unverified. The gallery shows the differences between the procedural browser scene and the Blender reference.

The four final machine-readable motion reports are available in [motion/](motion/). The 54 sampled geometry-transition cases and checks of openings and rigid dimensions also passed. Physical iOS Safari and iPhone-class frame rates could not be verified on this machine.
