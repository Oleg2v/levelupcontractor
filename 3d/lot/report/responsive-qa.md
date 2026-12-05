# Lot planner · responsive verification

Production application revision [cc64492](https://github.com/Oleg2v/levelupcontractor/commit/cc64492d915c043da6990ce3adfbeaee32b530b9). Tests used a local Astro production preview. Each contact sheet contains eleven scene captures and all eight parcel fixtures.

## Full flow across twelve viewports

| Viewport and screenshots | Fixture passes | Scene captures | Motion frames | Blank | Flicker | Calls per model | Map handoff (CSS px) | Consultation PNG (bytes) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [320 × 568](screens/320x568.webp) | 8 | 11 | 176 | 0 | 0 | 15, 18 | 0.000 | 149,035 |
| [360 × 800](screens/360x800.webp) | 8 | 11 | 188 | 0 | 0 | 15 | 0.000 | 188,067 |
| [390 × 844](screens/390x844.webp) | 8 | 11 | 106 | 0 | 0 | 15 | 0.000 | 189,387 |
| [430 × 932](screens/430x932.webp) | 8 | 11 | 119 | 0 | 0 | 15 | 0.000 | 194,597 |
| [667 × 375](screens/667x375.webp) | 8 | 11 | 171 | 0 | 0 | 15, 18 | 0.000 | 184,529 |
| [844 × 390](screens/844x390.webp) | 8 | 11 | 124 | 0 | 0 | 15, 18 | 0.000 | 150,533 |
| [768 × 1024](screens/768x1024.webp) | 8 | 11 | 116 | 0 | 0 | 15, 18 | 0.000 | 136,002 |
| [1024 × 768](screens/1024x768.webp) | 8 | 11 | 91 | 0 | 0 | 15 | 0.000 | 175,138 |
| [1280 × 720](screens/1280x720.webp) | 8 | 11 | 90 | 0 | 0 | 15 | 0.000 | 127,532 |
| [1440 × 900](screens/1440x900.webp) | 8 | 11 | 83 | 0 | 0 | 15 | 0.000 | 137,785 |
| [1920 × 1080](screens/1920x1080.webp) | 8 | 11 | 78 | 0 | 0 | 15, 18 | 0.000 | 195,786 |
| [2560 × 1440](screens/2560x1440.webp) | 8 | 11 | 68 | 0 | 0 | 15 | 0.000 | 179,681 |

The 96 fixture runs covered exact fit clearances, recorded property facts, accessible announcements, keyboard movement, and label bounds and intersections. The 96 motion scenarios produced **1,410 composite frames**. They covered arrival, dragging along a boundary, invalid drop and return, turning, resizing, garage conversion, top view and back, and sunlight. Captures used a software renderer. The meter also checked black canvas coverage independently of overlaid labels. The highest proportion of pixels below 19/255 luminance was 2.8125% of the model surface. The black-frame threshold was 95%. Handoff measures disagreement between corresponding projected parcel vertices at the change of camera.

On the preceding responsive revision, the first motion pass captured 965 frames. In one four-frame recording at 1024 × 768, the camera had already been told to return to orbit before the compositor supplied an overhead frame. The meter flagged the intended reversal. The corrected meter waits for each camera angle and for the selected garage to render before issuing the return command. On that revision both round trips were repeated at every size, producing 256 frames in 24 repeated scenarios. The final application revision then received a fresh full matrix. Each leg required at least three frames. The same flicker and blank-frame thresholds applied across the full sequence. [Captured round trips](motion-round-trips.webp) · [Per-action measurements and first-pass flags](motion-evidence.json)

## What the expanded check found

- Two full-resolution screen captures exposed first-paint defects. At 1920 × 1080, attaching an opaque WebGL canvas could expose its black buffer before the first model draw. The stage now draws the first scene before exposing the canvas. At 2560 × 1440, the opening Valley print could end inside the screen. Its north-up opening zoom now derives from the geographic extent and the actual camera padding. [Before and after at both widths](first-paint.webp)
- Short phone viewports could open below the address field or cut off the model and consultation button. The short landscape layout now shows the field and poster together, keeps the parcel in view and lets the inspector scroll independently. The tablet portrait entry shows the full proposed ADU.
- Safari’s WebKit engine can report a visual viewport change before the form finishes laying out. The address list now tracks the field’s actual bounds and the bottom of the fixed navigation. Six consecutive keyboard-sized viewport transitions kept the first result inside the visible list and tappable.
- The house annotation could cover the ADU roof in a short viewport. Annotations now reserve the building’s projected bounds while it moves, lands, turns or changes size. On the missing-height case the house, setback and three dimension labels cleared the rendered model by at least 4.1 CSS px at 844 × 390, 4.5 px at 390 × 844 and 4.3 px at 1440 × 900. [Before and after](landscape-labels.webp)
- With reduced motion and a slow County response, the homeowner now keeps the address and manual-entry controls. The regular flight announces the delayed records and offers manual entry. A second search cancels the older lookup. Browsers without WebGL 2 get an explanation and a keyboard-accessible consultation link.
- The permit-office link now has a larger touch target. The map and model expose appropriate semantics to assistive technology.

## Additional checks

- The final map captures used public OpenFreeMap data retained from the live authoring runs. Some intermediate tiles returned HTTP 503 from the upstream service. The affected captures, with unavailable response counts in parentheses, were 1920x1080 (6), 2560x1440 (7). At 1920 × 1080, available public vectors still showed the street. At 2560 × 1440, the street capture included registered County geometry. Both flows reached the model, editing controls and consultation. Provider failures are recorded separately from application errors.
- Resized an active scene through 27 additional CSS viewport sizes, including 375 × 667, 568 × 320, 1366 × 768, 3440 × 1440 and 3840 × 2160. The edited 790 sq ft, two-story, three-bedroom plan and its position survived, the canvas stayed within the viewport, the inspector remained visible and the document had no horizontal overflow. These 27 sizes received a layout and state check. The table above identifies the sizes that received the complete scenario matrix.
- At 3840 × 2160 and 5120 × 1440, all four edges had at least 1.99 CSS px of map coverage beyond the viewport, independent center error was below 0.008 px, and the handoff measured 0.000 px. The 5120 px case was a focused map test. Across the twelve full-flow sizes, 24 first-frame checks inspect canvas visibility and color on attachment, and the result of drawing the first parcel and replacing it. The map test measures the projected raster against all four viewport edges and checks the Valley center against its geographic coordinates.
- Ran axe’s WCAG A/AA rules across the arrival, manual form, manual model, detached controls, garage, tight-fit view, consultation, invalid form and receipt. There were zero automated violations in 108 audits. These audits measured the settled states. The first 320 × 568 receipt scan sampled the shared text fade at 1.51:1 contrast. The repeated scan waited for its text to reach full opacity and passed. Some visual and screen-reader criteria require human or device testing.
- Chromium 153, Firefox 155 and WebKit 26.6 completed the sample and manual flows at 1440 × 900 and 390 × 844. Each changed the ADU size, opened the consultation with a PNG and returned focus after dismissal. [Desktop captures](engines/desktop.webp) · [Phone captures](engines/phone.webp). iPhone-class and tablet touch profiles at DPR 3 and 2 retained a two-story edit when rotated and correctly attached a subsequent garage conversion. Across six browser/profile combinations, all twelve model canvases submitted a draw before becoming visible.
- Tested no match, unavailable geocoding, slow or missing parcels, unrecorded building heights, absent footprints, late responses, reduced motion and manual entry. A synthetic submission showed the local demo receipt. Address and parcel identifiers stayed out of URLs, analytics events and browser storage. The supplied form has no production submission endpoint.
- Native software WebGL selected the low tier, rendered the sample in 13 draw calls with shadows off, and produced a usable consultation PNG. The hardware-only 58 fps threshold, long-frame/cut measurements, physical iOS/Android keyboards and native VoiceOver/TalkBack remain unverified. The site was tested on Linux browsers and emulated viewports.

The previously reported five live LA County address flows and the Ventura manual fallback are documented in the PR. The primary CAMS geocoder returned HTTP 403 from this environment. The live-record fallback and the controlled street-interpolation case were tested separately.

## Production Lighthouse and transfer size

Chrome ran six cold Lighthouse audits against the local production build. The baseline uses the original base branch for the homepage and Studio and implementation step 2 for the bare planner. Scores are Performance / Accessibility.

| Page | Profile | Baseline | Current | CLS | LCP (s) | Total blocking time (ms) |
|---|---|---:|---:|---:|---:|---:|
| Lot planner | mobile | 100 / 100 | 100 / 100 | 0 | 1.281 | 37 |
| Lot planner | desktop | 100 / 100 | 100 / 100 | 0 | 0.290 | 0 |
| Homepage | mobile | 100 / 100 | 100 / 100 | 0 | 0.946 | 18 |
| Homepage | desktop | 100 / 100 | 100 / 100 | 0 | 0.275 | 0 |
| Studio | mobile | 71 / 100 | 71 / 100 | 0.000073 | 1.807 | 2157 |
| Studio | desktop | 71 / 100 | 71 / 100 | 0.000009 | 0.366 | 1007 |

Transmitted HTTP response bodies for a fresh load, in bytes. Each subsequent row is additional traffic. The sample and the live lookup were separate runs. The live example used the public Fallbrook office address. The phone used DPR 3.

| Stage | Desktop | Phone |
|---|---:|---:|
| Initial page | 169,461 | 184,339 |
| Intent or idle module warming | 468,371 | 468,371 |
| Open sample and place ADU | 41,467 | 41,467 |
| Live lookup through placement | 2,282,002 | 1,192,126 |
| ↳ Planner assets and worker | 516,633 | 516,633 |
| ↳ County responses | 17,172 | 17,226 |
| ↳ OpenFreeMap tiles and TileJSON | 1,748,197 | 658,267 |

The initial, intent and sample rows are from the final revision. The four live rows are the most recent completed cold live run, on [1985871](https://github.com/Oleg2v/levelupcontractor/commit/1985871065cc169a7efe6240b4aac2e1b0025bdf). Repeating the public-address lookup on the final revision returned HTTP 503 from the County suggestion endpoint.

Live tile bytes depend on the flight, screen dimensions, cache and upstream service. Headers were excluded.

The full Astro build and copy lint passed for 156 routes. All 156 site image-sizing tests, 22 pure-module tests, 66 Studio-lite checks and 15 Studio verification checks passed. The project 3D TypeScript check exited cleanly.

## Reproduce against a local production preview

```bash
npm run build
npx astro preview --host 127.0.0.1 --port 4399
```

In a second shell:

```bash
# Full viewport matrix from the table
VP=matrix node 3d/tools/lot/check.cjs
VP=matrix LIVE_MAP=1 node 3d/tools/lot/scenes.cjs
VP=matrix node 3d/tools/lot/motion.cjs
VP=matrix node 3d/tools/lot/responsive.cjs
# Targeted recovery, labels, touch, and WebKit keyboard checks
VP=844x390,390x844,768x1024,1440x900 node 3d/tools/lot/recovery.cjs
VP=844x390,390x844,768x1024,1440x900 node 3d/tools/lot/selection.cjs
node 3d/tools/lot/labels.cjs
node 3d/tools/lot/device.cjs
node 3d/tools/lot/keyboard.cjs
node 3d/tools/lot/breakpoints.cjs
VP=matrix node 3d/tools/lot/first-paint.cjs
# Use an existing axe-core installation or set AXE_PATH to its axe.min.js
VP=matrix node 3d/tools/lot/accessibility.cjs
```

The WebKit check requires the Playwright WebKit browser and its system libraries. The scene captures use controlled County responses and OpenFreeMap tiles. Test output goes to the ignored cache.
