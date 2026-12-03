/**
 * /general-contractor-los-angeles/ — the fill of the service template (design spec 4.7, 4.0).
 * r<n> = blocks[n] of src/content/pages/general-contractor-los-angeles.json. Holds and trims:
 * src/data/holds/general-contractor-los-angeles.ts. Alt text describes what is visible.
 *
 * Chapters: 01 Overview · 02 Why us · 03 Services (two groups: Residential, Specialized trade) ·
 * 04 Process · 05 Local knowledge · 06 Gallery · 07 FAQ; the turn goes back to Kitchens
 * (01 / 07). The contact band keeps its default door (no band photo in the spec).
 */
import type { ServiceFill } from './_service';

import plate2483 from '../../assets/photos/site/gallery/general-remodeling/2483-room-addition-gallery-2-1.jpg';
import visual2482 from '../../assets/photos/site/gallery/general-remodeling/2482-room-addition-gallery-1-1.jpg';
import wide2488 from '../../assets/photos/site/gallery/general-remodeling/2488-room-addition-gallery-7-1.jpg';
import half2474 from '../../assets/photos/site/gallery/general-remodeling/2474-room-addition-gallery-14.jpg';
import half2504 from '../../assets/photos/site/gallery/general-remodeling/2504-room-addition-gallery-23.jpg';

export const fill: ServiceFill = {
  cover: {
    alt: 'A white living room with a vaulted ceiling and recessed lights, a black stone fireplace wall, a gray sofa, a wall-mounted TV and a light wood floor',
  },
  // 01 Overview: standfirst r5 s1, prose r5 s2 (r4 and r5 s3 held)
  overview: { lead: { block: 5, sentences: [1] }, prose: [{ block: 5, sentences: [2] }] },
  // 02 Why us: H2 r6, prose r7 s2 and r8 s2, their video r9 (as the card: its still carries a
  // misprinted phone number)
  why: { title: 6, prose: [{ block: 7, sentences: [2] }, { block: 8, sentences: [2] }], video: { block: 9, card: true } },
  // 03 Services: no H2 (r10 repeats r6's "Why Choose Level Up Contractor"; the label names it),
  // standfirst r11; groups H3 r12 (r13, the list r14, r15) and H3 r20 (r21, the list r22, r23);
  // the plate m2483 after group 1 (21:9 crop 2016 × 864)
  services: {
    lead: 11,
    groups: [
      { title: 12, intro: [13], bullets: 14, outro: [15] },
      { title: 20, intro: [21], bullets: 22, outro: [23] },
    ],
    plate: {
      src: plate2483,
      alt: 'A single-story house of white stucco and black siding with black-framed windows and wood slat panels, a courtyard of concrete pavers in turf strips',
      cropW: 2016,
      ratio: '21:9',
      fp: '50% 70%',
      after: 1,
    },
  },
  // 04 Process: H2 r30 (an H3 promoted), standfirst r31, steps r32–r41; the visual m2482 (4:5
  // crop 1210 px wide); the CTA band's line: their q1 s2 (the item itself is held from the FAQ)
  process: {
    title: 30,
    lead: 31,
    steps: [
      { title: 32, text: 33 },
      { title: 34, text: 35 },
      { title: 36, text: 37 },
      { title: 38, text: 39 },
      { title: 40, text: 41 },
    ],
    visual: {
      src: visual2482,
      alt: 'An entry with a wood double door between vertical wood slat panels, a concrete path with turf strips up to it',
      cropW: 1210,
      fp: '55% 50%',
    },
    band: { faq: 1, sentences: [2] },
  },
  // 05 Local knowledge: H2 r27, r28 s2–s3, r29 s1
  local: {
    label: 'Local knowledge',
    title: 27,
    prose: [{ block: 28, sentences: [2, 3] }, { block: 29, sentences: [1] }],
  },
  // 06 Gallery: H2 r43; wide m2488, halves m2474 + m2504 (3:2, the files' full widths)
  gallery: {
    title: 43,
    wide: {
      src: wide2488,
      alt: 'A bedroom with a vaulted ceiling, a low wood platform bed with white bedding, a gray chaise and sliding glass doors',
      cropW: 2016,
      ratio: '3:2',
      fp: '50% 50%',
    },
    halves: [
      {
        src: half2474,
        alt: 'A bedroom with a clerestory window, a platform bed, a gray chaise under a floor lamp and sliding glass doors',
        cropW: 2016,
        ratio: '3:2',
        fp: '50% 50%',
      },
      {
        src: half2504,
        alt: 'White shaker cabinets with glass-front uppers, a white hood over a stainless range and a gray marble-look backsplash',
        cropW: 2016,
        ratio: '3:2',
        fp: '50% 50%',
      },
    ],
  },
  // 07 FAQ: H2 r46; q3 and q4 (q1 and q2 held)
  faq: { title: 46 },
};
