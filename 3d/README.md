# ADU Studio 3D: brief

The 3D configurator ("ADU Studio") has to become a premium product. Think of an Awwwards Site of the Day winner, at the level of the best car and real-estate configurators. That means it looks like the Blender still in `3d/reference/adu-look-blender.jpg`, every change moves smoothly, nothing ever flickers, and it holds 60 fps.

Read this file and `/AGENTS.md` before touching code. Everything needed to run, see and measure the studio is in this folder.

## 1. What the owner sees today (and why this exists)

These are the owner's words, after using the current version:

- Switching options is janky.
- The house stretches badly when the size changes.
- Something flickers.

None of this may be left in the result. "Works" is not the bar; "feels expensive and calm" is.

The suspects below come from reading the code. They are **not confirmed causes**. Measure first (section 5), then fix what the measurements show.

- **Dissolve between designs** (`src/components/studio/scene/stage.ts`, `hold()` / `unveil()`).
  - A 2D-canvas still of the last frame is laid over the WebGL canvas and faded out in 280 ms.
  - Above 1200 px the still is half resolution, so sharpness can pop.
  - The camera glides while the still fades, which can show two misaligned images.
- **Full rebuild on every change.** `scene/build.ts` and `scene/batch.ts` rebuild every buffer ("one buffer per material") and dispose the old ones. There is no in-between state, so a size change can only jump or be faked with a scale.
- **Shadows drawn once per change.** The shadow map is rendered after the rebuild, so shadows can appear one frame late.
- **Camera refit.** `fit()` / `fitBox()` glide on their own timing while the geometry jumps.
- **HTML labels re-created on every rebuild.** `setLabels()` creates the pills at opacity 0 and places them again.
- **Coplanar faces.** Trims, the slab edge and openings are built from boxes, which can z-fight at some angles and distances.
- **Poster to live canvas swap.** This happens on the homepage section (`lite.ts`) and on the studio page (`Studio.astro`, `.st-poster`).

On SwiftShader (headless, software GL), `3d/tools/motion.cjs` currently finds no A-B-A flicker. The owner sees it on real devices, so test on a real GPU too (`REAL_GPU=1`, see section 5), and in Safari/WebKit if you can (`npx playwright install webkit`).

## 2. Definition of done

Each item below is checked; nothing is "probably fine".

**Motion**
- `node 3d/tools/motion.cjs` passes, with 0 flicker and 0 blank frames in every scenario. It must pass:
  - at 1440x900 and at `VP=390x844`;
  - with SwiftShader, and with `REAL_GPU=1` on a machine that has a GPU.
- **Size changes morph.** Walls lengthen, the roof follows, and windows and doors slide to their new places at their real size.
  - Never a uniform scale or stretch of the whole house.
  - Never stretched textures: texture density stays constant (world-space UVs), with no swimming.
  - Dragging the size slider follows the finger frame by frame.
- **Every other change** (type, roof, stories, bedrooms, options, finish level, view, day/dusk) has a designed transition.
  - 350 to 700 ms, ease-out.
  - Interruptible: a new change mid-way continues from where things are. No restart, no snap back.
  - With reduced motion: a short crossfade (at most 150 ms), never a jump cut.
- **The camera refits** on the same curve as the geometry. The model stays inside the clear part of the view (the existing `insets` / `avoid()` logic). No cuts.
- **Labels** (HTML pills) never pop. They fade or slide, follow their 3D point on every frame, and never overlap each other or the UI.

**Performance**
- 60 fps target. The median frame during orbit and during transitions is at least 58 fps on a 2020+ laptop GPU and an iPhone 12 class phone.
- With `REAL_GPU=1`, `long` is 0 for every scenario after the first one.
- No hitch on the first change: compile shaders before the first reveal, e.g. `renderer.compileAsync`.
- Weak devices still work fully, with a simpler look and the same smoothness rules. This covers the existing `glTier()` low tier, the software renderer path (`soft`), and WebGL context loss.

**Look**
- The default design, seen from the default camera, reads like `3d/reference/adu-look-blender.jpg`. That still was styled after Level Up's real built ADUs. The photos are in the repo:
  - `src/assets/photos/site/gallery/adu/`, for example `1823-4-2-adu.jpg`, `2551-adu-gallery-11.jpg`, `2555-adu-gallery-16.jpg`;
  - `src/assets/photos/work/g-adu-exterior.webp`;
  - `src/assets/photos/services/adu-orange-tree.jpg`.
- `3d/reference/studio-now.jpg` is the current look, for comparison.
- **First view.** A still is on screen at once: the existing poster, or a new one rendered with `3d/blender/render_look.py`. The live 3D then fades in over it with the exact same camera, so nothing jumps.

**No regressions**
- `npm run build` passes, including the copy lint.
- `node 3d/tools/checks/lite.cjs` and `node 3d/tools/checks/verify.cjs` pass.
- No console errors.
- **Homepage loading must not get worse.** Run Lighthouse (mobile and desktop) on `/` before and after your change and report both. Heavy 3D assets load only after the section is near the viewport and the first frame is drawn, never during page load.

## 3. Visual direction

The house stays procedural. It is built from the design state (`state.ts` → `layout.ts` / `openings.ts` / `furnish.ts` → `scene/build.ts`). Do **not** replace it with a static model: every option changes it.

Around it, and in its materials, raise the quality to the reference:

- **Light.**
  - An environment map for image-based light, from a Poly Haven HDRI, prefiltered (PMREM). Keep it small: 1k is plenty for light.
  - One sun with soft shadows that never pop.
  - Ambient occlusion where cheap: contact shadows under the house, or a baked AO ground decal.
- **Tone.** Filmic tone mapping (AgX or ACES), correct sRGB output, antialiasing. Dusk mode keeps working: warm windows, lanterns, deep blue sky.
- **Materials** (PBR, from the reference):
  - light-gray smooth stucco;
  - white vinyl window and slider frames;
  - low gray architectural shingles;
  - a dark entry door with frosted strips;
  - broom-finish concrete;
  - mulch beds;
  - a horizontal cedar fence;
  - CMU block walls;
  - grass.
  Textures should be compressed (KTX2/Basis) and tiled in world space.
- **Plants and props.** Poly Haven models as optimized GLB (meshopt or Draco), for example the orange tree, shrubs and the patio set. They are instanced where repeated, and LOD or impostors on phones. Use an instanced or shader lawn, not a flat green plane, on the high tier only.
- **Tiers.** High (desktop or good GPU) gets everything. Mid gets no AO and fewer plants. Low (`glTier()` low, `soft`, or save-data) is close to today's look, made smooth.
- **Asset budget.** Extra bytes on top of today, loaded lazily and cached immutably:
  - at most about 4 MB on desktop high tier;
  - at most about 2 MB on phones.
  Report the real numbers.
- **Assets.** Poly Haven assets are CC0, so they can ship. Fetch them with `3d/blender/fetch_assets.py`, then convert and compress them into `public/` (or `src/assets/`) only in their final, web-ready form. Never commit raw downloads, `.blend` or `.hdr` files.

## 4. Where things are

| Path | What |
|---|---|
| `src/pages/design-your-adu.astro`, `src/components/sections/Studio.astro` | the full studio page and its markup |
| `src/components/studio/ui.ts` | full studio controller: panel, views, modes, URL state, debug hook |
| `src/components/studio/lite.ts` + `src/components/sections/Configurator.astro` | the short "Design your ADU" section on `/`, `/adu-contractor-los-angeles/`, `/garage-conversion-los-angeles/` (outside view only, light engine `scene/core`) |
| `src/components/studio/state.ts`, `data.ts`, `rules.ts`, `sb9.ts`, `site.ts` | the design state and its rules (sizes, caps, what is allowed) |
| `src/components/studio/layout.ts`, `openings.ts`, `furnish.ts`, `plan.ts` | room layout, windows and doors, furniture, the 2D floor plan |
| `src/components/studio/scene/stage.ts` | renderer, lights, camera, render loop, dissolve, labels |
| `src/components/studio/scene/build.ts`, `batch.ts`, `multi.ts`, `inside.ts` | geometry: Builder, boxes, prisms, multi-building lots, interior |
| `src/components/studio/scene/materials.ts`, `textures.ts` | the material table and procedural textures |
| `src/components/configurator/widgets.ts` | `glTier()`, sliders and other shared widgets |
| `src/scripts/motion.ts`, `src/scripts/lazy.ts` | GSAP setup and easing tokens; lazy loading helpers (`whenNear`) |
| `src/components/studio/tags.css`, `studio.css` | labels and studio styles |
| `3d/blender/render_look.py` | builds the reference scene in Blender from the studio's numbers and renders it (Cycles) |
| `3d/blender/fetch_assets.py` | downloads the Poly Haven models, textures and HDRI it uses |
| `3d/tools/motion.cjs` | the flicker and jank meter (section 5) |
| `3d/tools/dump-scene.cjs` | dumps the live scene (meshes, materials, camera) to JSON |
| `3d/tools/fakegpu.js` | init script that lets SwiftShader take the GPU path (otherwise the studio picks its software fallback) |
| `3d/tools/checks/lite.cjs`, `checks/verify.cjs` | regression checks for the section and the studio |

**Debug hooks.**
- Open any page with `?studio-debug`.
- The full studio exposes `window.__studio`, with these members: `state`, `set(key, value)`, `setView('out'|'in'|'plan')`, `setMode(dusk: boolean)`, `stage`.
- `stage` gives you `stage.scene`, `stage.camera`, `stage.renderer`, and `stage.mats.made` (a Map from material name to material).
- The homepage section exposes `window.__aduLite`.

## 5. How to run and measure

```bash
bash 3d/setup.sh                                          # once (WITH_BLENDER=1 for Blender + assets)
npx astro dev --host 127.0.0.1 --port 4321                # iterate here (runs in the background)
export BASE=http://127.0.0.1:4321
node 3d/tools/motion.cjs                                  # all scenarios, 1440x900, SwiftShader
VP=390x844 node 3d/tools/motion.cjs                       # phone size
REAL_GPU=1 node 3d/tools/motion.cjs                       # on a machine with a GPU: adds cut + long-frame numbers
node 3d/tools/checks/lite.cjs                             # section regression check (all pages, both sizes)
node 3d/tools/checks/verify.cjs                           # studio regression checks on the GPU path
```

For the final numbers, check the production build too. Run `npm run build`, then `npx astro preview --host 127.0.0.1 --port 4399`, then the same tools with `BASE=http://127.0.0.1:4399`. The first build on a fresh machine takes about an hour (image variants, cached afterwards; see `/AGENTS.md`), so start it early in the background.

`motion.cjs` records every composited frame (Chrome DevTools screencast) while it:
- drags the size slider;
- switches views, day/dusk, the type, the roof and bedrooms;
- orbits the model.

It saves the frames to `3d/.cache/motion/<scenario>/` and a report to `3d/.cache/motion/report.json`. Look at the frames themselves, not only the numbers: a transition can pass the meter and still look cheap. Add scenarios when you add transitions (porch/deck options, stories, Two ADUs, SB 9).

**Rules for the measurement setup:**
- **Every headless check must use the GPU path:**
  - flags `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`;
  - the `fakegpu.js` init script.
  Without them the studio rightly decides it is on a software renderer and turns transitions off.
- **The site uses Lenis for smooth scroll.** Scroll with `window.__lenis.scrollTo(y, { immediate: true, force: true })`, not `window.scrollTo`.
- **SwiftShader is slow** (a few fps at 1440 px). Timings there mean nothing, so only flicker and blank frames count. Smoothness and fps need a real GPU.

**Blender reference** (optional):

```bash
3d/.cache/venv/bin/python -I 3d/blender/render_look.py 3d/.cache/assets 3d/.cache/look.png preview   # ~1 min, 800x500
3d/.cache/venv/bin/python -I 3d/blender/render_look.py 3d/.cache/assets 3d/.cache/look.png final     # 1600x1000, 128 samples, CPU: slow
```

The Blender scene uses the default detached ADU (800 sq ft, gable roof) with its real wall openings. It is also the place to bake light (AO, shadows) for the ground, or to render posters per type.

## 6. Order of work

Make one commit per step, run the checks before each, and keep the site working after every commit.

1. **Measure.** Run every check and `motion.cjs` (both sizes, SwiftShader and real GPU if you have one). Keep the reports as the "before".
2. **Calm the current scene.** Find and remove every flicker, pop and jump the measurements and your own eyes find, without new visuals yet. The suspects in section 1 are the place to start.
3. **Real transitions.**
   - Size morph: interpolate the dimensions, keep features at real size, world-space UVs.
   - Part-level transitions for options, type, roof and stories.
   - Camera on the same curve.
   - Labels that glide.
   - Interruptible everywhere.
4. **The look.** Light, materials, plants and props by tier, lazy and cached. A new poster per type if useful (Blender).
5. **Polish and prove.**
   - Phone and desktop screenshots of every view and mode.
   - `motion.cjs` at both sizes.
   - Lighthouse before and after on `/` and `/design-your-adu/`.
   - Asset bytes per tier.
   - A short report of what changed and what is left.

## 7. Report

Finish with a report:
- what changed, file by file;
- the numbers, before and after:
  - motion report;
  - fps on a real GPU, if you had one;
  - Lighthouse;
  - added bytes per tier;
- screenshots: before and after, same camera, 1440x900 and 390x844;
- anything you could not verify, said plainly.
