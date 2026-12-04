/**
 * ADU Studio: the legal text. A plain-language summary of California state law for each type,
 * exactly as Ray wrote it in his studio, kept in this one file so that a fact-check can correct
 * it in one place. Nothing here is written by the site's builders: change it only from a checked
 * source, and move the date with it.
 */
import type { TypeId } from './data';

/** When the summaries below were last checked against state law. */
export const RULES_AS_OF = 'December 2026';

/** "What the rules allow", per type. */
export const RULES: Record<TypeId, string[]> = {
  detached: [
    'Up to 1,200 sq ft in most cities. Cities must allow at least 850 sq ft (1 bed) or 1,000 sq ft (2+ beds).',
    '4-ft side and rear setbacks.',
    'Height: 16 ft is always allowed (18 ft near major transit). Two-story ADUs depend on your city.',
    'Rentals must be longer than 30 days.',
  ],
  two: [
    'New state law AB 956, in effect January 1, 2027: cities must approve two new detached ADUs on a lot with a single-family home.',
    'Each ADU can be limited to 800 sq ft, with 4-ft side and rear setbacks.',
    'Height: 16 ft, or 18 ft near major transit (plus 2 ft to match your roof pitch).',
    'You can still turn space inside your house into an ADU. A JADU may not be allowed once both detached ADUs are built.',
    'HOA rules can’t prohibit or unreasonably restrict ADUs that meet state law. Rentals must be longer than 30 days.',
  ],
  garage: [
    'A detached two-story building: garage below, ADU above.',
    'ADU up to 1,200 sq ft in most cities, with 4-ft side and rear setbacks.',
    'State law only guarantees 16 ft of height, so a second story depends on your city. We check your lot.',
  ],
  attached: [
    'Usually limited to 50% of your home’s size, but cities must allow at least 850 sq ft (1 bed) or 1,000 sq ft (2+ beds). Most cities cap ADUs at 1,200 sq ft.',
    'Height up to 25 ft or your zone’s limit, whichever is lower (max 2 stories).',
    '4-ft side and rear setbacks.',
  ],
  above: [
    'A new second story on your home, permitted as an attached ADU with its own entrance.',
    'Height up to 25 ft or your zone’s limit, whichever is lower.',
    'Usually limited to 50% of your home’s size, but 850 sq ft (1 bed) or 1,000 sq ft (2+ beds) is always allowed.',
    'Our engineer checks your foundation and framing as part of the design.',
  ],
  conversion: [
    'Turns an existing garage into an ADU. The existing walls need no new setbacks.',
    'The city can’t require you to replace the garage parking.',
    'Up to 150 sq ft can be added for an entry.',
  ],
  jadu: [
    'Up to 500 sq ft inside your house (an attached garage counts).',
    'Needs its own entrance and an efficiency kitchen. It can share a bathroom with the house.',
    'Rentals must be longer than 30 days.',
  ],
  sb9: [
    'For lots zoned single-family in urban areas. Split one lot into two: each new lot must be at least 40% of the original and at least 1,200 sq ft.',
    'Up to 2 homes on each lot, 4 in total. ADUs and JADUs count toward the 4.',
    'Cities must allow homes of at least 800 sq ft with 4-ft side and rear setbacks, and must decide on a complete application within 60 days.',
    'Parking: at most 1 space per unit, and none near major transit or a car-share.',
    'You sign an affidavit that you intend to live in one of the homes for 3 years. Rentals must be longer than 30 days.',
    'Not allowed if it means demolishing or altering rent-controlled or affordable housing, or a home rented to a tenant in the last 3 years.',
    'Not available on lots taken off the rental market (Ellis Act) in the last 15 years, for historic landmarks or contributing buildings in a historic district, or on certain hazard or protected land such as very-high fire zones, flood zones and wetlands.',
    'A lot created by an SB 9 split can’t be split again.',
  ],
};

/** The small print under every list. */
export const RULES_FINE = `A plain-language summary of California state law as of ${RULES_AS_OF}. Your city may allow more or add its own standards. We confirm what's possible on your property at the free consultation.`;

/** A badge on a type's card. */
export const TYPE_BADGE: Partial<Record<TypeId, string>> = { two: 'New 2027' };

/** Short legal notes the controls show next to an option that the law rules out or caps. */
export const LEGAL_NOTES = {
  jaduKitchen: 'JADUs use an efficiency kitchen',
  jaduSize: 'JADUs are 500 sq ft or less',
  twoCap: 'Each ADU can be limited to 800 sq ft under AB 956.',
  /** drawn on the site plan */
  setbacks: '4′ setbacks',
} as const;
