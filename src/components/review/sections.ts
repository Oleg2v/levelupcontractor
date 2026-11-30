/**
 * The page's commentable sections, in page order, with the names reviewers see.
 * A pin is stored against the section element's id ("footer" for the site footer).
 */
export const SECTIONS: ReadonlyArray<readonly [id: string, name: string]> = [
  ['top', 'Hero'],
  ['services', 'Services'],
  ['design-your-adu', 'Design your ADU'],
  ['work', 'Our work'],
  ['process', 'Process'],
  ['ray', 'Meet Ray'],
  ['reviews', 'Reviews'],
  ['area', 'Service area'],
  ['faq', 'FAQ'],
  ['contact', 'Contact'],
  ['footer', 'Footer'],
];

const NAMES = new Map<string, string>(SECTIONS);

export const sectionName = (id: string): string =>
  NAMES.get(id) || (id ? id.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Page');

export const sectionOrder = (id: string): number => {
  const i = SECTIONS.findIndex(([s]) => s === id);
  return i < 0 ? SECTIONS.length : i;
};

export function sectionEl(id: string): HTMLElement | null {
  if (id === 'footer') return document.querySelector<HTMLElement>('footer.ft, body > footer');
  return id ? document.getElementById(id) : null;
}

export interface SectionHit {
  id: string;
  el: HTMLElement;
}

/** The section under a viewport point (sections stack, so the first whose box holds it). */
export function sectionAt(x: number, y: number): SectionHit | null {
  for (const [id] of SECTIONS) {
    const el = sectionEl(id);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.height > 0 && y >= r.top && y < r.bottom && x >= r.left && x < r.right) return { id, el };
  }
  return null;
}

/** The section that contains a node. */
export function sectionOf(node: Element): SectionHit | null {
  for (const [id] of SECTIONS) {
    const el = sectionEl(id);
    if (el && el.contains(node)) return { id, el };
  }
  return null;
}
