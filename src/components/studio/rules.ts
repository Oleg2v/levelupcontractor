/**
 * ADU Studio: the legal text. A plain-language summary of California state law for each type,
 * as Ray wrote it in his studio and then corrected by the fact-check of December 4, 2026 (the
 * statute text on leginfo.legislature.ca.gov; rows 2, 3, 7, 10, 14, 15, 17-20, 25, 28 and 33 of
 * the audit's table), and again that week after a browser review (heights, sizes, the SB 9 lot
 * size, historic districts and parking, from Gov. Code 66314, 66321, 65852.21 and 66411.7 as
 * amended in 2026), kept in this one file so that a fact-check can correct
 * it in one place. Nothing here is written by the site's builders: change it only from a checked
 * source, and move the date with it.
 */
import type { TypeId } from './data';

/** When the summaries below were last checked against state law. */
export const RULES_AS_OF = 'December 2026';

/** "What the rules allow", per type. */
export const RULES: Record<TypeId, string[]> = {
  detached: [
    'A detached ADU can be up to 1,200 sq ft. Cities can set a maximum size, but not below 850 sq ft (studio or 1 bedroom) or 1,000 sq ft (2 or more bedrooms). Only 800 sq ft is guaranteed against other local limits such as lot coverage.',
    '4-ft side and rear setbacks.',
    'Height: your city must allow at least 16 ft, or 18 ft within a half-mile walk of a major transit stop or a high-quality transit corridor (up to 20 ft to match your home’s roof pitch). A second story is possible within that height, but it usually needs more, so it depends on your city’s height limit.',
    'Your city can require rentals to be longer than 30 days; most do.',
  ],
  two: [
    'New state law AB 956, in effect January 1, 2027: cities must approve two new detached ADUs on a lot with a single-family home that meet the state’s size, height and setback limits.',
    'Your city can’t set a floor area limit below 800 sq ft. 4-ft side and rear setbacks.',
    'Height: your city must allow at least 16 ft, or 18 ft within a half-mile walk of a major transit stop or a high-quality transit corridor (up to 20 ft to match your home’s roof pitch).',
    'You can still turn space inside your house into an ADU. A JADU may not be allowed once both detached ADUs are built.',
    'HOA rules can’t prohibit or unreasonably restrict ADUs that meet state law. Rentals must be longer than 30 days.',
  ],
  garage: [
    'A detached two-story building: garage below, ADU above.',
    'The ADU can be up to 1,200 sq ft. Cities can set a maximum size, but not below 850 sq ft (studio or 1 bedroom) or 1,000 sq ft (2 or more bedrooms). 4-ft side and rear setbacks.',
    'Height: your city must allow at least 16 ft, or 18 ft within a half-mile walk of a major transit stop or a high-quality transit corridor (up to 20 ft to match your home’s roof pitch). A garage with an ADU above usually needs more, so it depends on your city’s height limit.',
  ],
  attached: [
    'An attached ADU can be up to 50% of your home’s size. Whatever the percentage, the city must allow at least 800 sq ft. If the city sets its own maximum, it cannot be below 850 sq ft (1 bedroom) or 1,000 sq ft (2 or more).',
    'The city must allow at least 25 ft or the height limit for your house, whichever is lower. It does not have to allow more than two stories.',
    '4-ft side and rear setbacks.',
  ],
  above: [
    'A new second story on your home with its own entrance. Usually permitted as an attached ADU; we confirm with your city.',
    'The city must allow at least 25 ft or the height limit for your house, whichever is lower. It does not have to allow more than two stories.',
    'An attached ADU can be up to 50% of your home’s size. Whatever the percentage, the city must allow at least 800 sq ft. If the city sets its own maximum, it cannot be below 850 sq ft (1 bedroom) or 1,000 sq ft (2 or more).',
  ],
  conversion: [
    'Turns an existing garage into an ADU. The existing walls need no new setbacks.',
    'The city can’t require you to replace the garage parking.',
    'Up to 150 sq ft can be added for an entry.',
  ],
  jadu: [
    'Up to 500 sq ft inside your house (an attached garage counts).',
    'Needs its own entrance and an efficiency kitchen. It can share a bathroom with the house. If it shares a bathroom, the owner must live in the house or in the JADU, and there must be a door into the house. A deed restriction is recorded.',
    'Rentals must be longer than 30 days.',
  ],
  sb9: [
    'For lots zoned single-family in urban areas. Split one lot into two: each new lot must be at least 40% of the original and at least 1,200 sq ft (your city can allow smaller lots by ordinance).',
    'Up to 2 homes on each lot, 4 in total. ADUs and JADUs count toward the 4. A city does not have to allow ADUs on a lot that uses both the split and the two-unit rule.',
    'Cities must allow homes of at least 800 sq ft with 4-ft side and rear setbacks, and must decide on a complete application within 60 days.',
    'Parking: at most 1 space per unit, and none if the lot is within a half-mile walk of a major transit stop or a high-quality transit corridor, or within one block of a car-share vehicle.',
    'You sign an affidavit that you intend to live in one of the homes for 3 years. Rentals must be longer than 30 days.',
    'Not allowed if it means demolishing or altering rent-controlled or affordable housing, or a home rented to a tenant in the last 3 years.',
    'Not available on lots taken off the rental market (Ellis Act) in the last 15 years, on historic landmark sites (listed by the state, a city or a county), or on protected land such as wetlands. Lots in very-high fire zones and flood zones may be excluded.',
    'In a historic district, the new homes can’t be in a contributing building, and a lot split can’t demolish or alter a contributing building or the exterior structural walls of an existing building.',
    'A lot created by an SB 9 split can’t be split again.',
  ],
};

/** The small print under every list. */
export const RULES_FINE = `A plain-language summary of California state law as of ${RULES_AS_OF}. Your city may allow more or add its own standards. We confirm what's possible on your property at the free consultation.`;

/** A badge on a type's card. */
export const TYPE_BADGE: Partial<Record<TypeId, string>> = { two: 'New 2027' };

export { LEGAL_NOTES } from './rules-notes';
