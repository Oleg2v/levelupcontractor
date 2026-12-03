/**
 * /room-addition-los-angeles/ — the fill of the service template (design spec 4.5, 4.0, 3.3.1).
 * r<n> = blocks[n] of src/content/pages/room-addition-los-angeles.json. Holds and trims:
 * src/data/holds/room-addition-los-angeles.ts. Alt text describes what is visible.
 *
 * Chapters: 01 Overview · 02 Why us · 03 Services · 04 Before & after (the build sequence, six
 * frames in build order, then "See all {N} photos") · 05 Process · 06 FAQ; the turn goes to
 * Backyards (06 / 07).
 */
import type { ServiceFill } from './_service';

import seq2461 from '../../assets/photos/site/gallery/room-addition/2461-room-addition-gallery-1.jpg';
import seq2464 from '../../assets/photos/site/gallery/room-addition/2464-room-addition-gallery-4.jpg';
import seq2465 from '../../assets/photos/site/gallery/room-addition/2465-room-addition-gallery-5.jpg';
import seq1822 from '../../assets/photos/site/services/our-services/1822-4-1-room-addition.jpg';
import seq2467 from '../../assets/photos/site/gallery/room-addition/2467-room-addition-gallery-7.jpg';
import seq2468 from '../../assets/photos/site/gallery/room-addition/2468-room-addition-gallery-8.jpg';
import band2056 from '../../assets/photos/site/gallery/room-addition/2056-room-addition-after-2.jpg';

export const fill: ServiceFill = {
  cover: {
    alt: 'A tan stucco room addition with a sliding window and white French doors onto a paver patio, under a blue sky',
  },
  // 01 Overview: standfirst r4
  overview: { lead: 4 },
  // 02 Why us: H2 r5 (its colon trimmed), rows r6 split at the colon (row 5 held), their video r7
  why: { title: 5, rows: { list: 6 }, video: { block: 7 } },
  // 03 Services: H2 r8, standfirst r9; three rows (H3 + paragraph), each with its "Process"
  // sub-list (H4 + bold-led list; the second story's continues with r22)
  services: {
    title: 8,
    lead: 9,
    rows: {
      items: [
        { title: 10, text: [11], sub: { label: 12, list: 13 } },
        { title: 14, text: [15], sub: { label: 16, list: 17 } },
        { title: 18, text: [19], sub: { label: 20, list: 21, more: [22] } },
      ],
    },
  },
  // 04 Before & after: H2 r23 (its period trimmed); the build sequence (their r24–r25 pairs'
  // photos and the sub-gallery's, in build order; 4:3 frames, the files' full widths)
  beforeAfter: {
    title: 23,
    sequence: [
      { src: seq2461, alt: 'A trench dug along the side of a stucco house, the photographer’s shadow on the dirt', cropW: 2000, fp: '50% 50%' },
      { src: seq2464, alt: 'Framers in hard hats on a ladder and the walls, sheathing the new framing with plywood', cropW: 2000, fp: '50% 50%' },
      { src: seq2465, alt: 'The framed interior: exposed ceiling joists, stud walls with wiring, a new window and a door leaning on the wall', cropW: 2000, fp: '50% 50%' },
      { src: seq1822, alt: 'The addition wrapped in black paper and wire lath in late sun, a window and French doors onto a paver patio', cropW: 2400, fp: '50% 50%' },
      { src: seq2467, alt: 'The finished tan stucco addition with a window and white French doors onto a paver patio and turf', cropW: 2400, fp: '50% 50%' },
      { src: seq2468, alt: 'The finished bedroom: a wood-look floor, a bed with a patterned cover on a gray rug, a desk chair and a ceiling-mounted TV', cropW: 2016, fp: '50% 50%' },
    ],
    link: true,
  },
  // 05 Process: H2 r26 (an H3 promoted), standfirst r27, steps r28–r37 (the warranty trimmed), no
  // visual; the CTA band's line: the homepage FAQ's (content.ts faqs[0] s3, spec 1.10)
  process: {
    title: 26,
    lead: 27,
    steps: [
      { title: 28, text: 29 },
      { title: 30, text: 31 },
      { title: 32, text: 33 },
      { title: 34, text: 35 },
      { title: 36, text: 37 },
    ],
    visual: null,
    band: { homeFaq: 1, sentences: [3] },
  },
  // 06 FAQ: H2 r44; the first seven shown, then "Show all {N} questions" (q1, q13, q14 held)
  faq: { title: 44, max: 7 },
  // The contact band: preselect Additions, the photo m2056 (its 4:5 frame shows 1209 px of the
  // width, the bed and the French doors)
  band: {
    photo: {
      src: band2056,
      alt: 'Bedroom with a patterned bedspread on a gray rug, a vanity with a lit mirror and French doors',
      cropW: 1209,
      fp: '50% 50%',
    },
  },
};
