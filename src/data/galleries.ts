/**
 * The six sub-galleries (design spec 5): the curated order, what is left out and why, the
 * before/after pairs and the "On site" strips, plus the gallery hub's tabs. Read by the gallery
 * hub (src/pages/gallery.astro), the sub-gallery template (src/pages/[subgallery].astro) and,
 * for the "{N} photos" counts, the service pages.
 *
 * - `order`: media ids in display order (tile 1 first: the hub's doorway lands on it); the build
 *   packer (components/galleries/pack.ts) may move a tile up to 2 places and crop a landscape to
 *   4:5 so that every row closes flush. `wide`: landscapes marked W in the spec, never cropped.
 * - The counts are the curated lists' lengths (the hub tiles, the fact row, "See all {N} photos").
 * - Photos are the repo copies in src/assets/photos/site/ (one file per media id), except the
 *   re-cuts in src/assets/photos/crops/ (spec 5.1: m2548 without the car edge and the mattress,
 *   m2365 trimmed 2 % per side, its lens-correction corners) and the redactions in
 *   src/assets/photos/redacted/, which always replace their originals (spec 1.14).
 * - `PHOTOS`: what each photo shows (alt text: only what is visible, spec 1.14; the migration's
 *   keyword alts are never used) and where its crops center. A gallery can be built only when
 *   every photo it shows is described here: all six are (BUILT below, the list src/data/scope.ts
 *   keeps so that routes.ts can mark the pages built).
 */
import type { ImageMetadata } from 'astro';
import { pairs as homePairs, type Pair, type Shot } from '../components/work/data';
import { href, route } from './routes';
import { GALLERIES_BUILT } from './scope';
import { seriesItem, type SeriesItem, type SeriesKey } from './series';

// ——— Photos ———
const files = import.meta.glob<ImageMetadata>(['../assets/photos/site/**/*.jpg', '../assets/photos/crops/*.jpg', '../assets/photos/redacted/*.jpg'], { import: 'default' });
/** media id → its file: a redacted copy wins over a re-cut (crops/), which wins over the original */
const rank = (file: string) => (file.includes('/redacted/') ? 2 : file.includes('/crops/') ? 1 : 0);
const loaders = new Map<number, () => Promise<ImageMetadata>>();
const ranks = new Map<number, number>();
for (const [file, load] of Object.entries(files)) {
  const id = Number(/\/(\d+)-[^/]+\.jpg$/.exec(file)?.[1]);
  if (!id) continue;
  if (!loaders.has(id) || rank(file) > ranks.get(id)!) {
    loaders.set(id, load);
    ranks.set(id, rank(file));
  }
}

/** The image of a media id. */
export async function media(id: number): Promise<ImageMetadata> {
  const load = loaders.get(id);
  if (!load) throw new Error(`src/data/galleries.ts: no photo for media ${id} in src/assets/photos/site/`);
  return load();
}

export interface PhotoNote {
  /** What is visible (spec 1.14) */
  alt: string;
  /** object-position in its tile (default '50% 50%') */
  fp?: string;
  /** object-position of its 4:5 crop when the packer shows a landscape as a tall tile */
  fpP?: string;
}

// prettier-ignore
const PHOTOS: Record<number, PhotoNote> = {
  // — Kitchens —
  1979: { alt: 'Kitchen with a white waterfall island, three walnut swivel stools and three glass teardrop pendants, white slab upper cabinets and wood-grain lowers.', fp: '50% 100%' },
  1969: { alt: 'Kitchen with matte black upper cabinets, light oak lowers and tall panels, a white island with four upholstered stools and a sculptural wood chandelier.', fp: '50% 30%', fpP: '45% 50%' },
  1968: { alt: 'Kitchen with wood-grain lower cabinets, white uppers, a white herringbone backsplash, a black range under a chimney hood and glass pendants over the island.', fp: '50% 50%', fpP: '60% 50%' },
  1819: { alt: 'Kitchen with a white waterfall island and three walnut swivel stools under three glass teardrop pendants, a black window over the sink beyond.', fp: '50% 50%', fpP: '30% 50%' },
  5430: { alt: 'A stainless gas range set into white quartz counters between gray shaker cabinets, a black faucet and a white subway tile wall.', fp: '50% 55%' },
  1977: { alt: 'White shaker kitchen with cabinets to the ceiling, a quartz peninsula under two orange pendants, a ring chandelier and a wood dining table.', fp: '50% 5%' },
  2341: { alt: 'Olive green shaker lower cabinets with bar pulls, white uppers, a white subway tile backsplash and a stainless range and hood.', fp: '50% 50%' },
  4950: { alt: 'View across a white marble-look island with a sink toward white shaker cabinets, a stainless refrigerator and two orange pendants.', fp: '50% 45%' },
  1972: { alt: 'Kitchen with cream raised-panel cabinets, a granite island, a stainless farmhouse sink and a chimney hood over a stone herringbone backsplash.', fp: '45% 50%' },
  1978: { alt: 'The kitchen before the remodel: espresso cabinets, a counter bar on black brackets and floating wood shelves, paper protecting the floor.', fp: '60% 50%' },
  // — Bathrooms —
  4569: { alt: 'Bathroom with a white freestanding oval tub and a black floor-mounted filler before a tall wood-framed window, dark gray floor tile and a black-tiled shower beyond.', fp: '50% 60%' },
  2351: { alt: 'A white freestanding tub facing a floating oak double vanity with two vessel sinks and lit mirrors, a black-tiled shower and dark gray floor tile.', fp: '50% 50%', fpP: '65% 50%' },
  4568: { alt: 'A white marble double vanity on light oak drawers with two oval vessel sinks, black wall-mounted faucets and two backlit rectangular mirrors.', fp: '50% 50%' },
  2348: { alt: 'Bathroom in white marble-look tile with a freestanding rectangular tub under sheer curtains, a frameless glass shower with hexagon floor tile and a white vanity.', fp: '50% 50%', fpP: '55% 50%' },
  2363: { alt: 'A floating wood-grain vanity with a white integrated sink and a matte black faucet under a backlit mirror on black hexagon tile, seen through a doorway.', fp: '50% 30%' },
  2367: { alt: 'A white integrated sink with a matte black faucet, black marble-pattern cups and a rolled black towel below a backlit mirror on black hexagon tile.', fp: '50% 50%', fpP: '45% 50%' },
  2373: { alt: 'Bathroom with a light oak double vanity and black faucets, a glass walk-in shower in gray stone-look tile, a black freestanding tub and white sliding closet doors.', fp: '50% 50%', fpP: '40% 50%' },
  2374: { alt: 'A curbless shower in gray stone-look tile with a black rain head and handheld shower, a wood-look tile wall with a niche and a black tub.' },
  2375: { alt: 'A light oak double vanity with a white quartz counter, two undermount sinks and black faucets under a wide mirror and black bar lights, a toilet beside it.', fp: '50% 50%' },
  2196: { alt: 'A corner glass shower with marble-look walls, a tiled bench and black fixtures above black and white patterned floor tile, a white freestanding tub at the right.' },
  4860: { alt: 'Bathroom with a tub behind a sliding glass door, white faceted wall tile, a wall-hung toilet and an oak floating vanity under a backlit round mirror.', fp: '50% 50%', fpP: '55% 50%' },
  4587: { alt: 'A long oak floating vanity with a white integrated sink and black faucets, two round mirrors and a frameless glass shower over gray stone-look floor tile.', fp: '50% 50%', fpP: '40% 50%' },
  2353: { alt: 'Bathroom with a glass shower in gray and white elongated hexagon tile, a navy shaker vanity, a lit mirror and a stacked washer and dryer.', fp: '50% 50%' },
  2350: { alt: 'A white double vanity with raised-panel doors and a marble counter under two arched white mirrors and a glass pendant, wood-look plank floor and a marble-look tub surround.', fp: '50% 50%', fpP: '45% 50%' },
  2357: { alt: 'Bathroom with black and white patterned floor tile, a white plank door, a corner glass shower with marble-look walls and the end of a white freestanding tub.' },
  2368: { alt: 'A white one-piece toilet against a wood-look tile wall below a black-framed window, beside a glass shower door.' },
  2364: { alt: 'A square matte black rain shower head on a wall arm in a shower lined with wood-look plank tile, seen through the glass.' },
  2365: { alt: 'A lit shower niche framed in black, set into wood-look plank tile and holding bottles of soap and shampoo.', fp: '50% 50%', fpP: '45% 50%' },
  2349: { alt: 'Bathroom with a marble-look tub surround behind a sliding glass door, a mosaic niche, a white toilet, a glass shelf and a white marble vanity counter.', fp: '50% 50%', fpP: '55% 50%' },
  2359: { alt: 'Bathroom with marble-look floor tile, a white shaker double vanity under a backlit mirror, a white toilet and a jetted soaking tub set in a tiled deck.', fp: '50% 50%', fpP: '55% 50%' },
  2372: { alt: 'Bathroom with gray stone-look floor tile, a glass shower in wood-look and gray tile, a ribbed wood door, two framed prints and a white vanity.', fp: '50% 50%', fpP: '62% 50%' },
  124: { alt: 'A white oval soaking tub with a black floor-mounted filler in front of a wide wood-framed window, dark gray tile floor and a doorway to a black-tiled shower.', fp: '50% 50%', fpP: '40% 50%' },
  125: { alt: 'Bathroom in white marble-look tile with a glass shower, a white freestanding tub under two curtained windows and a white shaker double vanity with a marble counter.', fp: '50% 50%', fpP: '35% 50%' },
  2195: { alt: 'The bathroom before: a tub with a shower rod, a toilet, a pedestal sink and white square floor tile.', fp: '50% 60%' },
  1992: { alt: 'Bathroom with a floating oak double vanity, round backlit mirrors, a frameless glass walk-in shower and large gray stone-look tile.', fp: '50% 50%' },
  // — ADUs —
  2553: { alt: 'A gray stucco wall with a white sliding window and a black wall lantern under an orange tree heavy with fruit, a gas grill beside a block wall.', fp: '50% 50%' },
  4785: { alt: 'Open living space with two zigzag LED pendants, a gray sectional with mustard pillows, three framed prints and doorways to a bedroom and a bathroom.', fp: '50% 50%', fpP: '45% 50%' },
  3759: { alt: 'Kitchen and living area with white flat-panel cabinets, a stainless range under a chimney hood, a white peninsula with two gray stools and a wall-mounted TV.', fp: '50% 50%', fpP: '45% 50%' },
  2551: { alt: 'Kitchen with white flat-panel cabinets, a stainless chimney hood, a white peninsula with two gray upholstered stools, zigzag pendants and three framed prints.', fp: '50% 50%', fpP: '60% 50%' },
  2550: { alt: 'A living room seen through a doorway: a gray sofa with a mustard pillow, two framed prints, a wall-mounted mini-split and a door open to a small patio.', fp: '50% 50%', fpP: '40% 50%' },
  2548: { alt: 'A single-story gray stucco unit with two white sliding windows, a gray door with frosted glass bands, a condenser on the roof and a tree beside it.', fp: '50% 50%', fpP: '55% 50%' },
  2554: { alt: 'Bedroom with folded white towels on a patterned bedspread, a white nightstand and lamp, and mirrored sliding closet doors reflecting a gray upholstered bed.' },
  2558: { alt: 'A glass-panel shower in large white tile with a chrome handheld shower head on a slide bar and a recessed niche holding bottles.' },
  2555: { alt: 'A small bathroom with a white shaker vanity and quartz counter, a brushed nickel faucet, a frameless mirror and a three-light bar, seen past a white door.' },
  2557: { alt: 'A white shaker vanity with a quartz counter under a frameless mirror and a light bar, a towel ring, a paper holder and a white door.' },
  2556: { alt: 'A white shaker vanity with an undermount sink and a brushed nickel faucet, a gray soap dispenser, a towel ring and the tank of a toilet.', fp: '50% 50%', fpP: '40% 50%' },
  2559: { alt: 'A stainless gas range with black grates set into white quartz counters, a coffee maker and a bottle of olive oil against a white wall.', fp: '50% 50%', fpP: '60% 50%' },
  2544: { alt: 'Open plan with a white island, a galley counter with a sink and range, light oak plank floor, a gray sectional and doors to a bedroom and bath.', fp: '50% 50%' },
  2545: { alt: 'A white peninsula with two gray upholstered stools, white flat-panel cabinets under a chimney hood, a stacked washer and dryer and a wall-mounted TV.', fp: '50% 50%', fpP: '45% 50%' },
  2546: { alt: 'Two gray upholstered stools at a white peninsula on light oak plank floor, a range hood and a blind-covered window beyond, a bathroom through a doorway.', fp: '50% 50%' },
  2542: { alt: 'Bedroom with a gray tufted headboard, a city-sketch bedspread, a white nightstand and lamp, mirrored closet doors and light oak plank floor.', fp: '50% 50%', fpP: '40% 50%' },
  2563: { alt: 'Black drain pipes and white cleanouts laid in trenches through a concrete floor, beside open stud walls and copper supply lines.' },
  2562: { alt: 'A garage shell during an ADU conversion: new ceiling joists, stud walls and a concrete slab with tools and ladders.', fp: '50% 50%' },
  2076: { alt: 'The finished ADU: a gray sofa, a wall-mounted TV, a white peninsula with two stools and a zigzag pendant.', fp: '50% 50%' },
  2079: { alt: 'A narrow side yard staged for construction: stacked lumber, trash bins and cardboard beside a stucco wall.', fp: '50% 50%' },
  1823: { alt: 'A finished ADU in gray stucco with a shed roof, two windows and a slatted door, a white car parked beside it.', fp: '60% 60%' },
  2547: { alt: 'A hand pointing at the electrical plan of a stamped permit set, the Level Up logo on its title blocks.' },
  2561: { alt: 'New window openings cut into a stucco wall, the framing and lath exposed, a plywood sheet leaning against it.' },
  // — Room additions —
  2467: { alt: 'A tan stucco room addition with white fascia, a sliding window and white French doors opening onto a gray paver patio and a strip of turf.', fp: '50% 50%' },
  2461: { alt: 'Footing trenches dug along the side of a tan stucco house, with string lines, stakes and a hose, and a worker at the far end.', fp: '50% 50%', fpP: '40% 50%' },
  2462: { alt: 'Gravel spread inside wood forms for a new slab beside a tan stucco wall, rainwater pooled at the edges and a ladder and buckets by the house.' },
  2466: { alt: 'The addition before stucco: black building paper and wire lath over the walls, white French doors and a window, a new wood pergola over a paver patio.', fp: '50% 50%', fpP: '45% 50%' },
  1822: { alt: 'The addition wrapped in black building paper and wire lath, with a sliding window, a glass door to a paver patio and a dirt side yard.', fp: '50% 50%', fpP: '55% 50%' },
  2468: { alt: 'A large bedroom with pale yellow walls and wood-look plank floor, a bed on a gray rug, a ceiling-mounted TV and a white door.', fp: '50% 50%', fpP: '60% 50%' },
  2056: { alt: 'Bedroom with a floral bedspread on an upholstered bed, a gray rug on plank floor, white French doors, a ceiling-mounted TV and a massage chair in a corner.', fp: '50% 50%', fpP: '55% 50%' },
  2469: { alt: 'Bathroom with a white shaker vanity under a backlit mirror and crystal light bar, a white toilet and a sliding glass shower enclosing a freestanding tub.', fp: '50% 50%', fpP: '55% 50%' },
  2464: { alt: 'Framers in hard hats on a ladder and up on the new walls, sheathing an addition with plywood.' },
  2465: { alt: 'The framed inside of an addition at rough-in: exposed rafters, plywood walls, wiring and a new window.' },
  // — Backyards —
  2418: { alt: 'A white wood pergola with curved slatted beams over artificial turf, a stone-clad grill island, a tiered fountain and a lamp post against a hillside.', fp: '50% 50%' },
  1821: { alt: 'An outdoor kitchen island in stacked gray stone with a stainless grill, side burner and sink under white pergolas, turf and a tiered fountain beyond.', fp: '50% 50%', fpP: '45% 50%' },
  2408: { alt: 'A free-form pool with a rock grotto and waterfall, a shallow rock ledge and palm trees all around.', fp: '50% 50%', fpP: '45% 50%' },
  2405: { alt: 'An outdoor kitchen clad in stacked stone with a pizza oven, a stainless grill, access doors and a refrigerator on a stamped concrete patio.', fp: '50% 50%' },
  2406: { alt: 'Side view of a stacked-stone outdoor kitchen with stainless doors and a pizza oven chimney, against a gray stucco wall on stamped concrete.', fp: '50% 50%', fpP: '45% 50%' },
  2407: { alt: 'A two-story gray stucco house with a white patio cover over wood outdoor furniture, a stamped concrete deck and a rectangular pool with a raised spa.', fp: '50% 50%', fpP: '55% 50%' },
  4217: { alt: 'A covered outdoor kitchen with a clay tile roof on stucco columns, a stone-clad counter with a built-in grill, five white bar stools and a paver patio.', fp: '50% 50%', fpP: '45% 50%' },
  2447: { alt: 'A white single-story house with black-framed windows, a turf yard set with concrete pavers, an orange-cushioned wood lounger and a kidney-shaped pool.', fp: '50% 50%' },
  2441: { alt: 'A round gray fire pit filled with lava rock on a tan paver patio, turf around a free-form pool and spa, and a white outdoor kitchen counter.', fp: '50% 50%', fpP: '40% 50%' },
  2431: { alt: 'An outdoor shower with a brass rain head on a slatted wood-look wall, a composite deck, artificial turf and a white vinyl fence.' },
  2435: { alt: 'A free-form pool with a round spa set in gray stamped concrete and turf, behind it a two-story rust-colored stucco house with solar panels and a balcony.' },
  2409: { alt: 'A rectangular pool beside a composite wood deck with two wicker loungers and a red patio umbrella, a dark pergola sheltering outdoor sofas.', fp: '50% 50%', fpP: '45% 50%' },
  2410: { alt: 'A gray paver walkway with a darker border curving between two lawns to the edge of a free-form pool.' },
  2411: { alt: 'A free-form pool with blue tile trim in a gray paver deck, a lawn along a white vinyl fence and a white patio cover by the house.', fp: '50% 30%', fpP: '60% 50%' },
  2412: { alt: 'A stamped concrete walkway with diagonal score lines running to a stone step and a gray stone-capped porch.' },
  2413: { alt: 'A paver entry walk with dark gray border pavers and steps, low walls clad in gray stacked stone with lantern posts, and a white garage door beyond.', fp: '50% 50%', fpP: '35% 50%' },
  2414: { alt: 'A paver patio in warm gray and tan around a free-form pool with a raised tiled spa, a white patio cover and a black iron fence.', fp: '50% 50%' },
  2415: { alt: 'A putting green in artificial turf with flags, framed by patio chairs, a bistro table and block walls.', fp: '50% 50%', fpP: '45% 50%' },
  2417: { alt: 'A long white slatted patio cover on square posts along a stucco wall, shading a paver patio, an AC unit and a stone-clad grill island.' },
  2419: { alt: 'Two paver steps with a bullnose edge rising from a paver patio to a square of artificial turf between a vinyl fence and a stucco wall.', fp: '50% 50%', fpP: '40% 50%' },
  2420: { alt: 'A paver patio with a contrasting border under a wood gazebo with a copper-colored roof, beside a stucco house, a birch tree and a blue recycling bin.', fp: '50% 50%', fpP: '40% 50%' },
  2421: { alt: 'An artificial turf lawn curving around a gray paver patio and a planted rock bed with a white fountain, a low block retaining wall behind.', fp: '50% 50%', fpP: '40% 50%' },
  2422: { alt: 'A gray paver path curving past a turf lawn with a young tree in a mulch ring to a pond bed with rocks and a white urn fountain.', fp: '50% 50%', fpP: '45% 50%' },
  2423: { alt: 'A free-form pool with beige coping in a gray paver deck, enclosed by a block wall and a smooth stucco wall.', fp: '50% 50%' },
  2424: { alt: 'A two-story stucco house with a dark patio cover on square posts over a paver patio, a stone grill island and the curved edge of a pool.', fp: '50% 50%', fpP: '45% 50%' },
  2425: { alt: 'A gray aluminum patio cover over a composite wood deck with wicker outdoor sofas, a covered hot tub, artificial turf and white stucco walls.', fp: '50% 50%' },
  2426: { alt: 'A gray slatted pergola over a composite deck with wicker seating, a paver patio, a square of turf and the edge of a pool beside white walls.', fp: '50% 50%', fpP: '55% 50%' },
  2427: { alt: 'A garage wall clad in vertical wood slats above a paver pool deck, with black planters of snake plants and the corner of a pool.', fp: '50% 50%', fpP: '55% 50%' },
  2428: { alt: 'A rectangular pool with a blue glass mosaic spillway, a gray paver deck, black planters along a white wall and a strip of turf.', fp: '50% 50%', fpP: '45% 50%' },
  2430: { alt: 'A rectangular pool with a tanning ledge and attached spa in a gray paver deck, a black louvered pergola beyond where two workers finish an outdoor kitchen.', fp: '50% 50%' },
  2433: { alt: 'An L-shaped outdoor kitchen in stacked stone with black counters, a stainless grill, side burner, sink and doors under a wood-plank ceiling and a stainless hood.', fp: '50% 50%', fpP: '45% 50%' },
  2434: { alt: 'A covered outdoor kitchen with black counters on stacked stone bases, a stainless grill, sink and griddle, a stainless island hood and a ceiling fan.', fp: '50% 50%', fpP: '45% 50%' },
  2436: { alt: 'A rust-colored stucco house with a white-railed balcony over an arched patio, wicker seating, a built-in TV cabinet and a paver floor.', fp: '50% 50%' },
  2437: { alt: 'A covered patio with a gray wicker sectional, a built-in fireplace, a TV niche and wood shelves under ceiling fans, opening onto a pool and an outdoor kitchen.', fp: '50% 50%', fpP: '40% 50%' },
  2438: { alt: 'A raised spa clad in blue glass mosaic tile spilling into a pool with gray stone coping, a block retaining wall and a white gate behind.', fp: '50% 50%' },
  2439: { alt: 'A free-form pool with blue mosaic tile trim, gray concrete coping and a raised spa, wide steps up to a white gate and a block retaining wall.', fp: '50% 50%', fpP: '55% 50%' },
  2440: { alt: 'A kidney-shaped pool with a shallow ledge and gray concrete coping, a raised spa, steps up to a white gate and turf on both sides.', fp: '50% 50%' },
  2442: { alt: 'An outdoor kitchen with white stucco bases, a gray concrete counter, a stainless grill, side burner, drawers and refrigerator, two wood posts and a pool beyond.', fp: '50% 50%', fpP: '45% 50%' },
  2443: { alt: 'A paver patio along a low stacked block wall with potted red poinsettias, a black iron fence and an open lawn beyond.', fp: '50% 50%', fpP: '40% 50%' },
  2444: { alt: 'A low stacked block wall topped with potted red poinsettias along a black iron fence, beside a gray paver patio.', fp: '50% 50%', fpP: '35% 50%' },
  2448: { alt: 'A gray paver patio under a white patio cover with wicker chairs and a ceiling fan, beside a two-story stucco house and block walls.', fp: '50% 50%', fpP: '55% 50%' },
  2037: { alt: 'A stone-clad outdoor kitchen with a stainless grill, side burner and sink framed by white pergola posts, a tiered fountain and turf behind.', fp: '50% 50%', fpP: '40% 50%' },
  2008: { alt: 'The backyard before: an above-ground oval pool on a wood deck with patio furniture, seen from an upper deck.', fp: '55% 50%' },
  2009: { alt: 'A covered patio with stucco arches, wood ceiling fans and a wicker sectional facing a kidney-shaped pool, turf and block retaining walls.', fp: '50% 55%' },
  2010: { alt: 'The backyard before: bark mulch, a small lawn and a paver patio behind a two-story white stucco house.', fp: '50% 60%' },
  2011: { alt: 'A backyard with a concrete slab and turf strips, a black pergola, a black privacy wall, a hammock and wicker seating.', fp: '50% 55%' },
  2429: { alt: 'Crew members installing an outdoor kitchen under a black louvered pergola with ceiling fans.' },
  // — General remodeling —
  2486: { alt: 'An open living room under a vaulted white ceiling with recessed lights, a black marble fireplace wall, gray sofas, a wall-mounted TV and wide oak plank floor.', fp: '50% 70%' },
  2483: { alt: 'A single-story house in white stucco and black board-and-batten with black-framed windows, a wood-slat entry and large concrete pavers set in turf.', fp: '50% 50%', fpP: '55% 50%' },
  2482: { alt: 'An entry clad in vertical wood slats with black trim around a tall oak double door, concrete pavers set in turf and low plantings.', fp: '50% 50%' },
  2488: { alt: 'A bedroom with a vaulted ceiling, a low platform bed in white bedding, a gray chaise, a wall-mounted TV and sliding doors to a turf yard.', fp: '50% 50%', fpP: '55% 50%' },
  2474: { alt: 'A bedroom with a vaulted ceiling and a clerestory window, a wood platform bed, a gray tufted chaise and sliding glass doors open to a yard.', fp: '50% 50%', fpP: '45% 50%' },
  2484: { alt: 'A long hallway with wide oak plank floor, white walls, flat oak doors with black hinges and a large black-framed mirror.' },
  2487: { alt: 'A bedroom with a low platform bed, a gray tufted chaise under an arc floor lamp, a wall-mounted TV and a black glass partition to a bathroom.', fp: '50% 50%', fpP: '60% 50%' },
  1824: { alt: 'An open living area with light plank floor, a cream sofa facing a slatted wood fireplace wall and a TV, a kitchen with pendants and sliding doors beyond.', fp: '50% 50%', fpP: '55% 50%' },
  2502: { alt: 'A dining room with a vaulted ceiling and a wood beam, a lantern chandelier over a long table with white upholstered chairs, wainscoted walls and oak floor.', fp: '50% 30%' },
  2504: { alt: 'A white shaker kitchen with cabinets to the ceiling, a white range hood, a marble mosaic backsplash, a stainless range and marble-look quartz counters.', fp: '50% 50%', fpP: '40% 50%' },
  2505: { alt: 'A staircase with dark wood treads and risers and a black metal railing with slanted balusters, seen from the landing above.' },
  2506: { alt: 'A bedroom with white vertical shiplap, a tall tufted headboard between brass swing-arm sconces, dark nightstands, an upholstered bench and a frosted glass door.', fp: '50% 50%', fpP: '55% 50%' },
  2507: { alt: 'A bedroom with a nailhead-trim upholstered bed, black nightstands with lamps, a tufted gray bench on a white geometric rug and two animal prints above.' },
  2508: { alt: 'A bedroom with a blush channel-tufted velvet bed, lavender pillows, glass-base lamps on dark nightstands and two tall white windows.' },
  2509: { alt: 'A bedroom with three tall double-hung windows looking onto a lawn, the foot of a blush upholstered bed, a table lamp and a framed print.', fp: '50% 50%', fpP: '45% 50%' },
  2510: { alt: 'A walk-in closet with light gray wood-grain shelving, hanging rods, a stack of drawers and oak plank floor.' },
};

/** A described photo, ready for a tile, a pair or a print. */
export interface Photo extends PhotoNote {
  media: number;
  src: ImageMetadata;
}

export async function photo(id: number): Promise<Photo> {
  const note = PHOTOS[id];
  if (!note) throw new Error(`src/data/galleries.ts: media ${id} has no alt text yet (PHOTOS): describe what is visible before it is shown`);
  return { media: id, src: await media(id), ...note };
}

// ——— The six sub-galleries (spec 5.1) ———
/** A before/after pair: a slider pair registered for the homepage (work/data.ts), or a
 *  picture-in-picture of two photos (the small "before" becomes the inset). */
type PairDef = { home: 'kitchen' | 'bath' | 'addition' } | { before: number; after: number };

interface GalleryDef {
  key: SeriesKey;
  /** The homepage's compare-tab label for this service (Kitchen, Bath…) */
  tab?: string;
  order: number[];
  wide?: number[];
  out: { ids: number[]; why: string }[];
  pairs: PairDef[];
  onSite: number[];
}

// prettier-ignore
const DEFS: GalleryDef[] = [
  { key: 'kitchens', tab: 'Kitchen',
    order: [1979, 1969, 1968, 1819, 5430, 2341, 4950, 1972],
    out: [{ ids: [1971], why: 'profanity magnet, until retouched' }, { ids: [1970], why: 'lived-in clutter' },
          { ids: [1977], why: 'the Before & after "after" already (design review: its fridge magnets, at most twice a page)' }],
    pairs: [{ home: 'kitchen' }, { before: 1978, after: 1977 }], onSite: [] },
  { key: 'bathrooms', tab: 'Bath',
    order: [4569, 2351, 4568, 2348, 2363, 2367, 2373, 2374, 2375, 2196, 1992, 4860, 4587, 2353, 2350, 2357, 2368, 2364, 2365, 2349, 2359, 2372, 124, 125], wide: [4569],
    out: [{ ids: [2355, 2356], why: 'child portraits' }, { ids: [2366], why: 'bath-mat text' }, { ids: [2354], why: 'smeared' },
          { ids: [2358, 2361, 2362, 767], why: 'video frames / Tier 4' }, { ids: [850], why: 'upscaled' }, { ids: [2360], why: 'tape in the mirror' }, { ids: [2371], why: 'pre-clean' }],
    pairs: [{ home: 'bath' }, { before: 2195, after: 1992 }], onSite: [] },
  { key: 'adus', tab: 'ADU',
    order: [2553, 4785, 3759, 2551, 2550, 2548, 1823, 2554, 2558, 2555, 2557, 2556, 2559, 2544, 2545, 2546, 2076, 2542], wide: [2553],
    out: [{ ids: [2543], why: 'near-duplicate of 2542' }, { ids: [2560], why: 'appliance label' }, { ids: [2562, 2561, 2563, 2547], why: 'in Before & after / On site' }],
    pairs: [{ before: 2562, after: 2076 }, { before: 2079, after: 1823 }], onSite: [2547, 2561, 2563] },
  { key: 'additions', tab: 'Addition',
    order: [2467, 2461, 2462, 2464, 2465, 2466, 1822, 2468, 2056, 2469], wide: [2467],
    out: [{ ids: [2057, 2463], why: 'roofer without fall protection; crew consent' }, { ids: [2470], why: 'safe, fingertip' }],
    pairs: [], onSite: [] },
  { key: 'backyards', tab: 'Backyard',
    order: [2418, 1821, 2408, 2405, 2406, 2407, 4217, 2447, 2441, 2431, 2435, 2409, 2410, 2411, 2412, 2413, 2414, 2415, 2417, 2419, 2420, 2421, 2422, 2424, 2425, 2426, 2427, 2428, 2430, 2429, 2433, 2434, 2436, 2437, 2438, 2439, 2440, 2442, 2443, 2444, 2448, 2009, 2011, 2037], wide: [2418],
    out: [{ ids: [2445], why: '320 px' }, { ids: [2446], why: '600 × 800; ask for the original first' }, { ids: [929, 936, 937, 938, 939], why: 'soft video frames' }, { ids: [2008], why: 'the "before", in the pair' }, { ids: [2423], why: 'a street sign names the street (the client\'s address)' }],
    pairs: [{ before: 2008, after: 2009 }, { before: 2010, after: 2011 }], onSite: [] },
  { key: 'general',
    order: [2486, 2483, 2482, 2488, 2474, 2484, 2487, 1824, 2502, 2504, 2505, 2506, 2507, 2508, 2509, 2510], wide: [2486],
    out: [{ ids: [2097], why: '948 px, over-compressed (Q9)' }, { ids: [2095, 2489, 2494], why: 'listing shoot (Q9)' }, { ids: [2491, 2496, 2497, 2498, 2499], why: '800-px frames' },
          { ids: [2492], why: 'family photo, pet' }, { ids: [2485], why: 'distorted duplicate of 2486' }, { ids: [2470], why: 'safe' },
          { ids: [2501], why: 'the yard sign: proof on About and Contact, not work' }, { ids: [4785], why: 'an ADU photo' }, { ids: [2503], why: 'colour cast' },
          { ids: [2462, 2463, 2464, 2465, 2466, 2467, 2468, 2469], why: 'room-addition build photos (moved to Room additions)' }],
    pairs: [], onSite: [] },
];

/** The sub-galleries built this review round (src/data/scope.ts GALLERIES_BUILT, which routes.ts
 *  applies: their `built` is true); the others link to the hub meanwhile. */
export const BUILT: readonly string[] = GALLERIES_BUILT;

export interface SubGallery {
  key: SeriesKey;
  service: SeriesItem;
  /** '/kitchen-remodeling-gallery/' */
  path: string;
  /** The homepage's compare-tab label (Kitchen, Bath, ADU, Addition, Backyard) */
  tab?: string;
  /** "{N} photos" after curation */
  count: number;
  order: readonly number[];
  wide: readonly number[];
  out: readonly { ids: number[]; why: string }[];
  built: boolean;
}

/** The six sub-galleries, in series order (Garage conversions has none). */
export const subGalleries: readonly SubGallery[] = DEFS.map((d) => {
  const service = seriesItem(d.key);
  if (!service.gallery) throw new Error(`src/data/galleries.ts: ${service.word} has no sub-gallery in series.ts`);
  const dup = d.order.find((id, i) => d.order.indexOf(id) !== i);
  if (dup) throw new Error(`src/data/galleries.ts: media ${dup} twice in ${service.word}`);
  return Object.freeze({
    key: d.key,
    service,
    path: service.gallery,
    tab: d.tab,
    count: d.order.length,
    order: d.order,
    wide: d.wide ?? [],
    out: d.out,
    built: route(service.gallery).built,
  });
});

const byPath = new Map(subGalleries.map((g) => [g.path, g]));
const byKey = new Map(subGalleries.map((g) => [g.key, g]));
const defOf = (key: SeriesKey) => DEFS.find((d) => d.key === key)!;

/** The sub-gallery at a path ('/adu-gallery/'), or undefined. */
export const galleryOfPath = (path: string): SubGallery | undefined => byPath.get(path);

/** The sub-gallery of a service, or undefined (Garage conversions). */
export const galleryOf = (key: SeriesKey): SubGallery | undefined => byKey.get(key);

/** "{N} photos" of a service's sub-gallery (0 when it has none). */
export const galleryCount = (key: SeriesKey): number => byKey.get(key)?.count ?? 0;

/** Where a link to a sub-gallery goes: the page once it is built, the hub until then. */
export const galleryHref = (g: SubGallery): string => href(g.path, href('/gallery/', '/#work'));

/** The "Next gallery" loop (spec 1.9): Kitchens → Bathrooms → ADUs → Room additions → Backyards →
 *  General remodeling → Kitchens. */
export function nextGallery(g: SubGallery): { next: SubGallery; index: string; total: string } {
  const i = subGalleries.indexOf(g);
  const next = subGalleries[(i + 1) % subGalleries.length];
  return { next, index: String(subGalleries.indexOf(next) + 1).padStart(2, '0'), total: String(subGalleries.length).padStart(2, '0') };
}

// ——— Tiles, pairs, prints ———
/** The photos of a sub-gallery in curated order (Gallery.astro packs them). */
export async function galleryPhotos(g: SubGallery): Promise<(Photo & { keepWide: boolean })[]> {
  return Promise.all(g.order.map(async (id) => ({ ...(await photo(id)), keepWide: g.wide.includes(id) })));
}

/** A shot of a pair (the homepage's Shot, plus the width of the photo for the sizing rule). */
export type PairShot = Shot & { cropW: number };
/** A before/after pair for work/Compare.astro on the inner pages: the homepage's Pair shape, its
 *  `tab` the homepage tab label, its title the series word; no text (showText false). */
export type GalleryPair = Pair & { before: PairShot; after: PairShot };

const shotOf = (p: Photo): PairShot => ({ src: p.src, alt: p.alt, fp: p.fp ?? '50% 50%', cropW: p.src.width });
const homeShot = (s: Shot): PairShot => ({ ...s, cropW: s.src.width });

async function pairOf(def: PairDef, tab: string, word: string): Promise<GalleryPair> {
  if ('home' in def) {
    const h = homePairs.find((p) => p.id === def.home);
    if (!h) throw new Error(`src/data/galleries.ts: no homepage pair "${def.home}"`);
    return { ...h, tab, title: word, text: '', before: homeShot(h.before), after: homeShot(h.after) };
  }
  const [before, after] = await Promise.all([photo(def.before), photo(def.after)]);
  return { id: homePairs.find((p) => p.tab === tab)?.id ?? 'kitchen', tab, title: word, text: '', mode: 'pip', before: shotOf(before), after: shotOf(after) };
}

/** A sub-gallery's before/after pairs, stacked (Compare layout="stack"). */
export async function galleryPairs(g: SubGallery): Promise<GalleryPair[]> {
  return Promise.all(defOf(g.key).pairs.map((d) => pairOf(d, g.tab ?? g.service.word, g.service.word)));
}

/** The gallery hub's Before & after (spec 5.2): the homepage tabs, each with its service's pairs
 *  stacked; Addition is the homepage's registered pair (m2461 → m2467). */
export const HUB_TABS = ['Kitchen', 'Bath', 'ADU', 'Backyard', 'Addition'] as const;
export async function hubPairs(): Promise<GalleryPair[]> {
  const out: GalleryPair[] = [];
  for (const tab of HUB_TABS) {
    const g = subGalleries.find((x) => x.tab === tab)!;
    const defs: PairDef[] = tab === 'Addition' ? [{ home: 'addition' }] : defOf(g.key).pairs;
    out.push(...(await Promise.all(defs.map((d) => pairOf(d, tab, g.service.word)))));
  }
  return out;
}

/** The contact band's photo on a service's pages (spec 4.0, "Band preselect · photo"), never the
 *  gallery's tile 1; Garage conversions and General remodeling keep the band's default door. */
// (Kitchens: m1968, as on the Kitchens page, centered on its range and hood; design review)
const BAND: Partial<Record<SeriesKey, { id: number; fp?: string; alt?: string }>> = {
  kitchens: {
    id: 1968,
    fp: '58% 50%',
    // (what the band's 4:5 window shows: the pendants stay outside it)
    alt: 'Kitchen with wood-grain lower cabinets, white upper cabinets, a white herringbone backsplash and a black range under a chimney hood, beside a white quartz island',
  },
  bathrooms: { id: 2374 },
  adus: { id: 2551 },
  additions: { id: 2056 },
  backyards: { id: 2441 },
};

/** The band photo of a sub-gallery's service, for sections/Contact.astro `photo` (its 4:5 frame
 *  shows `cropW` pixels of the width), or undefined for the default. */
export async function bandPhoto(g: SubGallery): Promise<{ src: ImageMetadata; alt: string; cropW: number; fp: string } | undefined> {
  const band = BAND[g.key];
  if (!band) return undefined;
  const p = await photo(band.id);
  const w = p.src.width / p.src.height > 0.8 ? Math.floor(p.src.height * 0.8) : p.src.width;
  return { src: p.src, alt: band.alt ?? p.alt, cropW: w, fp: band.fp ?? p.fp ?? '50% 50%' };
}

/** A print of an "On site" strip. */
export interface OnSiteShot {
  src: ImageMetadata;
  alt: string;
  cropW: number;
}
const printOf = (p: Photo): OnSiteShot => ({ src: p.src, alt: p.alt, cropW: p.src.width });

/** A sub-gallery's "On site" strip (ADUs only), or the hub's (spec 3.4: in build order). */
export async function onSite(g: SubGallery | 'hub'): Promise<OnSiteShot[]> {
  const ids = g === 'hub' ? [2547, 2561, 2464, 2465, 2429] : defOf(g.key).onSite;
  return (await Promise.all(ids.map(photo))).map(printOf);
}
