# Lot planner verification after the responsive audit

The final application is [86b73db](https://github.com/Oleg2v/levelupcontractor/commit/86b73dbafcc31dd1c859f3c0588894364b396820). The full interaction matrix ran on [48a1e66](https://github.com/Oleg2v/levelupcontractor/commit/48a1e668a7d848c4526bf33b539f61829c884d92) in a local production preview.

The additional pass exercised the public address field, inspector and consultation form through ordinary page controls. The eight anonymized parcels were also loaded directly to check geometry, verdicts and clearances against their expected values.

## First paint on a wide display

At 2560 × 1440 an arrival screenshot showed the empty paper background where the example model belonged. The production image loaded eagerly and the browser reported the poster as its largest contentful paint. Under load, the compositor still captured a plain background immediately before the detailed image. Holding back the full image made that state reproducible at four sizes.

The final HTML embeds an 862-byte rendering of the same model behind the full image. Both use the same centered crop. Across 12 viewport sizes, plus a desktop run with JavaScript disabled, the poster remained recognizable with the complete image response intentionally withheld. Releasing the full response changed detail with zero measured movement of the frame or its subject. The miniature required zero additional requests. It added 1,180 transferred bytes to the initial response. The pending and decoded model compared at 3.45–4.09 RMS luminance levels on a 0–255 scale after downsampling. [Before, pending full image, and decoded](follow-up/poster.webp)

Only the planner HTML changed between the interaction-tested build and the final build. Of 4,732 generated files, 4,731 were byte-identical. Removing the new style attribute from the planner HTML reproduced the previous file exactly. The final HTML SHA-256 begins with `197c58aa`. Final planner loading measurements are below.

## Findings and fixes

| What went wrong | Verified behavior after the change |
|---|---|
| A known address point outside any parcel could pick a different property nearby and label it an exact match. A slow suggestion could reopen after the user left the field. | An unmatched point offers manual entry. A street-level estimate requires explicit confirmation of the suggested or a neighboring parcel before the planner can attach that property to a consultation. Leaving the combobox cancels pending suggestions. |
| A failed optional street-centerline request prevented the surveyed parcel and buildings from loading. | The surveyed model remains available. A later lookup can retry the missing layer. |
| Choosing a neighboring parcel depended on a pointer. At 400% browser zoom, the confirm control could be clipped. | The native picker lists neighbors by distance and direction from the suggested parcel. Arrow keys preview the choice. Enter confirms it and moves focus to the selected model. The compact zoom layout can scroll vertically. |
| The renderer showed open courtyards, but the placement solver treated them as solid walls, and garage conversion area included the opening. | Placement respects inner walls and measures clearance to them. Conversion uses the net surveyed area and requires the footprint to lie on the selected parcel. A garage on a parcel line remains eligible. |
| Reaching +180° sent the rotation slider back to its opposite end. Rotating after a size edit could leave an invalid proposal without a way to find a fitting position. | Both endpoints remain usable. A homeowner can find a fitting position for the same 790 sq ft design after a turn puts it inside the setback. |
| Rapidly closing and reopening a consultation could dismiss the new form. Starting over lost the original project summary. A lost graphics context could attach a fully transparent PNG. | The reopened form keeps its own focus and attachment. Starting over restores the project summary. While graphics are interrupted, a contact link stays available. After recovery, the form captures a fresh visible image of the edited plan. |

The real-address runs used official County records. Controlled failure cases, courtyard geometry and street-level selections used synthetic or anonymized data. No homeowner identifiers appear in this report.

## Address and consultation

Five live address searches completed on the interaction-tested revision, including the Fallbrook office, the Burbank office and three anonymized residential properties. Each reached a model with the official parcel, buildings, neighbors and a placement verdict. The final poster revision repeated the public Fallbrook lookup on both phone and desktop. A sixth address in Ventura County reached the manual planner without sending a County query. When the primary geocoder returned HTTP 403, the application could still identify the property through the County Assessor’s official parcel index. When only the optional street geometry failed, the planner could still use the recorded parcel and buildings. The supplied data probe also requested the five official parcel identifiers and returned geometry for each. The live street-interpolation response remains unverified. Controlled responses exercised an unmatched exact point, an uncertain street location, and selection of a different parcel.

On the narrow, phone and desktop layouts, tests compared the AIN attached to the form with the parcel actually selected, for both accepting and correcting the suggestion. At native Chrome zoom of 400%, the map and both confirmation controls remained accessible by scrolling and keyboard at a logical 320 × 203. [Parcel confirmation at 400%](follow-up/zoom.webp)

WebKit 26.6 and Firefox 155 each completed the consultation flow at 390 × 844 and 1440 × 900. Closing and immediately reopening the form kept one dialog with focus inside. Starting over cleared contact fields and restored the plan summary. In all four runs the original and edited PNGs were visibly different. After deliberate WebGL context loss and restoration, the fresh capture matched the edited PNG byte for byte. Edited attachments ranged from 146,616 to 198,370 bytes. [Original and edited plan captures across engines](follow-up/consultation.webp)

## Screen-by-screen results

Each gallery follows the address search, flight, rising buildings, parcel confirmation, preview of a neighboring parcel, ADU placement and editing, manual planning and consultation. County responses for these captures were controlled. The flight used public OpenFreeMap data. Fixture checks compared the same eight real, anonymized parcels at all twelve sizes.

| Viewport and screenshots | Fixtures passed | Scene captures | Map-to-model handoff (CSS px) | Consultation PNG (bytes) |
|---|---:|---:|---:|---:|
| [320 × 568](follow-up/320x568.webp) | 8 | 12 | 0.000 | 149,035 |
| [360 × 800](follow-up/360x800.webp) | 8 | 12 | 0.000 | 188,067 |
| [390 × 844](follow-up/390x844.webp) | 8 | 12 | 0.000 | 189,387 |
| [430 × 932](follow-up/430x932.webp) | 8 | 12 | 0.000 | 194,597 |
| [667 × 375](follow-up/667x375.webp) | 8 | 12 | 0.000 | 184,529 |
| [844 × 390](follow-up/844x390.webp) | 8 | 12 | 0.000 | 150,533 |
| [768 × 1024](follow-up/768x1024.webp) | 8 | 12 | 0.000 | 136,002 |
| [1024 × 768](follow-up/1024x768.webp) | 8 | 12 | 0.000 | 175,138 |
| [1280 × 720](follow-up/1280x720.webp) | 8 | 12 | 0.000 | 127,532 |
| [1440 × 900](follow-up/1440x900.webp) | 8 | 12 | 0.000 | 137,785 |
| [1920 × 1080](follow-up/1920x1080.webp) | 8 | 12 | 0.000 | 195,786 |
| [2560 × 1440](follow-up/2560x1440.webp) | 8 | 12 | 0.000 | 179,681 |

The final application repeated the desktop and phone scene galleries, as well as the 2560 × 1440 sequence with public tiles disabled. All 12 profiles in the full matrix showed the public vector streets and a registered handoff. Each confirmed the keyboard preview with no lookup until selection, a 44 CSS px select and confirmation button, and zero horizontal overflow. The model used up to 18 draw calls. All 144 scene screenshots and 96 fixture screenshots were visually reviewed.

## Recorded motion

The meter captured a touch profile at 390 × 844 and a pointer profile at 1440 × 900. It checked the model surface for blank, black and alternating frames. The galleries include every captured frame, with sequence numbers.

| Action | [Phone frames](follow-up/motion-390x844.webp) | [Desktop frames](follow-up/motion-1440x900.webp) |
|---|---:|---:|
| Arrival | 20 | 21 |
| Drag against a boundary | 18 | 19 |
| Invalid drop and return | 22 | 19 |
| Rotate | 6 | 4 |
| Resize | 8 | 5 |
| Garage conversion and return | 16 | 8 |
| Top view and return | 17 | 7 |
| Sunlight | 7 | 4 |
| **All frames** | **114** | **87** |

The meter found zero blank, black or flicker flags in 201 frames. The maximum dark coverage was 2.30% of the model surface (black-frame threshold 95%). On the phone, garage conversion and return produced 7 and 9 frames, and the camera round trip produced 7 and 10. The desktop captured 4 and 4 for the garage, and 3 and 4 for the camera. Visual review found that the seven desktop top-view round-trip frames showed only the two endpoint angles. The phone capture included intermediate angles. These recordings cannot establish how smooth the intervening movement was. Hardware frame timing was unavailable.

## Loading and performance

Cold Lighthouse runs against the production preview, with no other browser tests running on the worker. Scores are Performance / Accessibility.

| Page | Profile | Baseline | This pass | LCP (s) | TBT (ms) | CLS |
|---|---|---:|---:|---:|---:|---:|
| Planner | Phone | 100 / 100 | 100 / 100 | 1.295 | 75 | 0 |
| Planner | Desktop | 100 / 100 | 100 / 100 | 0.289 | 0 | 0 |
| Homepage | Phone | 100 / 100 | 100 / 100 | 0.946 | 14 | 0 |
| Homepage | Desktop | 100 / 100 | 100 / 100 | 0.273 | 9 | 0 |
| Studio | Phone | 71 / 100 | 74 / 100 | 1.882 | 1,490 | 0.000073 |
| Studio | Desktop | 71 / 100 | 72 / 100 | 0.367 | 900 | 0.000009 |

The planner baseline was its bare page at implementation step 2. The homepage and Studio baselines came from the original base branch.

| Transmitted response bodies in bytes | 1440 × 900 | 390 × 844 |
|---|---:|---:|
| Initial page | 171,359 | 186,237 |
| Additional modules warmed on intent or idle | 468,963 | 468,963 |
| Additional data to place the sample ADU | 42,265 | 42,265 |
| Additional traffic for the live Fallbrook lookup through placement | 1,698,555 | 1,237,555 |
| ↳ Application assets and map worker | 517,454 | 517,454 |
| ↳ County responses | 17,216 | 17,216 |
| ↳ OpenFreeMap tiles and TileJSON | 1,163,885 | 702,885 |

Sample and live figures came from separate cold sessions. The four final runs each verified the same 197c58aa production HTML. Chrome NetLog counts transmitted body bytes and excludes headers. The live totals depend on the viewport, flight and tiles the provider serves.

## Regression scenarios

- At all twelve viewport sizes the rotation slider accepted both endpoints. A homeowner could move the rotated design back inside the buildable area while keeping its 790 sq ft floor area.
- Across the same twelve Chromium profiles, opening the consultation immediately after editing, closing and reopening it, and restoring a lost WebGL context each produced the same edited image. The two-story, three-bedroom plan retained its 72° rotation. A separate before-and-after comparison confirmed that the image changed when the model did.
- The address recovery suite ran fourteen groups on each of four profiles, from phone portrait and landscape to tablet and desktop. It covered late replies, competing searches, missing layers and heights, optional roads, reduced motion, manual entry, and the local consultation receipt. Its rendered plan attachments were 135,177–176,600 bytes.
- On both required viewports a controlled building courtyard accepted the detached ADU and returned 9,700 sq ft of open yard. The garage-conversion inspector and consultation both reported 600 sq ft of roofed area.

## Site and accessibility checks

The production build and copy lint completed for 156 routes. All 156 image-sizing checks, 25 pure module tests, 66 Studio-lite checks and 15 Studio verification checks passed. The 3D TypeScript check exited cleanly. The screen matrix ran nine axe 4.14.1 scans per viewport, covering arrival, manual entry, the model and controls, tight fit, consultation, validation and receipt. There were zero automated violations across the 108 scans. Axe marked items in the contrast rule for manual review in 102 scans and in the label-in-name rule in 80. A further four scans of the keyboard parcel chooser reported zero violations.

## Verification limits

OpenFreeMap served the live flight. The full fixture and address-recovery suites used local replay for repeatability. The browser engines used software rendering on Linux. A sustained 60 fps, long-frame and camera-cut budgets on a physical GPU, native iOS and Android keyboards, and VoiceOver or TalkBack still need device testing. Axe covers automated rules. The existing shared form delivers a local demonstration receipt. No external lead delivery or deployment was exercised.

## Reproduce the targeted checks

Run the commands against a local build served at port 4399. The data recovery and parcel-keyboard suites use controlled County answers. The lead and rotation checks use ordinary user controls. The full viewport list is defined in the planner browser helper.

```sh
VP=matrix node 3d/tools/lot/poster.cjs
VP=matrix node 3d/tools/lot/check.cjs
VP=matrix node 3d/tools/lot/lead-reopen.cjs
VP=matrix node 3d/tools/lot/rotation.cjs
VP=320x203,320x568,390x844,1440x900 node 3d/tools/lot/parcel-keyboard.cjs
VP=390x844,844x390,768x1024,1440x900 node 3d/tools/lot/recovery.cjs
VP=390x844,844x390,768x1024,1440x900 node 3d/tools/lot/selection.cjs
VP=390x844,1440x900 node 3d/tools/lot/motion.cjs
VP=matrix LIVE_MAP=1 node 3d/tools/lot/scenes.cjs
# Set AXE_PATH if axe-core is installed outside the repository
VP=matrix node 3d/tools/lot/accessibility.cjs
```
