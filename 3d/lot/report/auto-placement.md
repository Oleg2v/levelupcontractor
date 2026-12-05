# Rear-yard ADU placement

The first detached ADU shown behind the house is the largest Studio size at or below the request that leaves **at least 3 ft to every recorded building**, including neighboring buildings. When a larger rear design fits closer, the panel offers it as a secondary link. Choosing it updates the model, dimensions and consultation picture. A return link restores the initial layout.

## Fit results

All eight parcels opened with an 800 sq ft, one-story request. Distances in feet run from the slab edge to the recorded footprint. The overlap check also includes the rendered roof. Each larger option is a separate, user-selected rear placement.

| Fixture | Lot (sq ft) | Placement side | Default (sq ft) | House gap (ft) | Nearest building (ft) | Open yard if placed (sq ft) | Secondary choice |
|---|---:|---|---:|---:|---:|---:|---|
| Typical | 6,500 | Unplaced | — | — | — | — | 403 sq ft garage-conversion offer. An 800 sq ft front placement requires an explicit choice. |
| Narrow | 6,525 | Rear | 800 | 15.73 | 15.72 | 4,061 | — |
| Pie | 7,168 | Rear | 800 | 7.35 | 7.35 | 4,368 | — |
| Corner | 6,509 | Rear | 740 | 3.95 | 3.04 | 3,103 | 800 sq ft, 1.74 ft from a neighboring building |
| Tight | 4,776 | Rear | 460 | 3.06 | 3.06 | 2,721 | 600 sq ft, 0.52 ft from the house |
| Hillside | 15,065 | Rear | 800 | 97.71 | 95.11 | 12,191 | — |
| Large | 28,334 | Rear | 800 | 62.98 | 55.69 | 23,808 | — |
| Burbank | 6,715 | Rear | 450 | 3.04 | 3.04 | 3,576 | 590 sq ft, 0.49 ft from the house |

[Desktop first views](placement/1440x900.webp) · [Phone first views](placement/390x844.webp) · [Burbank across 12 screens](placement/screens.webp)

[Desktop default and larger options](placement/choices-desktop.webp) · [Phone default and larger options](placement/choices-phone.webp)

## How the position is chosen

Street records establish the direction toward the rear. An L-shaped house can have a different rear façade along different parts of its width. The solver tests the proposed footprint against that profile. On a parcel without a recorded house, it uses the rear half of the lot.

The solver searches rear layouts from the requested area down to 400 sq ft in Studio’s 10 sq ft increments. It ranks qualifying positions by the distance to the nearest recorded building, then by the rear corner. Every automatic position also passes the existing footprint, lot-line and roof-overlap checks. The three-foot distance is a design preference. A homeowner can still move the ADU closer.

If no rear design can achieve 3 ft, the planner shows the largest physically fitting rear design, with its measured clearance. It makes no three-foot claim in that case. If no rear design fits at all, the planner offers an eligible garage conversion or leaves the detached ADU unplaced and explains the manual options. A front-yard placement requires the homeowner to choose it and carries the city-review advisory.

The eight real lots give seven rear defaults and one garage offer. Independent geometry checks found that 750 sq ft on Corner, 470 sq ft on Tight, and 460 sq ft on Burbank cannot preserve 3 ft at any heading. The next smaller Studio step does so on each. A synthetic parcel exercises the fallback when even 400 sq ft cannot keep 3 ft. The search on unusually complex parcel outlines is bounded, so an arrangement on a different property could be missed.

## Verification

All **96 first views** passed at 12 viewport sizes from 320 × 568 to 2560 × 1440. Each placed model was behind the house, cleared every recorded building by at least 3 ft, and had zero measured roof overlap. Across the same 12 profiles, all three larger alternatives were selected and the original layouts restored. The browser checks independently reconstruct the first drawn slab and eaves and measure them against the source polygons. [Browser checks](../../tools/lot/check.cjs) · [Geometry tests](../../../tests/lot-geometry.spec.ts)

The production build generated 156 routes and passed copy lint and the 3D TypeScript check. All 27 pure tests, 156 image-sizing tests, 66 Studio-lite checks and 15 Studio checks passed. The 18 axe scans detected zero violations across nine page states on each required viewport. Both scene runs captured the address-to-consultation flow with a 0.000 CSS px map handoff. Selecting each larger layout updated the consultation image and payload on desktop and phone. The motion meter captured **117 desktop frames and 172 phone frames** across nine scenarios per screen. It detected zero blank, black or flicker frames. The tests used software rendering. Frame rates on physical GPUs remain unmeasured.

[Desktop scenes](placement/scenes-desktop.webp) · [Phone scenes](placement/scenes-phone.webp) · [Desktop motion frames](placement/motion-desktop.webp) · [Phone motion frames](placement/motion-phone.webp)

## Loading and Lighthouse

| Cold measurement | Desktop | Phone |
|---|---:|---:|
| Lighthouse performance / accessibility | 100 / 100 | 100 / 100 |
| LCP | 0.294 s | 1.291 s |
| Total blocking time | 0 ms | 37 ms |
| CLS | 0 | 0 |
| Initial response bodies | 171,451 B | 186,329 B |
| Additional intent or idle warming | 468,963 B | 468,963 B |
| Additional sample through placement | 47,343 B | 47,343 B |
| Additional live Fallbrook lookup through placement | 2,429,177 B | 1,399,417 B |

Cold Chromium sessions measured transmitted HTTP response bodies through the settled verdict. The sample and the live Fallbrook lookup used separate sessions. Live traffic includes County records and basemap tiles and varies by viewport and upstream response. A replay of the reported Van Nuys parcel still left it unplaced and offered 480 sq ft for manual placement in front. The previous revision’s live typed-address test and CAMS observations are documented separately. [Hazeltine before and after](placement/hazeltine.webp) · [Earlier report](https://github.com/Oleg2v/levelupcontractor/blob/1760c3a285a5f12f11ac5d06d6f5418ce2aea8ed/3d/lot/report/auto-placement.md)

To repeat the current fixture and motion checks against a production preview on port 4399, run the following commands from the repository root.

```bash
VP=matrix node 3d/tools/lot/check.cjs
VP=1440x900,390x844 node 3d/tools/lot/motion.cjs
```
