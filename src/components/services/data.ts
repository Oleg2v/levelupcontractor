/**
 * 01 Services — card content.
 *
 * Titles and one-liners come from content.ts (their homepage copy). Prices appear ONLY where
 * the client publishes them: the ADU cost table on levelupcontractor.com/adu-contractor-los-angeles
 * ("Estimated Cost Range" / "Typical Timeline"), mirrored in site.ts → aduTypes.
 *
 * Photos are the client's own project photos, cropped to a near-portrait frame (0.93) so the
 * 4:5 card window has room for a little horizontal parallax. Alt text only describes what is visible.
 *   kitchen-island       ← 2025_01_1-kitchen-remodeling.webp
 *   bath-oak-vanity      ← 2026_06_Bathroom-2-1.jpeg
 *   adu-orange-tree      ← 2025_01_adu_gallery-13.webp
 *   garage-adu-living    ← 2025_01_adu_gallery-10.webp  (the finished unit of their garage-to-ADU set)
 *   addition-great-room  ← 2025_01_room_addition_gallery-5-1.webp
 *   backyard-pergola     ← 2025_01_backyard-gallery-14.webp
 */
import type { ImageMetadata } from 'astro';
import { services } from '../../data/content';
import { aduTypes, company } from '../../data/site';

import kitchen from '../../assets/photos/services/kitchen-island.jpg';
import bath from '../../assets/photos/services/bath-oak-vanity.jpg';
import adu from '../../assets/photos/services/adu-orange-tree.jpg';
import garage from '../../assets/photos/services/garage-adu-living.jpg';
import addition from '../../assets/photos/services/addition-great-room.jpg';
import backyard from '../../assets/photos/services/backyard-pergola.jpg';

type Key = (typeof services)[number]['key'];

export interface ServiceCard {
  key: Key;
  index: string;
  title: string;
  text: string;
  img: ImageMetadata;
  alt: string;
  /** object-position (focal point) inside the card frame */
  position: string;
  href: string;
  external: boolean;
  cta: string;
  /** spoken after the title for screen readers, e.g. "kitchen remodeling page, opens in a new tab" */
  srHint: string;
  /** published figures only; rendered as a small spec table */
  spec?: { label?: string; rows: { k: string; v: string }[] };
}

/** $150,000 → "$150k" */
const k = (n: number) => `$${Math.round(n / 1000)}k`;
const range = ([a, b]: readonly [number, number]) => `${k(a)}–${k(b)}`;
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
    alt: 'Grey stucco ADU with a black wall lantern and a window under the branches of an orange tree',
    position: '50% 50%',
  },
  garage: {
    img: garage,
    alt: 'View through an open door into a bright living area with a grey sofa, a bar stool at the counter and a glass door open to the outside',
    position: '50% 50%',
  },
  addition: {
    img: addition,
    alt: 'Vaulted living room with a black marble-look fireplace wall, two sofas and sliding doors to the pool',
    position: '50% 50%',
  },
  backyard: {
    img: backyard,
    alt: 'Curved white wood pergola over artificial turf with a tiered fountain beneath it',
    position: '50% 50%',
  },
};

const copy = Object.fromEntries(services.map((s) => [s.key, s])) as Record<Key, (typeof services)[number]>;

const card = (key: Key, i: number, link: Pick<ServiceCard, 'href' | 'external' | 'cta' | 'srHint' | 'spec'>): ServiceCard => ({
  key,
  index: String(i + 1).padStart(2, '0'),
  title: copy[key].title,
  text: copy[key].text,
  ...media[key],
  ...link,
});

const design3d = { href: '#design-your-adu', external: false, cta: 'Design yours in 3D' } as const;

export const cards: ServiceCard[] = [
  card('kitchen', 0, { href: pages.kitchen, external: true, cta: 'Explore kitchens', srHint: 'kitchen remodeling page, opens in a new tab' }),
  card('bath', 1, { href: pages.bath, external: true, cta: 'Explore bathrooms', srHint: 'bathroom remodeling page, opens in a new tab' }),
  card('adu', 2, {
    ...design3d,
    srHint: 'design your ADU in 3D',
    spec: {
      label: 'Estimated cost',
      rows: [
        { k: aduTypes.detached.label, v: range(aduTypes.detached.price) },
        { k: aduTypes.jadu.label, v: range(aduTypes.jadu.price) },
      ],
    },
  }),
  card('garage', 3, {
    ...design3d,
    srHint: 'design your garage conversion in 3D',
    spec: {
      rows: [
        { k: 'Estimated cost', v: range(aduTypes.garage.price) },
        { k: 'Typical timeline', v: months(aduTypes.garage.months) },
      ],
    },
  }),
  card('addition', 4, { href: pages.addition, external: true, cta: 'Explore room additions', srHint: 'room additions page, opens in a new tab' }),
  card('backyard', 5, { href: pages.backyard, external: true, cta: 'Explore backyards', srHint: 'backyard remodeling page, opens in a new tab' }),
];

export const total = String(cards.length).padStart(2, '0');
