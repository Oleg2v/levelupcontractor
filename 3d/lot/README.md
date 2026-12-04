# ADU Lot Planner: brief

A homeowner types their address and, within seconds, sees **their own lot**: the real lot lines, their house and the neighbors' houses at their real heights, drawn as an architect's model of the block. An ADU then lands in the backyard, to scale. The homeowner can move it, turn it, resize it, convert their garage, and watch the shadows through the day. Then they ask Level Up for a consultation, and the lead arrives with a picture of that exact plan.

This page is the landing page for Level Up's ads ("see an ADU on your own property"). It has to feel like an Awwwards Site of the Day: calm, precise, expensive, with motion that is designed rather than added. It must also be honest: every line on the lot comes from public records, and the page says so.

Read this file and `/AGENTS.md` in full before touching code. `3d/README.md` (the ADU Studio brief) is useful background for the shared rules: headless GPU flags, Lenis scrolling, measuring motion.

**No Google, no paid data.** All data comes from Los Angeles County's public GIS services. The County licenses them for commercial use (section 4). The base map is OpenFreeMap, which the site already uses for its homepage map. Nothing here needs an API key.

## 1. The experience, scene by scene

The page is `/adu-on-your-lot/`. Timings are targets; the feel is what counts. Every animation uses the site's motion tokens (`src/scripts/motion.ts`: `EASE` is `expo.out`, `DUR`, `STAGGER`) unless a scene below says otherwise.

### Scene 0: arrival (before any 3D)

- The first paint is HTML and CSS only:
  - the headline;
  - one line saying what happens;
  - the address field, already focusable;
  - behind them, a still image of the finished experience (a poster, rendered from a fixture; see section 6).
- Suggested copy, in American English and without prices:
  - Headline: "See an ADU on your own lot."
  - Line: "Type your address. We draw your lot from Los Angeles County records and place an ADU on it, to scale."
- **Keep loading light.** No three.js, MapLibre or County request before the person shows intent. Start loading those when the address field gets focus, the pointer moves toward it, or the page has been idle for 2 s after load, whichever comes first. The County geocoder is called only once the person types.
- **The headline reveal** uses the site's existing `data-reveal="lines"`.

### Scene 1: the address

- A proper combobox (ARIA 1.2 pattern) with suggestions from the County geocoder's `suggest` (section 4).
  - Debounce 150 ms, cancel the request in flight, cache per prefix.
  - The first request can take about 0.8 s; later ones about 0.1 s (measured December 2026). Show a quiet inline progress cue, never a spinner over the page.
- Keyboard: up/down, Enter, Escape. Touch targets at least 44 px.
- On a phone, the field sits above the keyboard and the suggestion list never hides behind it.
- **When there is no match:** the County geocoder only knows Los Angeles County. Oak Park, Thousand Oaks and Simi Valley are in Ventura County, so offer the manual lot (scene 7), saying plainly why.

### Scene 2: the flight

- The page becomes the stage: the site header, then the full-bleed scene.
- A MapLibre map opens over the San Fernando Valley in a **day** variant of the site's map style, then flies to the address.
  - `flyTo` with a gentle curve, 1.8 to 2.6 s depending on distance, labels hidden.
  - The style is a new module in `src/components/lot/`. Do not change `src/components/area/style.ts`, which drives the homepage's night map.
- **While it flies, fetch the lot data** (section 4) in parallel. The flight must never wait on the network, and the network must never wait on the flight.
- **At street level, the map hands over to the 3D model with no visible jump.**
  - The three.js camera matches MapLibre's camera exactly (position, pitch, bearing, field of view) at the hand-off frame.
  - The model's outline of the lot lands exactly on the map's position for it (alignment: section 4).
  - The map fades out over about 400 ms while the model fades in. Then the map is disposed.
  - Alternative you may choose: render the model as a MapLibre custom layer the whole time. Pick whichever looks better and stays at 60 fps, and say why in the report.

### Scene 3: the block builds itself

This is the signature moment. Total about 1.6 s, and any input skips it to the end state in 250 ms or less.

1. **Lot lines.** The neighborhood's lot lines draw in as hairlines, from the person's lot outward.
2. **Buildings rise.** Every building rises from the ground to its recorded height. The stagger is by distance from the person's lot, nearest first, at about 40 ms per 20 ft ring, and each rise eases out.
3. **The person's lot.** The lot outline strokes on in Level Up orange (`--c-brand`, `#ff6e00`, a micro dose). The lot surface then warms to peach (`--c-sand`).
4. **The setback band.** A hatched 4 ft band wipes along the side and rear lot lines, labeled with the Studio's own wording, "4-ft side and rear setbacks". The wording comes from `LEGAL_NOTES.setbacks` / `RULES` in `src/components/studio/rules*.ts`, which are already fact-checked.
5. **The facts card.** It slides in:
   - lot area;
   - the house's recorded living area and year built;
   - who issues permits for this address (section 5);
   - a "Source: Los Angeles County records" line with the data dates.

### Scene 4: "Is this your lot?"

- **When it shows:** only when the geocoder placed the address along the street rather than on a known address point or parcel. The probe tool shows when that happens.
- **What it looks like:**
  - the chosen lot pulses once;
  - neighboring lots become tappable;
  - one tap picks another lot, and the camera eases to it.
- **Never otherwise.** An unnecessary question costs trust.

### Scene 5: the ADU arrives

- **Placement.** The planner places an 800 sq ft, one-story detached ADU at the best spot. "Best" means it fits (section 5), it sits in the rear yard, it keeps the largest open yard and it is parallel to the lot.
  - Sizes come from the Studio: `TYPES.detached` (400 to 1,200 sq ft, default 800).
  - The footprint (width × depth) comes from the Studio's own solver (`solve()` in `src/components/studio/layout.ts`), so the Studio and the planner always agree.
- **How it lands.** It lowers from about 30 ft onto its pad (600 to 700 ms, ease-out, no bounce). Its contact shadow sharpens as it lands.
- **Then the measurements appear.** Dimension lines draw to the nearest side line, the rear line and the house, architect-style: thin ink lines, end ticks, feet and inches like `12′-6″`.
- **The verdict pill:**
  - "Fits", with the yard left in sq ft;
  - or "Doesn't fit as drawn", with the reason and the nearest size that does fit.
- **Copy rule:** never "your city will approve this". The page says what the lines show, and that Level Up confirms the rest on site.

### Scene 6: play

**Move**
- Drag the ADU with mouse or finger. It follows the pointer exactly, with no lag.
- Against a limit (lot line, setback, house), it **slides along it** instead of stopping dead.
- An invalid drop is never allowed: the outline turns orange-red while invalid, and on release the ADU glides back to the last valid spot (300 ms).
- Light snaps: parallel to the nearest lot line, and flush to the setback line. Each snap gets a subtle visual tick.

**Turn**
- A rotate handle turns the ADU in 15° snaps. Hold Shift (desktop), or use the slider in the panel, for free rotation.

**Size and type** (panel)
- Size: a slider from 400 to 1,200 sq ft, with the footprint morphing live (walls slide; no uniform scaling).
- One or two stories, with the height note from `RULES`.
- Bedrooms: Studio, 1, 2, 3, as in the Studio.
- **Convert my garage:** offered when an accessory building of 200 to 700 sq ft stands on the lot.
  - Tapping it selects that building and tints it oak.
  - The verdict changes to the conversion rule from `RULES`: existing walls need no new setbacks.

**Sun**
- A time-of-day slider, sunrise to sunset, for today's date at this address.
- The sun's direction comes from a small pure solar-position function (no dependency).
- Shadows move live; dusk warms the light.

**Views**
- Orbit is the default, with damping and limits:
  - pitch 25° to 75°;
  - distance clamped so the block always fills the view.
- **Top view** is a plan, with all dimensions, about 600 ms there and back.
- **Reset view.**

**Keyboard**
- Tab to the ADU, arrows move 1 ft (Shift: 5 ft), Q/E turn 15°.
- An `aria-live` line reports the result, for example "Fits. 18 feet from your house, 4 feet from the rear line."

### Scene 7: the manual lot (no County data)

- **Ventura County addresses, or when a County service is down:** ask for lot width and depth (or area) and the house size, and draw a plain rectangular lot on the same model base.
- **Label it clearly:** "Typical lot, not your records."
- Everything else works the same.

### Scene 8: the result and the lead

- **Primary button: "Get a free consultation".** This is the site's existing offer wording; do not invent a new offer.
  - It opens the site's existing contact sheet (`src/components/contact/`), pre-filled and showing a thumbnail of the plan.
  - Sending leads to Zoho is a separate task (`/api/lead`, not built yet). Until then, the form behaves exactly like the site's contact form does today.
- **The lead payload** comes from a pure function, `buildLotLead()`. It carries:
  - the address label, AIN, jurisdiction and lot area;
  - the ADU: type, sq ft, width × depth, stories, position, rotation;
  - fits / doesn't fit, and the clearances;
  - a PNG snapshot of **our own render**, at most 200 KB.
- **Secondary: "Design it in the Studio".** It opens `/design-your-adu/` with the same type and size, through `encode()` from `src/components/studio/codec.ts`.
- **Privacy:**
  - the address leaves the browser only to the County geocoder and parcel services, until the person submits the form;
  - no address or AIN in analytics events or in the URL, unless the person presses "Copy link" (optional stretch).

## 2. Definition of done

Each item below is checked; nothing is "probably fine".

**Flow**
- All 8 fixtures (section 6) load through the debug hook, and each lands in a correct, readable state. "Correct" means:
  - the lot fills the view;
  - the facts are right;
  - the auto-placed ADU fits, or a correct "doesn't fit" explains why.
- Put a table of the results per fixture in the report.
- At least 5 real addresses across the San Fernando Valley work end to end live (if you have network access), including:
  - one where the geocoder only finds the street;
  - one in Burbank or Glendale;
  - one in Ventura County, which falls back to the manual lot.
- **Every failure has a designed state:** no match, County service slow (show the manual option after 6 s) or down, parcel without buildings, buildings without height.

**Motion**
- 0 flicker and 0 blank frames, at 1440x900 and 390x844, in every scenario of your motion meter (section 7):
  - arrival;
  - drag along a limit;
  - invalid drop and return;
  - rotate;
  - size change;
  - garage conversion;
  - top view and back;
  - sun slider.
- The map-to-model hand-off shows no jump. Measured: the lot outline moves less than 2 px between the last map frame and the first model frame.
- **Interruptible everywhere:** a new input mid-animation continues from where things are.
- **Reduced motion:** no flight and no rising buildings, just a 150 ms crossfade into the end state. Drag still follows the finger.

**Performance**
- 60 fps target: the median frame is at least 58 fps on a 2020+ laptop GPU and an iPhone 12 class phone while orbiting and dragging.
- Draw calls under 60 in the full block: merge the context buildings and lot lines into a few geometries, keep the ADU separate.
- **Lighthouse on the production build** (`npm run build` + `astro preview`), mobile and desktop, for `/adu-on-your-lot/`:
  - Performance at least 95;
  - Accessibility 100;
  - CLS 0.
  Report the numbers.
- **The homepage and the Studio pages do not get slower.** Run Lighthouse on `/` and `/design-your-adu/` before and after.
- Extra bytes are loaded on intent only: three.js, MapLibre and the lot code stay out of the initial page load. Report the bytes by stage: initial page, on intent, on data.

**Look**
- At 1440x900 and 390x844, every scene reads like a crafted product, not a demo. Compare against the art direction (section 3) and keep iterating on what looks cheap.
- Text never overlaps the model's important parts or other text. Labels follow their 3D points every frame.

**No regressions**
- `npm run build` passes, including the copy lint (no prices, no superlatives).
- `npx tsc -p 3d/tsconfig.json` prints nothing. Add your files to that config's `include`.
- `node 3d/tools/checks/lite.cjs` and `node 3d/tools/checks/verify.cjs` still pass.
- No console errors.

## 3. Art direction

**An architect's site model of the block, lit by the real sun.** No satellite photo, no fake trees on the person's lot. This look is the reason the free data looks premium, not a compromise.

**Base**
- **Streets:** the ground plane between lots, a warm gray (about `#d9d6d0`).
- **Lots:** thin museum-board plates (about 0.5 ft) in warm white (about `#f3f1ec`), with hairline edges. Streets then appear on their own, as the gaps.
- **Edges:** the model sits on an invisible disc that fades into the background fog at the data's edge. No hard cut where the data stops.

**Neighbors' buildings**
- Matte warm-white massing, from the footprint extruded to its recorded height.
- Flat roofs are fine; buildings are not modeled further. They read through soft light, contact shadows and cheap ambient occlusion.
- A building without a recorded height gets 14 ft and a subtly lighter tone, explained in its tooltip.

**The person's lot and house**
- The lot plate is peach (`--c-sand`), outlined in brand orange at about 2 px.
- The person's house is the same white as the others, with a label pill in the form "Your house · <living area> sq ft · built <year>", filled from the parcel record (omit what the record lacks).

**The ADU (the hero)**
- The only "real" material in the model: warm oak or light cedar walls, a darker roof, dark glass at its windows and door.
- Openings come from the Studio's pure modules where practical (`openings.ts`). Otherwise use clean recessed openings at realistic sizes.
- Selected: a soft orange rim. Invalid: an orange-red outline, never a red flood.

**Light**
- One sun from the real solar position, with soft shadows (PCF or VSM) whose map follows the block, plus soft sky light.
- No popping shadows: the shadow map never re-fits visibly during interaction.
- Filmic tone mapping (AgX or ACES), sRGB output, antialiasing.
- On the high tier only, a very subtle tilt-shift depth of field at the edges.

**Typography and annotations**
- The site's fonts and tokens (`src/styles/tokens.css`).
- Dimension text in tabular figures.
- Hairlines in ink at 60 to 70%. Everything crisp at 2x.

**Weak devices**
- The site already has tiers (`glTier()` in `src/components/configurator/widgets.ts`).
- Low tier: no shadows, ambient occlusion or depth of field. Same flow, same smoothness.

## 4. Data: the sources, verified December 2026

All of these are public services of the County of Los Angeles, on `services.arcgis.com/RmCCgQtiZLDCtblq` (County eGIS) and `geocode.gis.lacounty.gov`. They allow cross-origin requests from the browser (checked: `access-control-allow-origin` present), so the page calls them directly; no backend is needed.

| What | Service | Use |
|---|---|---|
| Address suggestions and matching | `https://geocode.gis.lacounty.gov/geocode/rest/services/CAMS_Locator/GeocodeServer`: `suggest`, `findAddressCandidates` | Combobox; address → point. `Addr_type` is `PointAddress`, `Parcel` (the AIN leads the label), `StreetAddress` (interpolated along the street), ... |
| Lots (parcels) | `.../LA_County_Parcels_(Public)/FeatureServer/0` | The lot outline and facts. Native CRS EPSG:2229 (US feet). Has `CENTER_LAT`, `CENTER_LON`, `CENTER_X`, `CENTER_Y`. The County describes it as updated weekly; the layer's `editingInfo.dataLastEditDate` gives the real date (2026-11-12 when checked). |
| Building footprints | `.../Countywide_Building_Outlines_(2020)/FeatureServer/0` | Footprints with `HEIGHT` (feet above ground) and `ELEV` (roof elevation). Either can be null. 2020 survey: newer buildings are missing. The 2023 layer is for LARIAC members only, so do not use it. |
| Street centerlines | `.../eGIS_Addressing_ROAD_LINES/FeatureServer/0` | Optional: faint street lines, and finding which lot lines face a street. |
| Address points | `.../eGIS_Addressing_ADDRESS_POINTSv2/FeatureServer/0` | Fallback: address → AIN. |

**Terms** (https://egis-lacounty.hub.arcgis.com/pages/terms-of-use, read December 4, 2026):
- **What they allow:** "you are granted a license to copy, publish, distribute and/or transmit the Data, to adapt the Data and to exploit the Data for commercial and/or personal use".
- **What they forbid:** using the data "in any way that suggests County's endorsement of your use".
- **Data quality:** "as is", not survey-grade.

On the page:
- a source line: "Lot lines and buildings: County of Los Angeles public records (parcels updated <date>; buildings from the 2020 survey). Not a survey: we confirm everything on site.";
- a link to the terms;
- no County logos.

**Never request money fields.** The parcel layer also holds values, sale prices and exemptions. Request only an explicit field list: `AIN, SitusFullAddress, UseType, UseDescription, TaxRateCity, SQFTmain1, YearBuilt1, Units1, Bedrooms1, Bathrooms1, CENTER_LAT, CENTER_LON, CENTER_X, CENTER_Y`. Never `outFields=*`. The site shows no prices anywhere.

**Address → lot** (the probe tool implements and tests this; port it):

1. `findAddressCandidates` (or `suggest` → `magicKey`) → candidates. Among those within 3 points of the top score, prefer `PointAddress`, then `Parcel`, then `StreetAddress`.
2. `PointAddress` → the parcel containing the point. In tests this matched the address's own AIN 5 out of 5 times.
3. `Parcel` → the AIN from the label → the parcel by AIN.
4. `StreetAddress` → a parcel whose `SitusHouseNo` and `SitusStreet` match, within 1,500 ft. Otherwise the nearest parcel, and scene 4 asks "Is this your lot?".
   - Example: "6700 Fallbrook Ave, West Hills" (Level Up's office building) only matches as a `StreetAddress`. The point lands on a neighboring house; the site-address match finds the right lot.
5. **Context:** one envelope query each for parcels, buildings and roads, about 220 ft around the lot, with `outSR=2229` and `geometryPrecision=1`.
   - About 25 KB in total for a typical block.
   - Run all three in parallel, and cache by AIN for the session.

**Coordinates**
- Work in feet: EPSG:2229 coordinates moved so the lot's center is at 0,0, with three.js x = east and z = −north. The Studio also works in feet.
- **The ground:** under each building, ground = `ELEV − HEIGHT`. Use it to seat buildings on a slope: hillside lots differ by 100+ ft across a block (fixture `hillside`).
  - A full terrain mesh is optional. At minimum, buildings must never float or sink visibly, and the person's lot reads as a level pad at its main building's ground.
- **Matching the map:** EPSG:2229 grid north is not true north. Rotate the model by the grid convergence so it matches the map. Use `CENTER_LAT/LON` together with `CENTER_X/Y` as the anchor.
  - True azimuth = grid azimuth + γ, with γ ≈ 0.570 × (longitude + 118°), in degrees. Checked against the County's own center fields: γ is −0.27° to −0.34° across the Valley.
  - Verify by overlaying the lot outline on the map. The error must be under 1 ft at the lot.

**Which lot lines are which**
- **Street lines:** lot lines not shared with a neighboring lot (no neighbor edge within about 1 ft).
- **On a corner lot,** the front is the street line closest to the house's entrance side. As a heuristic, use the shorter street line, then check it on the `corner` fixture.
- **Rear lines:** those facing away from the front.
- **Side lines:** the rest.
- Test this on the `corner`, `pie` and `burbank` (rotated grid) fixtures.

## 5. What the planner checks, and what it never claims

**Checks**
- The ADU lies inside the lot.
- It does not overlap any existing building. Exception: a garage conversion uses that building.
- It keeps 4 ft from side and rear lot lines. State law caps these setbacks at 4 ft. The wording and sources are already in `src/components/studio/rules.ts` and `rules-notes.ts`; reuse them and do not rephrase the law.
- **Height:** show the note from `RULES` for one or two stories. Do not compute a pass/fail height.
- **The front yard:** an ADU between the house and the street is not blocked. It is marked "Front-yard placement depends on your city's rules; we check this in the consultation."
- **Distance to the house:** shown as a measurement, not judged. Do not invent separation rules.
- **Garage conversion:** the existing walls stay where they are, so no setback applies (`RULES`). The size is the building's footprint.

**Who issues the permit**
- From `TaxRateCity`: City of Los Angeles → LADBS; Burbank, Glendale, ... → that city; unincorporated → LA County.
- Link to the matching section of the permits guide: `/essential-los-angeles-remodeling-permits-every-homeowner-needs-and-how-contractors-handle-them/`.

**Never**
- Approval promises, prices, or "best"/"top"-style claims.
- Zoning conclusions. Zoning is out of scope for this version; ZIMAS terms are non-commercial, so link to it at most.
- New facts about Level Up.

## 6. Where things go

**Keep clear of the Studio work.** Another agent is rebuilding the Studio's 3D on its own branch.
- Do not edit anything under `src/components/studio/`, `3d/tools/motion.cjs` or `3d/README.md`. Importing the Studio's pure modules is fine and expected: `data.ts`, `layout.ts`, `rules.ts`, `rules-notes.ts`, `codec.ts`, `openings.ts`.
- If a Studio module needs a change, write it up in the report instead.
- Shared files you will touch (`src/data/routes.ts` for the new page, `3d/tsconfig.json`) get small, separate commits.

**New files**

| Path | What |
|---|---|
| `src/pages/adu-on-your-lot.astro` | The page (register it in `src/data/routes.ts`; pages stay `noindex`, as the whole site is) |
| `src/components/lot/` | Everything else. Suggested split: `county.ts` (requests, field whitelist, address → lot), `data.ts` (raw → `LotData`, pure), `edges.ts` (front/side/rear, pure), `fit.ts` (setbacks, fit, clearances, auto-placement, pure), `sun.ts` (solar position, pure), `map.ts` + `map-style.ts` (flight), `scene/` (three.js: base, buildings, ADU, labels, dimensions, shadows), `ui.ts` (panel, combobox, states), `lead.ts` (`buildLotLead`), `lot.css` |
| `src/assets/lot/` | The poster (scene 0), rendered from a fixture at 2x and passed through Astro's image pipeline |
| `3d/lot/fixtures/*.json` | Already here: 8 anonymized lots in the `LotData` format (below) |
| `3d/tools/lot/fetch-lot.mjs` | Already here: the data probe. It fetches a real address and can write new fixtures (`--anon`). It is also the reference implementation of section 4 |
| `3d/tools/lot/` | Your checks and motion meter (section 7) |

**`LotData`** (what the fixtures hold and what `data.ts` must produce):

```ts
interface LotData {
  version: 1;
  units: string;                                   // US feet; +x east, +y north; lot centre at 0,0
  source: string;
  lot: {
    rings: [number, number][][];                   // the lot outline (first ring is the outline)
    area: number;                                  // sq ft
    jurisdiction: string;                          // TaxRateCity, e.g. "LOS ANGELES", "BURBANK"
    use: string;                                   // UseDescription, e.g. "Single"
    house: { sqft: number | null; yearBuilt: number | null; units: number | null; beds: number | null; baths: number | null };
  };
  neighbors: [number, number][][];                 // neighboring lot outlines
  buildings: { ring: [number, number][]; height: number | null; ground: number | null; onLot: boolean }[];
  roads: { type: string; paths: [number, number][][] }[];
  // live data only, never in fixtures: origin {x, y, crs}, address, ain
}
```

**The fixtures** (all single-family lots in the City of Los Angeles unless noted):

| Fixture | Lot | What it tests |
|---|---|---|
| `typical` | 6,500 sq ft, 50 × 130 ft | The classic case: house in front, a detached garage at the rear (garage conversion) |
| `narrow` | 6,525 sq ft, 45 × 145 ft | Narrow and deep; a large commercial building next door |
| `pie` | 7,168 sq ft, cul-de-sac | Irregular lot, curved street line, many vertices |
| `corner` | 6,509 sq ft | Corner lot: two street lines, a rounded corner |
| `tight` | 4,776 sq ft | A large house on a small lot: an 800 sq ft detached ADU may not fit; show what does |
| `hillside` | 15,065 sq ft | About 148 ft of ground difference across the block; building ground levels |
| `large` | 28,334 sq ft | A large lot with three buildings |
| `burbank` | 6,715 sq ft, City of Burbank | A different jurisdiction, and a street grid that is not north-aligned |

`3d/lot/reference/fixtures.webp` shows all eight from above: the person's lot in orange, their buildings in black.

**Debug hook:**
- With `?lot-debug`, expose `window.__lot` with:
  - `load(data: LotData)`;
  - `state`;
  - `place(x, y, rotationDeg)`;
  - `set(key, value)` for type, size, stories, conversion, time;
  - `view('orbit' | 'top')`;
  - `stage` (scene, camera, renderer).
- `load()` skips the flight and runs scene 3 onward.
- Every check uses this; tests never hit the County services.

## 7. How to run and measure

```bash
bash 3d/setup.sh                                          # once
npx astro dev --host 127.0.0.1 --port 4321                # iterate here
NODE_USE_ENV_PROXY=1 node 3d/tools/lot/fetch-lot.mjs "<address in LA County>" --svg /tmp/lot.svg   # look at real data (needs network)
npx tsc -p 3d/tsconfig.json                               # must print nothing
```

**Write these yourself, modeled on the existing tools:**

- **`3d/tools/lot/check.cjs`** (Playwright, GPU path flags + `3d/tools/fakegpu.js`, like `3d/tools/checks/verify.cjs`). For every fixture, at 1440x900 and 390x844:
  - `load()` it;
  - wait for the end state;
  - screenshot to `3d/.cache/lot/`;
  - assert: no console errors, the verdict, the clearances, labels inside the viewport and not overlapping, keyboard moves and the `aria-live` text.
- **`3d/tools/lot/motion.cjs`**, a copy of the approach in `3d/tools/motion.cjs` (CDP screencast, A-B-A flicker, blank frames, `REAL_GPU=1` for cuts and long frames), with the scenarios from section 2.
- **Unit tests for the pure modules** (`edges`, `fit`, `sun`, `data`, `lead`, the address-match ranking), on the fixtures, run with the Playwright test runner that is already installed (`npx playwright test -c tests ...`). No new test dependency.

**Rules that apply to every headless check** (as in `3d/README.md`):
- `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` plus `fakegpu.js`.
- Scroll with `window.__lenis.scrollTo(y, { immediate: true, force: true })`.
- SwiftShader timings mean nothing; fps needs a real GPU.
- Look at the frames and screenshots yourself: passing a meter is not the bar.

**Final numbers** come from the production build: `npm run build`, then `npx astro preview --host 127.0.0.1 --port 4399`. The first build on a fresh machine takes about an hour, so start it early in the background (see `/AGENTS.md`).

## 8. Order of work

One commit per step, on a branch `codex/lot-planner` from `claude/level-up-contractor-homepage-2w9uaz`. Keep the site building after every commit.

1. **Data and geometry, no visuals.**
   - `county.ts` and `data.ts` (port the probe);
   - `edges.ts`, `fit.ts` and `sun.ts`, with unit tests on all fixtures.
   - Print the fit table.
2. **The page skeleton.** Scene 0 and scene 1 with live suggestions, the lazy loading, the manual lot, every error state. Lighthouse on the bare page.
3. **The model.** Base, lots, buildings, the person's lot, the setback band, labels, dimensions, sun and shadows, tiers, all through `__lot.load(fixture)`.
4. **The ADU and play** (scenes 5 and 6), keyboard and screen reader included.
5. **The flight and the hand-off** (scene 2), and "Is this your lot?" (scene 4).
6. **Motion polish** to the definition of done, plus the motion meter and checks.
7. **The lead and the Studio link** (scene 8), the poster, and the final numbers.

## 9. Report

The pull request into `claude/level-up-contractor-homepage-2w9uaz` carries:
- what was built, file by file;
- the fit table for all 8 fixtures;
- screenshots of every scene at 1440x900 and 390x844 (include the `tight`, `hillside` and `burbank` fixtures);
- the motion meter results;
- fps on a real GPU, if you had one;
- Lighthouse for `/adu-on-your-lot/`, plus before and after for `/` and `/design-your-adu/`;
- bytes per loading stage;
- anything you could not verify, said plainly (for example, live addresses if you had no network).
