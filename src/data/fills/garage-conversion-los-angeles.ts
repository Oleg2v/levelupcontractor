/**
 * /garage-conversion-los-angeles/ — the fill of the service template (design spec 4.4, 4.0).
 * r<n> = blocks[n] of src/content/pages/garage-conversion-los-angeles.json. Holds and trims:
 * src/data/holds/garage-conversion-los-angeles.ts.
 *
 * Chapters: 01 Overview · 02 Why us · 03 Design your ADU (the 3D studio, starting on the garage
 * conversion) · 04 Services · 05 Process · 06 Permits · 07 FAQ; the turn goes to Room additions
 * (05 / 07). The cover is the Type cover with the roof mark (no photo of a converted garage, Q1);
 * the page has no photos of its own (its r35 gallery is the backyard gallery's), so no Gallery
 * chapter and the contact band keeps its default door.
 */
import type { ServiceFill } from './_service';

export const fill: ServiceFill = {
  cover: {},
  // 01 Overview: standfirst r4 s1, prose r4 s2 (s3–s4 held)
  overview: { lead: { block: 4, sentences: [1] }, prose: [{ block: 4, sentences: [2] }] },
  // 02 Why us: H2 r5, standfirst r6, rows r7 split at the colon, prose r8 (its s2 held)
  why: { title: 5, lead: 6, rows: { list: 7 }, prose: [8] },
  // 03 Design your ADU: the homepage's 3D studio, on the garage conversion
  studio: { start: 'conversion', after: 'why-us' },
  // 04 Services: H2 r9, standfirst r10 (its lead-in trimmed), three rows: H3 r11/r13/r15 + r12/
  // r14/r16 (row 3 links to the ADU page, as r16's own link does)
  services: {
    title: 9,
    lead: 10,
    rows: {
      items: [
        { title: 11, text: [12] },
        { title: 13, text: [14] },
        { title: 15, text: [16], href: '/adu-contractor-los-angeles/' },
      ],
    },
  },
  // 05 Process: H2 r17, standfirst r18, steps r19–r26 (their "Step n: " prefixes trimmed: the
  // numerals say it), no visual; the CTA band's line r33 s1
  process: {
    title: 17,
    lead: 18,
    steps: [
      { title: 19, text: 20 },
      { title: 21, text: 22 },
      { title: 23, text: 24 },
      { title: 25, text: 26 },
    ],
    visual: null,
    band: { block: 33, sentences: [1] },
  },
  // 06 Permits: H2 r28, prose r29–r30
  local: { label: 'Permits', title: 28, prose: [29, 30] },
  // 07 FAQ: H2 r40; q2 s2 and q4 (q1, q2 s1, q3 and q5 held)
  faq: { title: 40 },
};
