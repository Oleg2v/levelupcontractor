/** Steps' contract (design spec 2.1: `steps/Steps` `{steps: {title, text}[], note?, link?: {href, label}}`). */
export interface StepsProps {
  /** The steps in order (content.ts `process`) */
  steps: readonly { title: string; text: string }[];
  /** A line after the steps (their 3D statement) */
  note?: string;
  /** A text link after the note */
  link?: { href: string; label: string };
}
