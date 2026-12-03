/**
 * /backyard-remodeling/ — the fill of the service template (design spec 4.6, 4.0).
 * r<n> = blocks[n] of src/content/pages/backyard-remodeling.json. Holds and trims:
 * src/data/holds/backyard-remodeling.ts. Alt text describes what is visible.
 *
 * Chapters: 01 Why us · 02 Services (four groups under their H3s / H2) · 03 Before & after ·
 * 04 Process · 05 Gallery · 06 FAQ; the turn goes to General remodeling (07 / 07). The page has no
 * overview paragraph of its own (its first block after the H1 is the Why us H2).
 */
import type { ServiceFill } from './_service';

import plate1821 from '../../assets/photos/site/gallery/backyard-remodeling/1821-3-backyard.jpg';
import before2008 from '../../assets/photos/site/gallery/backyard-remodeling/2008-backyard-before-1.jpg';
import after2009 from '../../assets/photos/site/gallery/backyard-remodeling/2009-backyard-after-1.jpg';
import before2010 from '../../assets/photos/site/services/backyard-remodeling/2010-backyard-before-2.jpg';
import after2011 from '../../assets/photos/site/gallery/backyard-remodeling/2011-backyard-after-2.jpg';
import visual2447 from '../../assets/photos/site/gallery/backyard-remodeling/2447-backyard-gallery-43.jpg';
import wide2405 from '../../assets/photos/site/gallery/backyard-remodeling/2405-backyard-gallery-1.jpg';
import half2431 from '../../assets/photos/site/gallery/backyard-remodeling/2431-backyard-gallery-27.jpg';
import half2435 from '../../assets/photos/site/gallery/backyard-remodeling/2435-backyard-gallery-31.jpg';
import band2441 from '../../assets/photos/site/gallery/backyard-remodeling/2441-backyard-gallery-37.jpg';

export const fill: ServiceFill = {
  cover: {
    alt: 'A white wooden pergola with an arched slatted roof over a lawn, a tiered fountain and a lamp post beyond, on a sunny day',
  },
  // 01 Why us: H2 r4, rows r5 split at the colon (rows 1–2 held, row 5's s1 held), their video r6
  why: { title: 4, rows: { list: 5 }, video: { block: 6 } },
  // 02 Services: H2 r7; four groups: H3 r8, H3 r13, H3 r20, H2 r28 (a sub-section of theirs set
  // as the fourth group); each row's title is their one-item list (its colon trimmed), its text the
  // paragraph after it; the plate m1821 after group 2 (3:2)
  services: {
    title: 7,
    groups: [
      {
        title: 8,
        rows: {
          items: [
            { title: { block: 9, item: 1 }, text: [{ block: 10, sentences: [2] }] },
            { title: { block: 11, item: 1 }, text: [{ block: 12, sentences: [1] }] },
          ],
        },
      },
      {
        title: 13,
        rows: {
          items: [
            { title: { block: 14, item: 1 } },
            { title: { block: 16, item: 1 }, text: [17] },
            { title: { block: 18, item: 1 }, text: [19] },
          ],
        },
      },
      {
        title: 20,
        rows: {
          items: [
            { title: { block: 21, item: 1 }, text: [{ block: 22, sentences: [2, 3] }] },
            { title: { block: 23, item: 1 }, text: [24] },
          ],
        },
      },
      {
        title: 28,
        rows: {
          items: [
            { title: { block: 29, item: 1 }, text: [30] },
            { title: { block: 31, item: 1 }, text: [32] },
          ],
        },
      },
    ],
    plate: {
      src: plate1821,
      alt: 'An outdoor kitchen with a stainless grill in stacked-stone counters under a white pergola, a paver patio and turf in front',
      cropW: 2400,
      ratio: '3:2',
      fp: '50% 50%',
      after: 2,
    },
  },
  // 03 Before & after: H2 r25 (its period trimmed); r26 m2008 → m2009 and r27 m2010 → m2011,
  // picture-in-picture (no registered pair)
  beforeAfter: {
    title: 25,
    pairs: [
      {
        mode: 'pip',
        before: { src: before2008, alt: 'The backyard before: an above-ground oval pool on a wood deck, seen from an upper deck', cropW: 1277, fp: '50% 50%' },
        after: { src: after2009, alt: 'The backyard after: a covered patio with ceiling fans and a wicker sectional facing a kidney-shaped pool, turf and block walls', cropW: 2000, fp: '50% 50%' },
      },
      {
        mode: 'pip',
        before: { src: before2010, alt: 'The backyard before: bark mulch, a small lawn and a paver patio behind a two-story white house', cropW: 2000, fp: '50% 50%' },
        after: { src: after2011, alt: 'The backyard after: a concrete patio with turf strips, a black pergola, a black privacy wall, a hammock and wicker seating', cropW: 1200, fp: '50% 50%' },
      },
    ],
  },
  // 04 Process: H2 r33, two steps: H3 r34 + r35 s1, H3 r36 + r37 s1–s2 (their colons trimmed);
  // the visual m2447 (4:5 crop 1210 px wide); the CTA band's line: the homepage FAQ's (content.ts
  // faqs[0] s3, spec 1.10)
  process: {
    title: 33,
    steps: [
      { title: 34, text: { block: 35, sentences: [1] } },
      { title: 36, text: { block: 37, sentences: [1, 2] } },
    ],
    visual: {
      src: visual2447,
      alt: 'An orange lounge chair on a concrete path between turf and a pool, beside a white single-story house',
      cropW: 1210,
      fp: '68% 45%',
    },
    band: { homeFaq: 1, sentences: [3] },
  },
  // 05 Gallery: H2 r39; wide m2405 (3:2), halves m2431 + m2435 (4:5 crops 1500 px wide)
  gallery: {
    title: 39,
    wide: {
      src: wide2405,
      alt: 'An outdoor kitchen with a pizza oven, a stainless grill and stainless doors in a stacked-stone counter on a concrete patio',
      cropW: 2400,
      ratio: '3:2',
      fp: '50% 50%',
    },
    halves: [
      {
        src: half2431,
        alt: 'An outdoor shower against a wood slat wall on a wood deck, turf and a white vinyl fence around it',
        cropW: 1500,
        ratio: '4:5',
        fp: '50% 50%',
      },
      {
        src: half2435,
        alt: 'A freeform pool with a round spa, a gray concrete deck and turf behind a two-story house',
        cropW: 1500,
        ratio: '4:5',
        fp: '50% 50%',
      },
    ],
  },
  // 06 FAQ: H2 r42
  faq: { title: 42 },
  // The contact band: preselect Backyards, the photo m2441 (its 4:5 frame shows 1200 px of the
  // width, the fire pit)
  band: {
    photo: {
      src: band2441,
      alt: 'A round fire pit on a paver patio, a curved pool with turf and an outdoor kitchen counter beyond',
      cropW: 1200,
      fp: '50% 50%',
    },
  },
};
