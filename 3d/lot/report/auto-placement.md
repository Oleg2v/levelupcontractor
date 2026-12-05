# Rear-yard ADU placement

The first view now shows the requested detached ADU behind the house, the largest smaller design that fits there, or the recorded block without a proposed ADU. When no rear design of at least 400 sq ft fits, the panel offers a recorded accessory building for conversion if one qualifies. It also gives the largest detached alternative found elsewhere on the lot. A homeowner must choose that location before a model appears. The same choice controls what goes into the consultation picture. [Application revision](https://github.com/Oleg2v/levelupcontractor/commit/89585358584ce02f3eebe3e59b2f6d51e19a26ed)

## Fit results

Each parcel opened with a request for a one-story, 800 sq ft detached ADU. The placement side describes the first detached model on screen. House and nearest-building distances in feet are measured from the exterior of the ADU slab. The independent overlap check also included the rendered eaves. Open yard excludes existing on-lot buildings and the proposed slab.

| Fixture | Lot (sq ft) | Placement side | First detached size (sq ft) | House gap (ft) | Nearest building (ft) | Open yard if placed (sq ft) | Panel when 800 does not fit behind the house |
|---|---:|---|---:|---:|---:|---:|---|
| Typical | 6,500 | Unplaced | — | — | — | — | Offers the 403 sq ft accessory building for conversion. Up to 800 sq ft fits in front by homeowner choice. |
| Narrow | 6,525 | Rear | 800 | 15.70 | 15.70 | 4,061 | — |
| Pie | 7,168 | Rear | 800 | 7.35 | 7.35 | 4,368 | — |
| Corner | 6,509 | Rear | 800 | 3.06 | 1.74 | 3,043 | — |
| Tight | 4,776 | Rear | 600 | 0.52 | 0.52 | 2,581 | Explains the reduction to 600. The 460 sq ft option leaves 3.06 ft to the house. |
| Hillside | 15,065 | Rear | 800 | 97.71 | 95.11 | 12,191 | — |
| Large | 28,334 | Rear | 800 | 62.96 | 55.69 | 23,808 | — |
| Burbank | 6,715 | Rear | 590 | 0.49 | 0.49 | 3,436 | Explains the reduction to 590. The 450 sq ft option leaves 3.04 ft to the house. |

[All eight desktop first views](placement/1440x900.webp) · [All eight phone first views](placement/390x844.webp)

## How the position is chosen

Street records establish the direction toward the rear. If the dataset contains no house footprint, the default search uses the rear half of the parcel. For an L-shaped house the rear façade can change along its width. The solver checks each part of the proposed floor footprint against the façade behind which it would sit. It checks lot containment, the existing side and rear offsets, and collisions between the rendered roof and every recorded building in the scene. That last check includes buildings on neighboring parcels.

Size takes priority for the default. At a given size, layouts with at least 3 ft to the house take priority when available. The solver then maximizes the distance to the nearest building and uses distance to the rear corner to break ties. On Tight and Burbank, independent geometry checks found that the largest rear design could not also leave 3 ft. Both plans offer the largest smaller size that achieves that spacing in one action. The 3 ft preference is a design choice. The planner makes no determination of permit eligibility.

Front and side remain available through explicit manual placement. A front-yard drop retains the city-review advisory. The planner checks Studio floor sizes from the request down to 400 sq ft in 10 sq ft increments. It uses parcel- and wall-aligned orientations, intermediate headings, contact positions and local refinements. Search on complex parcels is bounded, so an unusual arrangement can be missed.

## Van Nuys live regression

On the reported Hazeltine parcel, the previous 800 sq ft slab overlapped a recorded accessory building by **521.05 sq ft**. The returned block contained 47 buildings, including two on the selected parcel. Its rear accessory footprint exceeds the planner’s existing conversion range. No detached rear design of at least 400 sq ft fits. The panel now explains that result and offers **480 sq ft** for manual placement in front. An independent geometry check ruled out a 490 sq ft design even before applying the side and rear offsets.

Both desktop and phone went from a typed address to the County model. The first view had no detached mesh in 20 sampled desktop frames and 94 phone frames. Confirming the manual 480 sq ft position showed the front-yard advisory with zero measured roof overlap. An earlier phone run timed out before the model was ready. A fresh live retry and a replay of the same record both completed. The County Assessor, parcel, footprint and street services returned HTTP 200. CAMS returned HTTP 403 from this runner. The reviewer observed HTTP 200 from a separate cloud browser. [First view before and after the fix](placement/hazeltine.webp)

## Verification

The production fixture check reconstructs the first drawn ADU from its rendered transforms. It independently tests placement side, slab and eave overlap, real distance to the house and each recorded building, the largest rear size, and the size explanation displayed to the homeowner. The seven detached defaults each had **0 sq ft** of building overlap. Typical had no detached mesh or “Fits” badge. The same checks against the original revision failed on seven of the eight fixtures. [Browser assertions](../../tools/lot/check.cjs) · [Geometry tests](../../../tests/lot-geometry.spec.ts)

The production build generated 156 routes and passed copy lint. The 3D TypeScript check, all 27 pure tests and all 156 site image-sizing tests passed. The image checks used four profiles per page. [Desktop scenes](placement/scenes-desktop.webp) · [Phone scenes](placement/scenes-phone.webp)

All **96 fixture runs on 12 viewport profiles**, from 320 × 568 to 2560 × 1440, produced the same placements and dimensions. Both required viewport results include every first-view overlap and size-explanation assertion. All 66 Studio-lite and 15 Studio regression checks passed. [Burbank across all 12 profiles](placement/screens.webp) The end-to-end flows captured 12 scenes at each size, with a measured map-to-model handoff of 0.000 CSS px. Across 27 live resizes through 3840 × 2160, the edited position, size and stories survived. The 18 axe scans detected zero violations across the nine audited states on each viewport. All 28 recovery checks passed. The interaction checks also exercised touch at 2× and 3× device pixel ratios, reduced motion, a manual front-yard drop and reopening the consultation attachment.

| Motion scenario | Desktop frames | Phone frames |
|---|---:|---:|
| Arrival and block build | 21 | 25 |
| Drag along the setback | 18 | 19 |
| Invalid drop and return | 19 | 18 |
| Manual front-yard drag | 19 | 18 |
| Rotate | 4 | 6 |
| Resize | 5 | 7 |
| Garage and back | 8 | 11 |
| Top view and back | 10 | 16 |
| Sun | 4 | 5 |
| **Total** | **108** | **125** |

The compositor meter found zero blank, black or A–B–A flicker frames. The runner used SwiftShader. Physical laptop and phone GPU frame rates remain unmeasured. [Desktop motion frames](placement/motion-desktop.webp) · [Phone motion frames](placement/motion-phone.webp)

## Loading and Lighthouse

| Cold production measurement | Desktop | Phone |
|---|---:|---:|
| Lighthouse performance / accessibility | 100 / 100 | 100 / 100 |
| LCP | 0.288 s | 1.285 s |
| Total blocking time | 0 ms | 16 ms |
| CLS | 0 | 0 |
| Initial page | 171,447 B | 186,325 B |
| Additional intent or idle warming | 468,963 B | 468,963 B |
| Additional sample through placement | 47,195 B | 47,195 B |
| Additional live Fallbrook lookup through placement | 2,316,854 B | 1,653,204 B |

Cold Chromium sessions measured HTTP response bodies, excluding headers, through a settled verdict. Each additional row starts after the previous loading stage. The sample and live rows use separate sessions. The public Fallbrook office lookup includes the records, basemap tiles and planner assets. Live tile traffic depends on viewport, cache and service response.

To reproduce the fixture checks and motion captures from the repository root, start the local production preview on port 4399 and run the following commands. The broader fixture matrix uses the same first-frame and geometry assertions.

```bash
VP=1440x900,390x844 node 3d/tools/lot/check.cjs
VP=1440x900,390x844 node 3d/tools/lot/motion.cjs
VP=matrix node 3d/tools/lot/check.cjs
```
