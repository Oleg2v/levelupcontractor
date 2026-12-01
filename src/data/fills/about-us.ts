/**
 * /about-us/ (design spec 3.1, 4.8): what goes where, transcribed from the spec. Block numbers are
 * src/content/pages/about-us.json's (the spec's r<n>); what the page holds back is
 * src/data/holds/about-us.ts. Photos with the width in source pixels of what each frame shows
 * (cropW, the sizing rule of spec 1.14) and their focal points; alt text says what is visible.
 *
 * Themes: cover limestone → 01 Founder paper → 02 Story limestone → 03 Satisfaction paper →
 * 04 Credentials limestone → 05 Reviews paper → turn limestone → band → footer. Giving back
 * (r18–r21) is held (Q5): no chapter until Ray confirms both pledges.
 */
import portrait from '../../assets/photos/site/about/1869-ceo-e1736529279683.jpg';
import crew from '../../assets/photos/redacted/1169-about-1.jpg';
import doorHanging from '../../assets/photos/site/about/2138-pic-2.jpg';

export const about = {
  cover: {
    /** "About Us", the cover line at --fs-cover with the decorative stop */
    h1: 0,
    /** r2 "Ray Kalini" (their H2) as the print's caption text, r3 "CEO and Founder" as its label */
    caption: 2,
    captionLabel: 3,
    /** m1869, never the repo's people/ray-kalini.jpg (an upscale): native 896 × 988, a matted print
     *  capped at 448 CSS px from 900 px and 298 below (cropW 896) */
    plate: {
      src: portrait,
      alt: 'Ray Kalini, smiling, in a charcoal blazer over a black T-shirt against a light gray wall',
      cropW: 896,
      fpM: '50% 50%',
      fpD: '50% 50%',
    },
  },
  /** 01 Founder: their H3 tab r16 promoted to the chapter's H2; the letter r17; signed, with r3 */
  founder: { title: 16, text: 17, role: 3 },
  /** 02 Story: no H2 (r4 repeats the H1); standfirst r5; prose r6, the print, then r7–r10 (holds
   *  apply to r8 and r9); the r11 button becomes a text link to the band */
  story: {
    lead: 5,
    before: [6],
    after: [7, 8, 9, 10],
    /** m1169, redacted (the house number cropped out: 976 × 549, 16:9), a matted print at text
     *  width (Tier 3: at most 488 CSS px from 900 px, 325 below) */
    print: {
      src: crew,
      alt: 'Six crew members in front of the orange and white Level Up Contractor van, several giving a thumbs-up',
      cropW: 976,
      fp: '50% 50%',
    },
  },
  /** 03 Satisfaction: H2 r14; standfirst r15 (its "top priority" is allow-listed); m2138 in the
   *  margin (a 4:5 frame on the 2400 × 1800 file shows 1440 × 1800; m2137 is not used) */
  satisfaction: {
    title: 14,
    lead: 15,
    plate: {
      src: doorHanging,
      alt: 'A crew member in a Level Up Contractor T-shirt fitting a white paneled door into its frame in a room with green walls',
      cropW: 1440,
      fp: '50% 50%',
    },
  },
  /** 05 Reviews: H2 r23, standfirst r24, the four quotes r25–r28 in the About wording, each with
   *  the project label of content.ts testimonials */
  reviews: { title: 23, lead: 24, quotes: [25, 26, 27, 28] },
  /** The og:image (the collection's hero is the unredacted m1169) */
  og: crew,
} as const;
