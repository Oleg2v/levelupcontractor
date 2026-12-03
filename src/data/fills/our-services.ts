/**
 * /our-services/ (design spec 3.2, 4.8): what goes where, transcribed from the spec. Block numbers
 * are src/content/pages/our-services.json's (the spec's r<n>). Two chapters, so no contents, no
 * turn and no FAQ (a hub FAQ would repeat the homepage's FAQPage).
 *
 * Themes: #top limestone (cover + the services index) → 01 How we work sand → 02 Why homeowners
 * paper → band → footer. Not rendered (structure, spec 4.8): r1 (the decorative "Our Services")
 * and the six "Learn More" buttons and their images (m1819, m4860, m2037, m1822, m1823, m1824).
 *
 * The homepage copy the spec places here is their live homepage's (site2/content/home.json, cited
 * as home.json b<n>); it is not in the repo's collections, so it is transcribed below, verbatim.
 */
import type { SeriesKey } from '../series';

export const hub = {
  cover: {
    /** "Our Construction Services", set as the label H1 over the word "Services." */
    h1: 0,
    /** r3, both sentences (the LCP) */
    standfirst: 3,
    /** r2 "We Offer Full Range of Construction Services in Los Angeles": the index's label-style H2 */
    indexTitle: 2,
  },
  /** The index rows in series order: the blurb of each, verbatim (block of this page, or of
   *  another page with the sentences it keeps) */
  rows: [
    { key: 'kitchens', blurb: { block: 6 } },
    { key: 'bathrooms', blurb: { block: 10 } },
    { key: 'adus', blurb: { block: 22 } },
    // the hub has no garage card: the garage page's r6 s1
    { key: 'garage', blurb: { page: 'garage-conversion-los-angeles', block: 6, sentences: [1] } },
    { key: 'additions', blurb: { block: 18 } },
    { key: 'backyards', blurb: { block: 14 } },
    { key: 'general', blurb: { block: 26 } },
  ] as { key: SeriesKey; blurb: { page?: string; block: number; sentences?: number[] } }[],
  /** 01 How we work (sand): Steps */
  process: {
    /** home.json b56 */
    title: 'Our Process',
    /** home.json b57 */
    lead: 'We have a streamlined proven process to ensure that your remodeling experience is stress-free and smooth:',
    /** content.ts process (the five steps), content.ts threeD.about (the note), and the link to the
     *  3D studio ("Design your ADU in 3D", a homepage string): the ADU page's, whose page goes on
     *  with ADU content (the owner's review; it was the homepage's) */
    link: { href: '/adu-contractor-los-angeles/#design-your-adu', label: 'Design your ADU in 3D' },
  },
  /** 02 Why homeowners (paper), label "Why us" */
  why: {
    /** home.json b68 */
    title: 'Why Homeowners Choose Level Up Contractor',
    /** home.json b69 */
    lead: 'Finding a contractor you can trust in Los Angeles isn’t always easy. We’ve built our reputation on clear timelines, quality materials, honest pricing, and work that speaks for itself.',
    /** home.json b70 */
    intro: 'What we bring to every project:',
    /** home.json b71: item 1 splits at its colon (title + text, the text unchanged); 2–5 are titles */
    rows: [
      'Full-service remodeling: kitchens, bathrooms, ADUs, backyards, room additions, whole-home renovations',
      'Licensed, experienced contractors',
      'Design-build planning under one roof',
      'Straightforward communication throughout',
      'Deep knowledge of LA homes, neighborhoods, and permit requirements',
    ],
    /** home.json b72 */
    close: 'Whether you’re planning a focused upgrade or a large-scale renovation, we help you make decisions that improve your home now and protect its value long-term.',
  },
} as const;
