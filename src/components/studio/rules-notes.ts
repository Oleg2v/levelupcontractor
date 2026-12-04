/**
 * ADU Studio: the one-line legal notes, exactly as Ray wrote them in his studio. They sit apart
 * from the long summaries in ./rules.ts because the homepage section shows them too (a JADU's
 * kitchen and size). Change them only from a checked source, together with ./rules.ts.
 */

/** Short legal notes the controls show next to an option that the law rules out or caps. */
export const LEGAL_NOTES = {
  jaduKitchen: 'JADUs use an efficiency kitchen',
  jaduSize: 'JADUs are 500 sq ft or less',
  twoCap: 'Each ADU can be limited to 800 sq ft under AB 956.',
  /** drawn on the site plan */
  setbacks: '4′ setbacks',
} as const;
