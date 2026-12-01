/**
 * /kitchen-remodeling-los-angeles/ — the fill of the service template (design spec 4.1, 4.0).
 * r<n> = blocks[n] of src/content/pages/kitchen-remodeling-los-angeles.json. Holds and trims:
 * src/data/holds/kitchen-remodeling-los-angeles.ts. Alt text describes what is visible.
 *
 * Chapters: 01 Overview · 02 Why us · 03 Services · 04 Before & after · 05 Process · 06 Gallery ·
 * 07 Reviews · 08 FAQ; the turn goes to Bathrooms (02 / 07).
 */
import type { ServiceFill } from './_service';

import plate1969 from '../../assets/photos/site/gallery/kitchen-remodeling/1969-whatsapp-image-2025-01-08-at-3-23.jpg';
import kitchenBefore from '../../assets/photos/work/kitchen-before.jpg';
import kitchenAfter from '../../assets/photos/work/kitchen-after.jpg';
import before1978 from '../../assets/photos/site/services/kitchen-remodeling-los-angeles/1978-2-before.jpg';
import after1977 from '../../assets/photos/site/gallery/kitchen-remodeling/1977-2-after.jpg';
import band1968 from '../../assets/photos/site/gallery/adu/1968-kitchen-1.jpg';
import wide1819 from '../../assets/photos/site/gallery/kitchen-remodeling/1819-1-kitchen-remodeling.jpg';
import half5430 from '../../assets/photos/site/gallery/kitchen-remodeling/5430-dsc0031.jpg';
import half2341 from '../../assets/photos/site/gallery/kitchen-remodeling/2341-kitchen-gallery-12.jpg';

export const fill: ServiceFill = {
  cover: {
    alt: 'Kitchen with white upper and wood lower cabinets, a white waterfall island with three wood bar stools and three glass pendant lights',
  },
  // 01 Overview: standfirst r4, prose r5 (its s2 is held)
  overview: { lead: 4, prose: [5] },
  // 02 Why us: H2 r6 ("Top " trimmed), r7 held, rows r8, their video r9 (a 480-px still: the
  // graphite card, VideoFacade)
  why: { title: 6, lead: 7, rows: { list: 8 }, video: { block: 9 } },
  // 03 Services: H2 r10, standfirst r11, rows r12+r13 · r14+r15 (held) · r16+r17 (s1 held) ·
  // r18+r19, the plate m1969 after row 2 (3:2 of its full width, the dark table corner dropped)
  services: {
    title: 10,
    lead: 11,
    rows: {
      items: [
        { title: 12, text: [13] },
        { title: 14, text: [15] },
        { title: 16, text: [17] },
        { title: 18, text: [19] },
      ],
    },
    plate: {
      src: plate1969,
      alt: 'Kitchen with black upper cabinets, wood lower cabinets and a long white island with four upholstered bar stools under a wooden branch chandelier',
      cropW: 1920,
      ratio: '3:2',
      fp: '45% 50%',
      after: 2,
    },
  },
  // 04 Before & after: H2 r20; the homepage's registered pair (r21, m1976 → m1979) as the slider,
  // r22 m1978 → m1977 as picture-in-picture
  beforeAfter: {
    title: 20,
    pairs: [
      {
        mode: 'slider',
        before: { src: kitchenBefore, alt: 'The kitchen before the remodel: wood cabinets, dark granite counters and terracotta floor tile', cropW: 1100, fp: '50% 50%' },
        after: { src: kitchenAfter, alt: 'The same kitchen after: white and wood slab cabinets, a white waterfall island with stools and three glass pendant lights', cropW: 1100, fp: '50% 50%' },
      },
      {
        mode: 'pip',
        before: { src: before1978, alt: 'The kitchen before: dark cabinets and a stainless refrigerator behind a breakfast bar, a brown sofa and rolled-up flooring', cropW: 1836, fp: '45% 50%' },
        after: { src: after1977, alt: 'The kitchen after: white shaker cabinets with glass-front uppers to the ceiling, a peninsula under two orange pendant lights and a wood dining table', cropW: 1920, fp: '50% 50%' },
      },
    ],
  },
  // 05 Process: H2 r23, r24 held, steps r25–r34 (colons and the guarantee trimmed), the homepage
  // visual, the CTA band's line r37 s1
  process: {
    title: 23,
    lead: 24,
    steps: [
      { title: 25, text: 26 },
      { title: 27, text: 28 },
      { title: 29, text: 30 },
      { title: 31, text: 32 },
      { title: 33, text: 34 },
    ],
    visual: 'kitchen',
    band: { block: 37, sentences: [1] },
  },
  // 06 Gallery: H2 r38; wide m1819, halves m5430 + m2341 (3:2 of 1749 × 1166); 9 photos in the
  // kitchen sub-gallery (spec 5.1)
  gallery: {
    title: 38,
    wide: {
      src: wide1819,
      alt: 'Kitchen with a white waterfall island and three wood swivel stools, three glass pendant lights and a round woven mirror on the wall',
      cropW: 1600,
      ratio: '3:2',
      fp: '50% 50%',
    },
    halves: [
      {
        src: half5430,
        alt: 'Gray shaker cabinets with a stainless gas range, a black faucet over a black sink and white subway tile',
        cropW: 2400,
        ratio: '3:2',
        fp: '50% 50%',
      },
      {
        src: half2341,
        alt: 'Olive green lower cabinets and white upper cabinets with white subway tile, a stainless range and a stainless hood',
        cropW: 1749,
        ratio: '3:2',
        fp: '50% 50%',
      },
    ],
    count: 8,
  },
  // 07 Reviews: H2 r41 (r42 held), the two kitchen reviews (content.ts)
  reviews: { title: 41, lead: 42, names: ['Gena F.', 'Erna R.'] },
  // 08 FAQ: H2 r46; q3 and q5 held
  faq: { title: 46 },
  // The contact band: preselect Kitchen, the photo m1968 (design review: m1977 showed a
  // magnet-covered fridge and a dish rack, which spec 1.14 crops out, and appeared three times on
  // the sub-gallery). The band's 4:5 frame shows 852 px of its 1066-px height, centered on the
  // range and hood; m1968 is on neither the Kitchens page nor twice on the sub-gallery.
  band: {
    photo: {
      src: band1968,
      alt: 'Kitchen with wood-grain lower cabinets, white upper cabinets, a white herringbone backsplash and a black range under a chimney hood, beside a white quartz island',
      cropW: 852,
      fp: '58% 50%',
    },
  },
};
