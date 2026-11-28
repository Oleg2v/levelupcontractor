/**
 * 03 Our work — content for the before/after stage and the gallery.
 *
 * Every photo is the client's own (levelupcontractor.com/wp-content/uploads, 2025/01 set).
 * Copy only describes what is visible in the photos; no claims, numbers or locations.
 *
 * Slider pairs ("slider") were registered in Python/PIL: the "before" shot is scaled and
 * shifted onto the "after" shot's pixel grid (window frames used as landmarks), then both
 * were cropped to the same rectangle — so the two files have identical dimensions and any
 * object-position crops them identically. Pairs shot from different spots use the
 * "then / now" picture-in-picture variant ("pip") instead of a misleading slider.
 *
 * fp  = focal point (CSS object-position) on phones (4:5 frame)
 * fpD = focal point on desktop (~1:1 frame); defaults to fp
 */
import type { ImageMetadata } from 'astro';

import kitchenBefore from '../../assets/photos/work/kitchen-before.jpg';
import kitchenAfter from '../../assets/photos/work/kitchen-after.jpg';
import bathBefore from '../../assets/photos/work/bath-before.jpg';
import bathAfter from '../../assets/photos/work/bath-after.jpg';
import aduBefore from '../../assets/photos/work/adu-before.webp';
import aduAfter from '../../assets/photos/work/adu-after.webp';
import yardBefore from '../../assets/photos/work/backyard-before.webp';
import yardAfter from '../../assets/photos/work/backyard-after.webp';
import additionBefore from '../../assets/photos/work/addition-before.webp';
import additionAfter from '../../assets/photos/work/addition-after.webp';

import gKitchenDark from '../../assets/photos/work/g-kitchen-dark-uppers.webp';
import gKitchenWhite from '../../assets/photos/work/g-kitchen-white-shaker.webp';
import gKitchenOlive from '../../assets/photos/work/g-kitchen-olive.webp';
import gBathTub from '../../assets/photos/work/g-bath-freestanding-tub.webp';
import gBathHex from '../../assets/photos/work/g-bath-hex-tile.webp';
import gBathWood from '../../assets/photos/work/g-bath-wood-wall.webp';
import gBathMirrors from '../../assets/photos/work/g-bath-round-mirrors.webp';
import gAduExterior from '../../assets/photos/work/g-adu-exterior.webp';
import gAduKitchen from '../../assets/photos/work/g-adu-kitchen.webp';
import gAduBedroom from '../../assets/photos/work/g-adu-bedroom.webp';
import gAduShower from '../../assets/photos/work/g-adu-shower.webp';
import gYardDusk from '../../assets/photos/work/g-backyard-pool-dusk.webp';
import gYardDeck from '../../assets/photos/work/g-backyard-pool-deck.webp';
import gYardFire from '../../assets/photos/work/g-backyard-fire-pit.webp';
import gYardShower from '../../assets/photos/work/g-backyard-outdoor-shower.webp';
import gAddSlats from '../../assets/photos/work/g-addition-wood-slats.webp';
import gAddCourt from '../../assets/photos/work/g-addition-courtyard.webp';
import gAddBedroom from '../../assets/photos/work/g-addition-bedroom.webp';
import gAduLiving from '../../assets/photos/work/g-adu-living.webp';
import gAduVanity from '../../assets/photos/work/g-adu-vanity.webp';
import gYardPergola from '../../assets/photos/work/g-backyard-pergola.webp';
import gYardSlat from '../../assets/photos/work/g-backyard-slat-wall.webp';

export type Category = 'kitchen' | 'bath' | 'adu' | 'backyard' | 'addition';

export interface Shot {
  src: ImageMetadata;
  alt: string;
  fp: string;
  fpD?: string;
}

export interface Pair {
  id: Category;
  tab: string;
  title: string;
  text: string;
  mode: 'slider' | 'pip';
  before: Shot;
  after: Shot;
}

export const pairs: Pair[] = [
  {
    id: 'kitchen',
    tab: 'Kitchen',
    title: 'Kitchen remodel',
    text: 'Granite and terracotta out. A white waterfall island, flat-panel cabinets and glass pendants in.',
    mode: 'slider',
    before: {
      src: kitchenBefore,
      alt: 'The kitchen before the remodel: wood cabinets, dark granite counters and terracotta floor tile.',
      fp: '50% 45%',
      fpD: '50% 36%',
    },
    after: {
      src: kitchenAfter,
      alt: 'The same kitchen after: white and wood slab cabinets, a white waterfall island with stools and three glass pendant lights.',
      fp: '50% 45%',
      fpD: '50% 36%',
    },
  },
  {
    id: 'bath',
    tab: 'Bath',
    title: 'Bathroom remodel',
    text: 'The stone-mosaic shower came out. A glass corner shower with a bench, a freestanding tub and patterned tile went in.',
    mode: 'slider',
    before: {
      src: bathBefore,
      alt: 'The bathroom during demolition: pebble-tile shower walls and a half-removed tub platform.',
      fp: '50% 40%',
      fpD: '50% 38%',
    },
    after: {
      src: bathAfter,
      alt: 'The same bathroom after: a glass corner shower with a tiled bench and black fixtures, patterned floor tile and a freestanding tub.',
      fp: '50% 40%',
      fpD: '50% 38%',
    },
  },
  {
    id: 'adu',
    tab: 'ADU',
    title: 'ADU build',
    text: 'From open framing on a bare slab to a finished kitchen and living room.',
    mode: 'pip',
    before: {
      src: aduBefore,
      alt: 'The ADU during construction: open wall framing, exposed ceiling joists and a concrete floor.',
      fp: '46% 55%',
    },
    after: {
      src: aduAfter,
      alt: 'The finished ADU: a white kitchen with an island and two stools, wood-look floors and a wall-mounted TV.',
      fp: '42% 45%',
    },
  },
  {
    id: 'backyard',
    tab: 'Backyard',
    title: 'Backyard remodel',
    text: 'An above-ground pool and a wood deck became a covered patio facing a new pool and lawn.',
    mode: 'pip',
    before: {
      src: yardBefore,
      alt: 'The backyard before: an above-ground pool surrounded by a wood deck and patio furniture.',
      fp: '64% 50%',
    },
    after: {
      src: yardAfter,
      alt: 'The backyard after: a covered patio with ceiling fans and outdoor seating facing a new pool.',
      fp: '48% 55%',
    },
  },
  {
    id: 'addition',
    tab: 'Addition',
    title: 'Room addition',
    text: 'A foundation trench along the old wall, then a finished addition with French doors to the patio.',
    mode: 'pip',
    before: {
      src: additionBefore,
      alt: 'Before the addition: a foundation trench dug along the side of the house.',
      fp: '40% 55%',
    },
    after: {
      src: additionAfter,
      alt: 'The finished room addition: stucco walls, a window and French doors opening onto a paver patio.',
      fp: '85% 55%',
    },
  },
];

export interface GalleryItem {
  id: string;
  cat: Category;
  src: ImageMetadata;
  alt: string;
  caption: string;
  /** wide = spans two grid columns (~5:3); tall = one column (4:5) */
  shape: 'wide' | 'tall';
  fp: string;
}

export const filters: { id: 'all' | Category; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'bath', label: 'Bath' },
  { id: 'adu', label: 'ADU' },
  { id: 'backyard', label: 'Backyard' },
  { id: 'addition', label: 'Addition' },
];

export const catLabel: Record<Category, string> = {
  kitchen: 'Kitchen',
  bath: 'Bath',
  adu: 'ADU',
  backyard: 'Backyard',
  addition: 'Addition',
};

/**
 * Order is composed for the 4-column desktop rhythm — rows of W P P / P P W / P W P and
 * one row of four portraits — and every filter adds up to whole rows (Kitchen, Bath and
 * Addition fill one row, ADU and Backyard two). On the 2-column phone grid
 * `grid-auto-flow: dense` pairs the portraits, so every state closes flush.
 */
export const gallery: GalleryItem[] = [
  {
    id: 'yard-dusk', cat: 'backyard', src: gYardDusk, shape: 'wide', fp: '50% 62%',
    caption: 'Pool, turf and concrete pavers at golden hour',
    alt: 'Backyard at golden hour: a kidney-shaped pool, turf with concrete pavers and a wooden lounger with orange cushions.',
  },
  {
    id: 'bath-wood', cat: 'bath', src: gBathWood, shape: 'tall', fp: '62% 50%',
    caption: 'Wood-look tile wall, walk-in shower and a black tub',
    alt: 'Bathroom with a wood-look tile wall, a walk-in shower with a black rain head and a black freestanding tub.',
  },
  {
    id: 'kitchen-olive', cat: 'kitchen', src: gKitchenOlive, shape: 'tall', fp: '57% 50%',
    caption: 'Olive green lowers under white uppers',
    alt: 'Kitchen with olive green lower cabinets, white upper cabinets, a white subway tile backsplash and a stainless range.',
  },
  {
    id: 'adu-bedroom', cat: 'adu', src: gAduBedroom, shape: 'tall', fp: '50% 50%',
    caption: 'ADU bedroom with a mirrored closet',
    alt: 'ADU bedroom with a mirrored sliding closet, a bedside lamp and folded white towels on the bed.',
  },
  {
    id: 'bath-hex', cat: 'bath', src: gBathHex, shape: 'tall', fp: '50% 44%',
    caption: 'Black hex tile behind a floating wood vanity',
    alt: 'Bathroom with a black hexagon tile wall, a lighted mirror and a floating wood vanity.',
  },
  {
    id: 'kitchen-dark', cat: 'kitchen', src: gKitchenDark, shape: 'wide', fp: '50% 58%',
    caption: 'Dark slab uppers, a long island and a wood chandelier',
    alt: 'Kitchen with dark slab upper cabinets, wood-look lower cabinets, a long white island with four stools and a sculptural wood chandelier.',
  },
  {
    id: 'yard-shower', cat: 'backyard', src: gYardShower, shape: 'tall', fp: '50% 58%',
    caption: 'Outdoor shower with a slatted wood wall',
    alt: 'Outdoor shower on a small deck with a slatted wood wall, a white vinyl fence and turf in front.',
  },
  {
    id: 'add-slats', cat: 'addition', src: gAddSlats, shape: 'wide', fp: '50% 56%',
    caption: 'Wood slat screens and a new entry',
    alt: 'Modern entry with vertical wood slat screens, a wood front door, black fascia and concrete pavers set in turf.',
  },
  {
    id: 'adu-shower', cat: 'adu', src: gAduShower, shape: 'tall', fp: '50% 45%',
    caption: 'ADU shower in white tile',
    alt: 'ADU shower with white tile walls, a glass panel, a hand shower and a built-in niche.',
  },
  {
    id: 'adu-living', cat: 'adu', src: gAduLiving, shape: 'tall', fp: '40% 50%',
    caption: 'ADU living room under a zigzag pendant',
    alt: 'ADU living room with a gray sofa, yellow pillows and a zigzag pendant light, with the bedroom beyond.',
  },
  {
    id: 'bath-mirrors', cat: 'bath', src: gBathMirrors, shape: 'tall', fp: '42% 50%',
    caption: 'Two round backlit mirrors over a floating double vanity',
    alt: 'Bathroom with two round backlit mirrors, a floating wood double vanity and a glass walk-in shower.',
  },
  {
    id: 'yard-pergola', cat: 'backyard', src: gYardPergola, shape: 'tall', fp: '50% 50%',
    caption: 'White pergola over a paver walkway',
    alt: 'White pergola over a paver walkway along the side of a house.',
  },
  {
    id: 'kitchen-white', cat: 'kitchen', src: gKitchenWhite, shape: 'tall', fp: '40% 50%',
    caption: 'White shaker cabinets and a custom hood',
    alt: 'White shaker kitchen with a range hood, glass-front upper cabinets, a marble-look backsplash and a stainless range.',
  },
  {
    id: 'adu-exterior', cat: 'adu', src: gAduExterior, shape: 'wide', fp: '50% 62%',
    caption: 'A finished ADU under an orange tree',
    alt: 'Exterior of a gray stucco ADU with a large slider window, under an orange tree.',
  },
  {
    id: 'add-bedroom', cat: 'addition', src: gAddBedroom, shape: 'tall', fp: '52% 55%',
    caption: 'Vaulted bedroom with clerestory windows',
    alt: 'Bedroom with a vaulted ceiling, clerestory windows and a sliding glass door to the backyard.',
  },
  {
    id: 'bath-tub', cat: 'bath', src: gBathTub, shape: 'tall', fp: '40% 60%',
    caption: 'Freestanding tub beside a tall window',
    alt: 'Bathroom with a freestanding tub beside a tall window, a floating wood vanity with vessel sinks and dark floor tile.',
  },
  {
    id: 'adu-vanity', cat: 'adu', src: gAduVanity, shape: 'tall', fp: '50% 50%',
    caption: 'ADU bath with a shaker vanity',
    alt: 'ADU bathroom with a white shaker vanity, a mirror and a three-light bar above it.',
  },
  {
    id: 'yard-fire', cat: 'backyard', src: gYardFire, shape: 'tall', fp: '56% 62%',
    caption: 'Fire pit on pavers, pool beyond',
    alt: 'Round concrete fire pit on pavers, with turf and a pool beyond.',
  },
  {
    id: 'yard-deck', cat: 'backyard', src: gYardDeck, shape: 'wide', fp: '50% 56%',
    caption: 'Pool with a composite deck and pergola',
    alt: 'Pool with a wood-look composite deck, two loungers, a red umbrella and a pergola.',
  },
  {
    id: 'yard-slat', cat: 'backyard', src: gYardSlat, shape: 'tall', fp: '60% 60%',
    caption: 'Wood slat wall beside the pool',
    alt: 'Pool edge with gray pavers beside a vertical wood slat wall and a black planter.',
  },
  {
    id: 'adu-kitchen', cat: 'adu', src: gAduKitchen, shape: 'wide', fp: '58% 55%',
    caption: 'ADU kitchen with a breakfast bar',
    alt: 'ADU kitchen with white cabinets, a breakfast bar with two upholstered stools and a zigzag pendant light.',
  },
  {
    id: 'add-court', cat: 'addition', src: gAddCourt, shape: 'tall', fp: '46% 55%',
    caption: 'Courtyard pavers set in turf',
    alt: 'Courtyard of a white and black ranch house with large concrete pavers set in turf.',
  },
];
