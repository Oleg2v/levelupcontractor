/**
 * ADU Studio: the one-line legal notes, as Ray wrote them in his studio (the AB 956 line as corrected by the fact-check, see ./rules.ts). They sit apart
 * from the long summaries in ./rules.ts because the homepage section shows them too (a JADU's
 * kitchen and size). Change them only from a checked source, together with ./rules.ts.
 */

/** Short legal notes the controls show next to an option that the law rules out or caps. */
export const LEGAL_NOTES = {
  jaduKitchen: 'JADUs use an efficiency kitchen',
  jaduSize: 'JADUs are 500 sq ft or less',
  twoCap: 'Under AB 956 your city can’t set a floor area limit below 800 sq ft.',
  /** drawn on the site plan */
  setbacks: '4′ setbacks',
} as const;
