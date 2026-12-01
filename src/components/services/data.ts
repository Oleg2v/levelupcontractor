/**
 * 01 Services — card content.
 *
 * Titles and one-liners come from content.ts (their homepage copy). No prices anywhere: pricing
 * is covered at the in-person consultation. The ADU and garage cards keep only the published
 * "Typical Timeline" from levelupcontractor.com/adu-contractor-los-angeles (site.ts → aduTypes).
 *
 * Photos are the client's own project photos, cropped to a near-portrait frame (0.93) so the
 * 4:5 card window has room for a little horizontal parallax. Alt text only describes what is visible.
 *   kitchen-island       ← 2025_01_1-kitchen-remodeling.webp
 *   bath-oak-vanity      ← 2026_06_Bathroom-2-1.jpeg
 *   adu-orange-tree      ← 2025_01_adu_gallery-13.webp
 *   garage-adu-living    ← 2025_01_adu_gallery-10.webp  (the finished unit of their garage-to-ADU set)
 *   additions-4x5        ← room_addition_gallery-7 (m2467), the series' Room additions cover crop
 *                          (design spec Q2: the vaulted great room m2486 is General remodeling's)
 *   backyard-pergola     ← 2025_01_backyard-gallery-14.webp
 *
 * Links (design spec 1.5): each card goes to its service page once that page is built, as a door
 * (data-vt="deeper": its photo and title become the page's cover photo and word). Until then it
 * keeps a fallback: the kitchens, bathrooms, room additions and backyards cards go to the services
 * hub once that is built (else to their live page); the ADU and garage cards keep the 3D studio
 * their "Design yours in 3D" names. Services.astro resolves them (src/layouts/links.ts).
 */
import type { ImageMetadata } from 'astro';
import { services } from '../../data/content';
import { aduTypes, company } from '../../data/site';
import { coverPortrait, seriesItem, type SeriesKey } from '../../data/series';

import kitchen from '../../assets/photos/services/kitchen-island.jpg';
import bath from '../../assets/photos/services/bath-oak-vanity.jpg';
import adu from '../../assets/photos/services/adu-orange-tree.jpg';
import garage from '../../assets/photos/services/garage-adu-living.jpg';
import backyard from '../../assets/photos/services/backyard-pergola.jpg';

// Room additions: the series' 4:5 cover crop of m2467 (covers/additions-4x5.jpg)
const additionsCrop = coverPortrait(seriesItem('additions'))!;

type Key = (typeof services)[number]['key'];

/** Where a card links: the service page, or one of the fallbacks of the header comment. */
export interface CardLink {
  href: string;
  external: boolean;
  cta: string;
  /** spoken after the title for screen readers, e.g. "kitchen remodeling page, opens in a new tab" */
  srHint: string;
  /** a door to the service page (spec 1.12): data-vt="deeper", photo and title named */
  door?: boolean;
}

export interface ServiceCard extends CardLink {
  key: Key;
  /** The series item the card stands for (its page: series.ts path) */
  series: SeriesKey;
  index: string;
  title: string;
  text: string;
  img: ImageMetadata;
  alt: string;
  /** object-position (focal point) inside the card frame */
  position: string;
  /** published figures only (never prices); rendered as a small spec table */
  spec?: { label?: string; rows: { k: string; v: string }[] };
  /** The link once the service page is built */
  page: CardLink;
}

const months = ([a, b]: readonly [number, number]) => `${a}–${b} months`;

const site = company.liveSite;
const pages = {
  kitchen: `${site}/kitchen-remodeling-los-angeles/`,
  bath: `${site}/bathroom-remodeling-los-angeles/`,
  addition: `${site}/room-addition-los-angeles/`,
  backyard: `${site}/backyard-remodeling/`,
} as const;

const media: Record<Key, { img: ImageMetadata; alt: string; position: string }> = {
  kitchen: {
    img: kitchen,
    alt: 'Kitchen with a white waterfall island, three wood-back bar stools and glass teardrop pendants',
    position: '50% 50%',
  },
  bath: {
    img: bath,
    alt: 'Bathroom with a floating oak vanity, a backlit round mirror and matte black fixtures',
    position: '50% 50%',
  },
  adu: {
    img: adu,
    alt: 'Gray stucco ADU with a black wall lantern and a window under the branches of an orange tree',
    position: '50% 50%',
  },
  garage: {
    img: garage,
    alt: 'View through an open door into a bright living area with a gray sofa, a bar stool at the counter and a glass door open to the outside',
    position: '50% 50%',
  },
  addition: {
    img: additionsCrop.src,
    alt: 'Tan stucco room addition with white trim, a two-pane window and white French doors opening onto a paver patio',
    position: '50% 45%',
  },
  backyard: {
    img: backyard,
    alt: 'Curved white wood pergola over artificial turf with a tiered fountain beneath it',
    position: '50% 50%',
  },
};

const copy = Object.fromEntries(services.map((s) => [s.key, s])) as Record<Key, (typeof services)[number]>;

/** The series item of each card (its service page). */
const SERIES: Record<Key, SeriesKey> = { kitchen: 'kitchens', bath: 'bathrooms', adu: 'adus', garage: 'garage', addition: 'additions', backyard: 'backyards' };

const card = (key: Key, i: number, link: CardLink & Pick<ServiceCard, 'spec'>): ServiceCard => ({
  key,
  series: SERIES[key],
  index: String(i + 1).padStart(2, '0'),
  title: copy[key].title,
  text: copy[key].text,
  ...media[key],
  ...link,
  // once the page is built: an internal door, "Explore <the series word>" with the arrow
  page: { href: seriesItem(SERIES[key]).path, external: false, cta: `Explore ${seriesItem(SERIES[key]).word.replace(/^(?!ADU)\w/, (c) => c.toLowerCase())}`, srHint: '', door: true },
});

const design3d = { href: '#design-your-adu', external: false, cta: 'Design yours in 3D' } as const;

/** The cards with their fallback links (Services.astro switches each to its page once built). */
export const cards: ServiceCard[] = [
  card('kitchen', 0, { href: pages.kitchen, external: true, cta: 'Explore kitchens', srHint: 'kitchen remodeling page, opens in a new tab' }),
  card('bath', 1, { href: pages.bath, external: true, cta: 'Explore bathrooms', srHint: 'bathroom remodeling page, opens in a new tab' }),
  card('adu', 2, {
    ...design3d,
    srHint: 'design your ADU in 3D',
    spec: {
      label: 'Typical timeline',
      rows: [
        { k: aduTypes.detached.label, v: months(aduTypes.detached.months) },
        { k: aduTypes.jadu.label, v: months(aduTypes.jadu.months) },
      ],
    },
  }),
  card('garage', 3, {
    ...design3d,
    srHint: 'design your garage conversion in 3D',
    spec: {
      rows: [{ k: 'Typical timeline', v: months(aduTypes.garage.months) }],
    },
  }),
  card('addition', 4, { href: pages.addition, external: true, cta: 'Explore room additions', srHint: 'room additions page, opens in a new tab' }),
  card('backyard', 5, { href: pages.backyard, external: true, cta: 'Explore backyards', srHint: 'backyard remodeling page, opens in a new tab' }),
];

export const total = String(cards.length).padStart(2, '0');
