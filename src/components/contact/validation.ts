// STUB: owned by track A; replaced by the real component at merge
/**
 * The form validation helpers that /contact-us/'s form reuses from the homepage band (design spec
 * 2.1: contact-sheet "reuses the logic of closing/contact.ts"; track A exports them from
 * src/components/closing/contact.ts). Until that export lands, this module carries the band's own
 * logic, unchanged, under the names contact-sheet.init.ts imports. At merge, replace the body with
 *   export { digits, national, formatPhone, isName, isPhone, PHONE_MSG } from '../closing/contact';
 * (adapting the names to track A's exports).
 */

/** The digits of a string. */
export const digits = (s: string): string => s.replace(/\D/g, '');

/** A US number without the country code (strips a leading 1 from 11 digits). */
export const national = (s: string): string => {
  const d = digits(s);
  return d.length === 11 && d.startsWith('1') ? d.slice(1) : d;
};

/** As typed, formatted the band's way: (818) 555-0123. */
export const formatPhone = (s: string): string => {
  const d = national(s).slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
};

/** The band's name check: two characters or more once spaces are collapsed. */
export const isName = (v: string): boolean => v.trim().replace(/\s+/g, ' ').length >= 2;

/** A 10-digit US number. */
export const isPhone = (v: string): boolean => national(v).length === 10;

/** The band's phone error (homepage string, spec 9). */
export const PHONE_MSG = 'Please enter a 10-digit phone number.';
