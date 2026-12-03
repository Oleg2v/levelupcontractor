/**
 * /adu-contractor-los-angeles/ — the fill of the service template (design spec 4.3, 4.0).
 * r<n> = blocks[n] of src/content/pages/adu-contractor-los-angeles.json. Holds and trims:
 * src/data/holds/adu-contractor-los-angeles.ts. Alt text describes what is visible.
 *
 * Chapters: 01 Overview · 02 Why us · 03 Services · 04 Design your ADU (the 3D studio, starting on
 * a detached ADU) · 05 Before & after, then the CTA band on its own · 06 Permits · 07 Gallery ·
 * 08 FAQ; the turn goes to Garage conversions (04 / 07).
 */
import type { ServiceFill } from './_service';

import plate4785 from '../../assets/photos/site/gallery/adu/4785-levelup-58.jpg';
import before2562 from '../../assets/photos/site/gallery/adu/2562-adu-gallery-23.jpg';
import after2076 from '../../assets/photos/site/gallery/adu/2076-adu-after-1.jpg';
import before2079 from '../../assets/photos/site/services/adu-contractor-los-angeles/2079-adu-before-2.jpg';
import after1823 from '../../assets/photos/site/gallery/adu/1823-4-2-adu.jpg';
// (redacted: homeowner name, street addresses and QR on the title blocks blurred, spec 1.14)
import print2547 from '../../assets/photos/redacted/2547-adu-gallery-7.jpg';
import wide3759 from '../../assets/photos/site/blog/featured/3759-levelup-42-1.jpg';
import half2554 from '../../assets/photos/site/gallery/adu/2554-adu-gallery-15.jpg';
import half2558 from '../../assets/photos/site/gallery/adu/2558-adu-gallery-19.jpg';
import band2551 from '../../assets/photos/site/gallery/adu/2551-adu-gallery-11.jpg';

export const fill: ServiceFill = {
  cover: {
    alt: 'A white stucco ADU with a sliding window, a black wall lantern and an open door, under an orange tree, a grill at the left',
  },
  // 01 Overview: standfirst r4 (its s2 is held)
  overview: { lead: 4 },
  // 02 Why us: H2 r5, standfirst r6, prose r7 s1 (s2 held), their video r8
  why: { title: 5, lead: 6, prose: [{ block: 7, sentences: [1] }], video: { block: 8 } },
  // 03 Services: H2 r9, standfirst r10, rows r11 split at the colon (row 1's title links to the
  // garage page; row 3's text held), the plate m4785 after row 2 (21:9 crop 2400 × 1029), their
  // timeline table r14 (r12–r13, the cost heading and its intro, are not rendered)
  services: {
    title: 9,
    lead: 10,
    rows: { list: 11, links: { 1: '/garage-conversion-los-angeles/' } },
    plate: {
      src: plate4785,
      alt: 'Living room with a gray sectional and yellow pillows under a zigzag pendant light, open doors to a bedroom and a bathroom beyond',
      cropW: 2400,
      ratio: '21:9',
      fp: '50% 55%',
      after: 2,
    },
    table: 14,
  },
  // 04 Design your ADU: the homepage's 3D studio, on a detached ADU (its timelines are r14's)
  studio: { start: 'detached', after: 'services' },
  // 05 Before & after: H2 r16 (its period trimmed); r17 m2562 → m2076 and r18 m2079 → m1823, both
  // picture-in-picture (no registered pair)
  beforeAfter: {
    title: 16,
    pairs: [
      {
        mode: 'pip',
        before: { src: before2562, alt: 'The garage shell before the conversion: open ceiling joists, stud walls and a concrete slab with tools, a worker at the far end', cropW: 2000, fp: '50% 50%' },
        after: { src: after2076, alt: 'The finished ADU: a gray sofa with a yellow pillow, a wall-mounted TV and a white kitchen with a peninsula and two stools', cropW: 2000, fp: '50% 50%' },
      },
      {
        mode: 'pip',
        before: { src: before2079, alt: 'A side yard before construction: stacked lumber, cardboard and a green trash bin beside a stucco wall', cropW: 2016, fp: '50% 50%' },
        after: { src: after1823, alt: 'A finished gray stucco ADU with a flat roof, two windows and a slatted door, a white car parked beside it', cropW: 2400, fp: '60% 60%' },
      },
    ],
  },
  // The CTA band, standing alone after Before & after (no Process on this page): r15
  cta: 15,
  // 06 Permits: H2 r19 (an H3 promoted), r20 s1–s2, r21 s1, H3 r22, r25; the permit set m2547
  // (redacted) as a print in the margin
  local: {
    label: 'Permits',
    title: 19,
    prose: [{ block: 20, sentences: [1, 2] }, { block: 21, sentences: [1] }, 22, 25],
    print: {
      src: print2547,
      alt: 'A hand pointing at the electrical plan of a permit set, the Level Up logo on its title blocks',
      cropW: 1312,
      fp: '50% 50%',
    },
  },
  // 07 Gallery: H2 r26; wide m3759, halves m2554 + m2558 (4:5 crops 1600 × 2000)
  gallery: {
    title: 26,
    wide: {
      src: wide3759,
      alt: 'Open kitchen and living area with white cabinets, a stainless range under a chimney hood, a white peninsula with two chairs and a wall-mounted TV',
      cropW: 2400,
      ratio: '3:2',
      fp: '50% 50%',
    },
    halves: [
      {
        src: half2554,
        alt: 'Bedroom with folded white towels on the bed, a bedside lamp and a mirrored closet door reflecting the room',
        cropW: 1600,
        ratio: '4:5',
        fp: '50% 60%',
      },
      {
        src: half2558,
        alt: 'White tiled walk-in shower with a glass panel, a chrome hand shower and a niche with bottles',
        cropW: 1600,
        ratio: '4:5',
        fp: '50% 50%',
      },
    ],
  },
  // 08 FAQ: H2 r29; q1 s1 and q2 (q1 s2, q3 and q4 held)
  faq: { title: 29 },
  // The contact band: preselect ADU, the photo m2551 (its 4:5 frame shows 1280 px of the width,
  // centered on the peninsula and stools)
  band: {
    photo: {
      src: band2551,
      alt: 'Kitchen with white cabinets and a stainless hood, two upholstered stools at a white peninsula under a zigzag pendant light',
      cropW: 1280,
      fp: '62% 50%',
    },
  },
};
