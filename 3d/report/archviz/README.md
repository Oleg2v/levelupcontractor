# The ADU courtyard in the browser and in Cycles

The interactive example and the portfolio still show the default 800 sq ft detached ADU, with its gable roof, front entry, concrete terrace and citrus tree. The browser keeps walls, roof, openings and rooms editable. The still uses the reference camera and full indirect lighting.

![The default ADU in its yard, rendered in Cycles](images/cycles.webp)

## What accounts for the difference

- **Canopy.** Simplifying every individual leaf in the former mesh left broken triangles. The new asset preserves 768 scanned sprig placements on the actual branching structure. Each sprig uses three fixed views of the source foliage. The trunk and 155 fruits retain their geometry. The near citrus is three-dimensional on the phone, while distant trees use smaller images. The fruiting tree went from 38,373 to 19,809 triangles and from 1,204,196 to 399,728 bytes. [Original tree scan](https://polyhaven.com/a/island_tree_01) · [SpeedTree cluster technique](https://docs.unity.com/en-us/speedtree-modeler/10/clusters)
- **Ground.** The existing grass repeated at 11 ft. Its scan covers 2.5 m, or 8.2 ft. A second 2 m scan supplies the worn areas. Individual blades, broader changes in density and color, and the building's movement all use fixed lot coordinates. The extra high-tier blade geometry remains one instanced draw. Adjusting its normals, vertex colors and planting height removed dark pinpoints and kept grass below the paving. [Grass Ground](https://polyhaven.com/a/grass_ground) · [Sparse Grass](https://polyhaven.com/a/sparse_grass)
- **Materials and contact.** The reference patio is warm grey. The new color tile retains the scanned brush marks with less yellow and less contrast. The roof is a darker slate grey and the sunlit stucco is cooler. High detail uses the existing single contact-shadow draw for the wall bases and tree roots. The width of the falloff is measured in feet so it stays constant while the building expands. [Concrete scan](https://polyhaven.com/a/brushed_concrete_03) · [Three.js shadow techniques](https://threejs.org/manual/en/shadows.html)
- **First view.** Captured all 139 responsive WebP candidates again from the live renderer at their existing camera positions. Every candidate fits within its previous byte size. Their combined disk size went from 20,771,006 to 18,797,918 bytes. The browser chooses one candidate. At the measured desktop and phone sizes, the homepage poster went from 92,930 to 89,378 bytes and 21,344 to 15,186 bytes, respectively. The standalone social preview uses a compressed export of the Cycles image.

## Matched browser captures

| Viewport | Before | Outside | Inside | Floor plan |
| --- | --- | --- | --- | --- |
| 1440 × 900 | [Day](images/before-desktop-outside-day.webp) | [Day](images/desktop-outside-day.webp) · [Dusk](images/desktop-outside-dusk.webp) | [Day](images/desktop-inside-day.webp) · [Dusk](images/desktop-inside-dusk.webp) | [Day](images/desktop-floor-plan-day.webp) · [Dusk](images/desktop-floor-plan-dusk.webp) |
| 390 × 844 | [Day](images/before-phone-outside-day.webp) | [Day](images/phone-outside-day.webp) · [Dusk](images/phone-outside-dusk.webp) | [Day](images/phone-inside-day.webp) · [Dusk](images/phone-inside-dusk.webp) | [Day](images/phone-floor-plan-day.webp) · [Dusk](images/phone-floor-plan-dusk.webp) |

The following 8 × 8 pixel samples compare representative sunlit surfaces in the default camera. Values are mean displayed RGB. The browser coordinates are identical on the two builds, and the last column samples the corresponding surface in the [owner's reference](../../reference/adu-look-blender.jpg).

| Surface | Browser before | Browser after | Reference |
| --- | --- | --- | --- |
| Front stucco | 163, 162, 161 | 167, 167, 168 | 167, 168, 170 |
| Front roof slope | 153, 156, 159 | 139, 143, 149 | 136, 140, 146 |
| Terrace | 157, 137, 108 | 152, 135, 119 | 149, 137, 120 |

## Reproducing the portfolio image

Blender 5.3 renders the 1920 × 1200 portfolio frame in Cycles with adaptive sampling, a maximum of 48 samples, OpenImageDenoise and the AgX view transform. Instanced source foliage keeps the offline scene within memory. The measurements of the scanned patio set include a 0.69 m square tabletop at 0.73 m high. The image is independent of the website's first paint. D5 LiveSync was considered for the offline work. D5 was unavailable on this machine, and its Blender page lists support through 5.2. [Cycles sampling](https://docs.blender.org/manual/en/5.3/render/cycles/render_settings/sampling.html) · [D5 Blender compatibility](https://www.d5render.com/workflow/blender)

The final CPU render took 579 seconds and reported zero missing source images. Checking six architectural and furniture landmarks against the reference at 800 × 500 produced a zero-pixel offset at each. Inspection of the full-resolution paving and wall led to two final adjustments, removing a light grass rim around the slabs and darkening the mortar joints.

```sh
python 3d/blender/fetch_assets.py --portfolio 3d/.cache/portfolio-assets
blender -b -t 3 -P 3d/blender/render_look.py -- 3d/.cache/portfolio-assets 3d/.cache/adu-portfolio.png portfolio
```

## Changes by file

| Files | Change |
| --- | --- |
| `3d/blender/extract_citrus.py`, `prepare_citrus.cjs`, `src/assets/studio/look/island-tree.glb`, `tree-lod-0.webp` | Extract and bake the scanned sprigs, replace the high-detail asset and retire the old near-tree billboard. |
| `3d/blender/prepare_lawn.cjs`, `src/assets/studio/look/lawn-wear.{ktx2,webp}`, `scene/lawn.ts` | Bake the grass detail and coverage channels. Place and shade the high-detail clumps. |
| `3d/tools/bake-concrete.mjs`, `src/assets/studio/look/concrete.{ktx2,webp}`, `scene/materials.ts` | Grade the patio scan, set material response and retain the correct color space for each map. |
| `scene/contact-shade.ts`, `scene/garden.ts` | Place root and foundation contact shade, select the near-tree geometry on both enhanced tiers and update instance transforms during size changes. |
| `scene/look-assets.ts`, `scene/model-bitmaps.ts`, `3d/tools/checks/model-bitmaps.mjs` | Load the new detail after the first draw. Keep embedded bitmaps available through context recovery and release them on teardown or failure, including late decodes. |
| `3d/tools/bake-posters.cjs`, `src/assets/studio/posters/` | Capture the local live scene and encode all first-view candidates at their existing output dimensions. |
| `3d/blender/fetch_assets.py`, `render_look.py`, `src/assets/studio/poster.webp` | Fetch the reproducible offline asset set, render the portfolio composition and update the existing social sharing image. |

The runtime scene files in the table are under `src/components/studio/scene/`. Source downloads are local build inputs. The shipped art consists of web-ready derivatives. [Poly Haven CC0 license](https://polyhaven.com/license)

## Production measurements

The comparison build is `09e18fa`, with the existing slider and lighting fixes. Both builds use the same 18-scenario motion meter. The final runs produced 8,728 frames with zero flagged flickers, blank frames, invalid captures or browser errors.

| Renderer and viewport | Frames before → after | Cuts before → after | Active median, before → after | Intervals over 50 ms |
| --- | ---: | ---: | ---: | ---: |
| [GTX 1660, 1440 × 900](motion/gtx-1440x900.json) | 2,868 → 2,880 | 0 → 0 | 59.9 → 59.9 FPS | 0 → 0 |
| [GTX 1660, 390 × 844](motion/gtx-390x844.json) | 2,925 → 2,922 | 0 → 0 | 59.9 → 59.9 FPS | 0 → 0 |
| [SwiftShader, 1440 × 900](motion/swift-1440x900.json) | 1,056 → 1,026 | 4 → 7 advisory | — | — |
| [SwiftShader, 390 × 844](motion/swift-390x844.json) | 1,865 → 1,900 | 0 → 1 advisory | — | — |

For the hardware rows the FPS value is the lowest of the 18 per-scenario active medians. The two software runs sample fewer rendered frames, so their cut counts are reported as advisory. Touch input and the mobile viewport ran on Windows. Native iPhone Safari, mobile thermals and sustained frame rate on an iPhone 12 remain unverified. [Previous production evidence](../smoothness/README.md)

The following cold browser transfers include the selected poster, optional scene art, decoders, the shared lawn module and their measured response overhead. Both enhanced homepage profiles requested zero optional 3D resources before the first WebGL draw. Afterward the mid profile requested 19 resources and high requested 30. [Per-resource inventory](loading.json)

| Detail tier | Before | After | Change |
| --- | ---: | ---: | ---: |
| Low, desktop save-data | 91,106 B | 88,074 B | −3,032 B |
| Mid, phone viewport | 1,044,277 B | 1,402,302 B | +358,025 B |
| High, desktop | 2,950,737 B | 2,177,408 B | −773,329 B |

Thirteen production checks at portrait, tablet and desktop sizes covered display densities from 1× to 3×. Each loaded a single poster. At the two specified 1× acceptance sizes, the mean absolute difference from the settled canvas was 4.42 out of 255 on desktop and 2.74 on the phone viewport after downsampling both to 200 pixels wide. The 412 × 823 crop, between authored camera sizes, measured 8.12 against 8.93 previously.

All 136 desktop and 131 touch control actions passed. The Studio checks passed 15/15. The lightweight embeds passed on the homepage, ADU page and garage page. The size/option geometry, held-slider reversal, concurrent light/size input, label continuity, floor-plan interruption, reduced-motion and WebGL recovery checks passed. Windows WebKit passed the normal and reduced-motion view tests. The TypeScript check, GLB bitmap lifetime test, five static geometry/shader checks, production build with copy lint and all 154 sitewide image-sizing checks passed.

### Lighthouse

Each table entry is the median of three cold Chromium Lighthouse runs on local production previews. After the initial measurement, two paired runs reversed the build order. The independent baseline rebuild reproduced all 51 historic homepage request filenames, response statuses and decoded lengths. The final Cycles image correction changed the Studio's social metadata. All 211 measured runtime, material and poster files and the homepage HTML were byte-identical between the motion-tested and final builds. [Results from each run](lighthouse.json)

| Page and profile | Performance before → after | Largest contentful paint, ms | Total blocking time, ms |
| --- | ---: | ---: | ---: |
| Homepage, desktop | 100 → 100 | 306 → 314 | 0 → 0 |
| Homepage, mobile | 98 → 99 | 962 → 964 | 141 → 118 |
| Studio, desktop | 92 → 85 | 474 → 492 | 223 → 334 |
| Studio, mobile | 77 → 76 | 1,376 → 1,468 | 1,069 → 1,147 |

The standalone Studio had lower median cold-load scores. Its desktop range was 79–94 before and 81–97 after. In the first additional pair Lighthouse measured 92 before and 81 after, and in the reversed pair it measured 97 after and 79 before. A roughly 200 ms unattributed main-thread task appeared on both versions, before optional art requests began. These samples establish the measured spread but do not identify a particular asset as the cause.
