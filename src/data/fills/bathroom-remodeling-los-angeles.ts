/**
 * /bathroom-remodeling-los-angeles/ — the fill of the service template (design spec 4.2, 4.0).
 * r<n> = blocks[n] of src/content/pages/bathroom-remodeling-los-angeles.json. Holds and trims:
 * src/data/holds/bathroom-remodeling-los-angeles.ts. Alt text describes what is visible.
 *
 * Chapters: 01 Overview · 02 Why us · 03 Services · 04 Before & after · 05 Process · 06 Gallery ·
 * 07 Reviews · 08 FAQ; the turn goes to ADUs (03 / 07).
 */
import type { ServiceFill } from './_service';

import plate4568 from '../../assets/photos/site/gallery/bathroom-remodeling/4568-dsc0413.jpg';
import bathBefore from '../../assets/photos/work/bath-before.jpg';
import bathAfter from '../../assets/photos/work/bath-after.jpg';
import before2195 from '../../assets/photos/site/services/bathroom-remodeling-los-angeles/2195-bathroom-before-1.jpg';
import after1992 from '../../assets/photos/site/gallery/bathroom-remodeling/1992-bathroom-after-1.jpg';
import visual2363 from '../../assets/photos/site/gallery/bathroom-remodeling/2363-bathroom-gallery-16.jpg';
import wide2348 from '../../assets/photos/site/gallery/bathroom-remodeling/2348-bathroom-gallery-1.jpg';
import half2373 from '../../assets/photos/site/gallery/bathroom-remodeling/2373-bathroom-gallery-26.jpg';
import half2367 from '../../assets/photos/site/gallery/bathroom-remodeling/2367-bathroom-gallery-20.jpg';
import band2374 from '../../assets/photos/site/gallery/bathroom-remodeling/2374-bathroom-gallery-27.jpg';

export const fill: ServiceFill = {
  cover: {
    alt: 'Bathroom with a light wood double vanity, two white vessel sinks with black wall faucets and two backlit mirrors on a white wall',
  },
  // 01 Overview: standfirst r4, prose r5 (its s3 is held)
  overview: { lead: 4, prose: [5] },
  // 02 Why us: H2 r6, standfirst r8 (r7 held), their video r9
  why: { title: 6, lead: 8, video: { block: 9 } },
  // 03 Services: H2 r10, standfirst r11, rows r12 split at the dash (item 6 held), the closing
  // prose r13; the plate m4568 after the rows (21:9 crop 2400 × 1029 of the vanity wall)
  services: {
    title: 10,
    lead: 11,
    rows: { list: 12 },
    plate: {
      src: plate4568,
      alt: 'Double vanity with two white vessel sinks on a white stone counter, black wall-mounted faucets, two backlit mirrors and a light wood base',
      cropW: 2400,
      ratio: '21:9',
      fp: '50% 55%',
      after: 5,
    },
    prose: [13],
  },
  // 04 Before & after: H2 r18 (its period trimmed); the homepage's registered pair (r20, m2197 →
  // m2196) as the slider, r19 m2195 (609 px: the inset) → m1992 as picture-in-picture
  beforeAfter: {
    title: 18,
    pairs: [
      {
        mode: 'slider',
        before: { src: bathBefore, alt: 'The bathroom during demolition: pebble-tile shower walls and a half-removed tub platform', cropW: 1260, fp: '50% 50%' },
        after: { src: bathAfter, alt: 'The same bathroom after: a glass corner shower with a tiled bench and black fixtures, patterned floor tile and a freestanding tub', cropW: 1260, fp: '50% 50%' },
      },
      {
        mode: 'pip',
        before: { src: before2195, alt: 'The bathroom before: a white tub with a grab bar, a toilet, a pedestal sink and white square floor tile', cropW: 609, fp: '50% 60%' },
        after: { src: after1992, alt: 'The bathroom after: a floating wood double vanity under round backlit mirrors, a frameless glass walk-in shower and large gray stone-look tile', cropW: 1500, fp: '50% 50%' },
      },
    ],
  },
  // 05 Process: H2 r21, standfirst r22, steps r23–r32, the coda r33; the visual m2363 (4:5 crop
  // 1600 × 2000 above the lettered bath mat); the CTA band's line r17 s1 (its s2 is held)
  process: {
    title: 21,
    lead: 22,
    steps: [
      { title: 23, text: 24 },
      { title: 25, text: 26 },
      { title: 27, text: 28 },
      { title: 29, text: 30 },
      { title: 31, text: 32 },
    ],
    visual: {
      src: visual2363,
      alt: 'Bathroom with a floating light wood vanity under a backlit mirror on a black hexagon tile wall, a glass shower door at the left',
      cropW: 1600,
      fp: '50% 40%',
    },
    coda: 33,
    band: { block: 17, sentences: [1] },
  },
  // 06 Gallery: H2 r37; wide m2348, halves m2373 + m2367 (3:2)
  gallery: {
    title: 37,
    wide: {
      src: wide2348,
      alt: 'Bathroom with a white freestanding tub under a curtained window, white marble-look tile and a glass shower with hexagon floor tile',
      cropW: 2400,
      ratio: '3:2',
      fp: '50% 50%',
    },
    halves: [
      {
        src: half2373,
        alt: 'Long bathroom with a light wood double vanity, a glass walk-in shower and a black freestanding tub at the far end, white sliding closet doors at the right',
        cropW: 2016,
        ratio: '3:2',
        fp: '50% 50%',
      },
      {
        src: half2367,
        alt: 'A white vanity sink with a black faucet under a backlit mirror on a black hexagon tile wall, black soap dispensers and a rolled black towel',
        cropW: 2400,
        ratio: '3:2',
        fp: '50% 50%',
      },
    ],
  },
  // 07 Reviews: About's H2 and standfirst (about-us.json r23–r24), the two bathroom reviews
  reviews: { title: { page: '/about-us/', block: 23 }, lead: { page: '/about-us/', block: 24 }, names: ['Susan R.', 'Aleksei D.'] },
  // 08 FAQ: H2 r40 (r41 held); q5 held
  faq: { title: 40 },
  // The contact band: preselect Bath, the photo m2374 (its 4:5 frame shows the full 1512-px width)
  band: {
    photo: {
      src: band2374,
      alt: 'Walk-in shower with gray tile, a black rain shower head and a wood-look tile wall with a niche, a black freestanding tub in front',
      cropW: 1512,
      fp: '50% 50%',
    },
  },
};
