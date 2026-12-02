/**
 * The contents, "the Ruler" (design spec 1.7, motion rows 14–19). Styles: contents.later.css.
 *
 * - One view timeline per chapter (--ch-1 … --ch-N, declared here on the chapters and hoisted to
 *   <main> with timeline-scope), so each chapter's roof glyph (rail) and segment (bar) fill as it
 *   is read, on the compositor. Where scroll timelines are missing, or with reduced motion, the
 *   states alone show it (.is-done / .is-now).
 * - One IntersectionObserver with the reading line at 35 % of the screen: the current chapter
 *   (aria-current="location", the odometer numeral, the bar's label and name) and whether the
 *   rail shows (not over the cover, a data-rail="hide" block, the turn, the band or the footer).
 * - A chapter is a block of <main> (a service page's sections) or a heading inside one (an
 *   article's H2s, in the one <article> block): such a chapter reads from its heading to the next
 *   one in its block (the last to the block's end), and an invisible marker spanning that extent
 *   stands in for it (view timeline, reading line). Before its block's first heading no chapter is
 *   current: the rail stays out until chapter 01 reaches the reading line, the bar stays.
 * - Below 1200 px: the chapter bar slides in once the cover has left, thins to its 3-px line while
 *   the nav is hidden (.nav.is-hidden), follows the tone of the block under it, and opens the same
 *   list in a bottom sheet (<dialog>): Esc, the backdrop and a downward swipe close it; choosing a
 *   chapter closes it, scrolls there and focuses the chapter's heading.
 */
import { getLenis } from '../../scripts/smooth';

interface Chapter {
  id: string;
  el: HTMLElement;
  /** What the chapter's reading spans: the block itself, or the marker of a heading's extent */
  region: HTMLElement;
  link: HTMLAnchorElement;
  index: string;
  label: string;
  seg: HTMLElement | null;
}

const DESKTOP = '(min-width: 1200px)';
const pad = (n: number) => String(n).padStart(2, '0');

export function init(root: HTMLElement) {
  if (root.dataset.contentsReady) return;
  const list = root.querySelector<HTMLElement>('.contents__list');
  const bar = root.querySelector<HTMLButtonElement>('.contents__bar');
  const sheet = root.querySelector<HTMLDialogElement>('.contents__sheet');
  const numeral = root.querySelector<HTMLElement>('.contents__numeral');
  const now = root.querySelector<HTMLElement>('.contents__now');
  const ol = root.querySelector<HTMLOListElement>('.contents__list ol');
  if (!list || !bar || !sheet) return;
  root.dataset.contentsReady = '1';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const segs = Array.from(root.querySelectorAll<HTMLElement>('.contents__segs > i'));
  const chapters: Chapter[] = [];
  Array.from(list.querySelectorAll<HTMLAnchorElement>('ol a[href^="#"]')).forEach((link, i) => {
    const id = decodeURIComponent(link.hash.slice(1));
    const el = document.getElementById(id);
    if (!el) return;
    const index = link.querySelector('.contents__idx')?.textContent?.trim() || pad(i + 1);
    const label = link.querySelector('.contents__lbl')?.textContent?.trim() || '';
    chapters.push({ id, el, region: el, link, index, label, seg: segs[i] ?? null });
  });
  if (!chapters.length) return;
  const total = pad(chapters.length);

  // — Chapters that are headings inside a block (an article's H2s): a marker per chapter spans
  //   its extent, from its heading to the next one in the block (the last: to the block's end) —
  const main = root.closest('main');
  const holders = new Map<HTMLElement, Chapter[]>();
  for (const c of chapters) {
    if (!main || c.el.parentElement === main) continue;
    let holder: HTMLElement | null = c.el;
    while (holder && holder.parentElement !== main) holder = holder.parentElement;
    if (!holder) continue;
    const mark = document.createElement('span');
    mark.className = 'contents__extent';
    mark.setAttribute('aria-hidden', 'true');
    mark.style.cssText = 'position:absolute;left:0;width:1px;top:0;height:0;visibility:hidden;pointer-events:none';
    holder.append(mark);
    c.region = mark;
    holders.set(holder, [...(holders.get(holder) ?? []), c]);
  }
  for (const [holder, own] of holders) {
    if (getComputedStyle(holder).position === 'static') holder.style.position = 'relative';
    const place = () => {
      const top0 = holder.getBoundingClientRect().top + holder.clientTop;
      const tops = own.map((c) => c.el.getBoundingClientRect().top - top0);
      own.forEach((c, k) => {
        const top = Math.max(0, tops[k]);
        const end = k + 1 < own.length ? tops[k + 1] : holder.clientHeight;
        c.region.style.top = `${top}px`;
        c.region.style.height = `${Math.max(1, end - top)}px`;
      });
    };
    place();
    new ResizeObserver(place).observe(holder);
  }

  // — The roof glyphs: a faint track under each chevron, the chevrons themselves draw in —
  for (const c of chapters) {
    const svg = c.link.querySelector('svg');
    if (!svg) continue;
    const paths = Array.from(svg.querySelectorAll('path'));
    paths.forEach((p) => {
      const track = p.cloneNode() as SVGPathElement;
      track.setAttribute('class', 'contents__track');
      svg.insertBefore(track, paths[0]);
      p.setAttribute('class', 'contents__draw');
    });
  }

  // — One view timeline per chapter, hoisted to <main> (compositor-driven fills) —
  const timed = !reduced && CSS.supports('animation-timeline: view()') && CSS.supports('timeline-scope: --a');
  if (timed) {
    const scope = root.closest('main') ?? document.body;
    const names = chapters.map((_, i) => `--ch-${i + 1}`);
    scope.style.setProperty('timeline-scope', names.join(', '));
    chapters.forEach((c, i) => {
      c.region.style.setProperty('view-timeline', `${names[i]} block`);
      c.link.style.setProperty('--tl', names[i]);
      c.seg?.style.setProperty('--tl', names[i]);
    });
    root.classList.add('is-timed');
  }

  // — The odometer numeral —
  let roll: HTMLElement | null = null;
  const first = numeral?.firstElementChild as HTMLElement | null;
  if (numeral && first) {
    roll = document.createElement('span');
    roll.className = 'contents__roll';
    const digit = document.createElement('span');
    digit.className = 'contents__digit';
    digit.textContent = first.textContent;
    roll.append(digit);
    first.replaceWith(roll);
  }
  const rollTo = (index: string, back: boolean) => {
    if (!roll) return;
    const old = roll.lastElementChild as HTMLElement | null;
    if (old?.textContent === index) return;
    roll.classList.toggle('is-back', back);
    const next = document.createElement('span');
    next.className = 'contents__digit is-in';
    next.textContent = index;
    roll.append(next);
    if (old) {
      old.classList.remove('is-in');
      old.classList.add('is-out');
      window.setTimeout(() => old.remove(), reduced ? 0 : 500);
    }
  };

  // — The current chapter —
  let current = -1;
  const setCurrent = (i: number) => {
    if (i === current) return;
    const back = i < current;
    current = i;
    chapters.forEach((c, j) => {
      if (j === i) c.link.setAttribute('aria-current', 'location');
      else c.link.removeAttribute('aria-current');
      c.link.classList.toggle('is-done', j < i);
      c.link.classList.toggle('is-now', j === i);
      c.seg?.classList.toggle('is-done', j < i);
      c.seg?.classList.toggle('is-now', j === i);
    });
    const c = chapters[i];
    rollTo(c.index, back);
    if (now) {
      const b = document.createElement('b');
      const small = document.createElement('small');
      const span = document.createElement('span');
      b.textContent = c.index;
      small.textContent = `/ ${total}`;
      span.textContent = c.label;
      now.replaceChildren(b, small, span);
    }
    bar.setAttribute('aria-label', `Chapter ${i + 1} of ${chapters.length}: ${c.label}. Show all chapters`);
    // (a long list of full titles scrolls inside the rail's own <ol>: keep the current row centred,
    // whichever way the reader is going, and the numeral/label/foot never move)
    if (ol && window.matchMedia(DESKTOP).matches && ol.scrollHeight > ol.clientHeight) {
      const r = c.link.getBoundingClientRect();
      const box = ol.getBoundingClientRect();
      if (r.top < box.top || r.bottom > box.bottom) ol.scrollTop += r.top + r.height / 2 - (box.top + box.height / 2);
      railFade();
    }
  };
  // Mark which edges of the rail list have more beyond them, so the fade shows only there.
  const railFade = () => {
    if (!ol) return;
    const scroll = ol.scrollHeight > ol.clientHeight + 1;
    root.classList.toggle('is-rail-top', scroll && ol.scrollTop > 1);
    root.classList.toggle('is-rail-end', scroll && ol.scrollTop < ol.scrollHeight - ol.clientHeight - 1);
  };
  ol?.addEventListener('scroll', railFade, { passive: true });
  setCurrent(0);
  railFade();

  // — What is under the reading line (35 % down the screen): a chapter, or a zone the rail leaves
  //   (the cover, a data-rail="hide" block, the turn, the band, the footer) —
  const index = new Map(chapters.map((c, i) => [c.region as Element, i]));
  const blocks = Array.from(document.querySelectorAll<HTMLElement>('main > :not(script), body > footer')).filter((b) => b !== root);
  const isBlock = new Set<Element>(blocks);
  const inLine = new Set<Element>();
  let shown = false;
  let pastCover = false;
  let endZone = false;
  const update = () => {
    const y = window.innerHeight * 0.35;
    let at: Element | null = null; // the block under the reading line
    let i: number | undefined; // the chapter under it (a block, or a heading's extent in one)
    for (const el of inLine) {
      const r = el.getBoundingClientRect();
      if (!(r.top <= y + 1 && r.bottom >= y - 1)) continue;
      if (index.has(el)) i = index.get(el);
      if (isBlock.has(el)) at = el;
    }
    if (i !== undefined) setCurrent(i);
    const hides = !at || i === undefined || (at as HTMLElement).dataset.rail === 'hide';
    // (the end zone: past the chapters; a block of heading chapters is not one, its lead-in neither)
    endZone = !!at && i === undefined && at !== blocks[0] && !holders.has(at as HTMLElement);
    shown = !hides;
    apply();
  };
  // (desktop: the rail also steps aside while a zone it leaves, the cover, the studio, the turn,
  //  the band, reaches into its own band of the screen, so it never lies over their content; a
  //  block of heading chapters keeps to the document frame, clear of the rail)
  const zones = blocks.filter((b) => (!index.has(b) && !holders.has(b)) || b.dataset.rail === 'hide');
  const inRail = new Set<Element>();
  let railIO: IntersectionObserver | null = null;
  const watchRail = () => {
    railIO?.disconnect();
    inRail.clear();
    if (!window.matchMedia(DESKTOP).matches) return;
    const r = root.getBoundingClientRect();
    const top = Math.max(0, Math.round(r.top - 16));
    const bottom = Math.max(top + 1, Math.round(Math.min(window.innerHeight, r.bottom + 16)));
    railIO = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.isIntersecting ? inRail.add(e.target) : inRail.delete(e.target);
        apply();
      },
      { rootMargin: `${-top}px 0px ${-(window.innerHeight - bottom)}px 0px` },
    );
    zones.forEach((z) => railIO!.observe(z));
  };
  let resizing = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizing);
    resizing = window.setTimeout(() => { watchRail(); railFade(); }, 200);
  });
  const apply = () => {
    const desk = window.matchMedia(DESKTOP).matches;
    root.classList.toggle('is-shown', desk ? shown && inRail.size === 0 : pastCover && !endZone);
  };
  const line = new IntersectionObserver(
    (entries) => {
      for (const e of entries) e.isIntersecting ? inLine.add(e.target) : inLine.delete(e.target);
      update();
    },
    { rootMargin: '-35% 0px -64% 0px' },
  );
  blocks.forEach((b) => line.observe(b));
  for (const own of holders.values()) own.forEach((c) => line.observe(c.region));
  // the bar slides in once the cover has left the screen
  const cover = blocks[0];
  if (cover) {
    new IntersectionObserver(([e]) => {
      pastCover = !e.isIntersecting && e.boundingClientRect.top < 0;
      apply();
    }).observe(cover);
  }

  // — The bar follows the nav (thins while it is hidden) and the tone of the block under it —
  const nav = document.querySelector<HTMLElement>('.nav');
  if (nav) {
    let up = false;
    const sync = () => {
      const now = nav.classList.contains('is-hidden');
      if (now === up) return;
      up = now;
      root.classList.toggle('is-up', up);
      // (the rail moves up with the nav: its band of the screen moves too, once it has)
      window.clearTimeout(resizing);
      resizing = window.setTimeout(watchRail, 900);
    };
    new MutationObserver(sync).observe(nav, { attributes: true, attributeFilter: ['class'] });
    sync();
  }
  const under = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        root.dataset.tone = (e.target as HTMLElement).dataset.theme === 'dark' ? 'dark' : 'light';
      }
    },
    { rootMargin: '-9% 0px -89% 0px' },
  );
  blocks.forEach((b) => under.observe(b));
  window.matchMedia(DESKTOP).addEventListener('change', () => {
    if (sheet.open) close(true);
    watchRail();
    apply();
  });

  // — Going to a chapter: scroll there (under the nav and the bar: html.has-contents
  //   scroll-padding), focus its heading (or its label), keep the address —
  const focusOn = (c: Chapter) => {
    const target = document.getElementById(`${c.id}-title`) ?? document.getElementById(`${c.id}-label`) ?? c.el;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  };
  // (from the sheet, the focus moves once the sheet has closed: a modal keeps it until then)
  const go = (c: Chapter, focus = true) => {
    const lenis = getLenis();
    if (lenis) {
      lenis.resize();
      lenis.scrollTo(c.el, { duration: 1.2 });
    } else {
      c.el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }
    if (focus) focusOn(c);
    history.replaceState(history.state, '', `#${c.id}`);
  };
  let chosen: Chapter | null = null;
  list.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    const c = a && chapters.find((ch) => ch.link === a);
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!c) {
      // (the band link: the page's own anchor handling takes it once the sheet is out of the way)
      if (sheet.open) close(true);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (sheet.open) {
      chosen = c;
      close();
      go(c, false);
      return;
    }
    go(c);
  });

  // — The sheet (below 1200 px): the same list, moved in while it is open —
  bar.hidden = false;
  const home = list.parentElement!;
  const anchor = list.nextSibling;
  const open = () => {
    if (sheet.open) return;
    list.querySelectorAll<HTMLElement>('li a').forEach((a, n) => a.style.setProperty('--n', String(n)));
    sheet.append(list);
    sheet.classList.remove('is-closing');
    sheet.showModal();
    bar.setAttribute('aria-expanded', 'true');
    const cur = chapters[current]?.link ?? chapters[0].link;
    cur.focus({ preventScroll: true });
    // the sheet opens on the current chapter, not at the top: a late chapter is otherwise below the fold
    if (sheet.scrollHeight > sheet.clientHeight + 1) cur.scrollIntoView({ block: 'center' });
  };
  let closing = 0;
  const close = (now = false) => {
    if (!sheet.open) return;
    window.clearTimeout(closing);
    if (now || reduced) {
      sheet.close();
      return;
    }
    sheet.classList.add('is-closing');
    closing = window.setTimeout(() => sheet.close(), 450);
  };
  sheet.addEventListener('close', () => {
    sheet.classList.remove('is-closing', 'is-dragging');
    sheet.style.transform = '';
    home.insertBefore(list, anchor);
    bar.setAttribute('aria-expanded', 'false');
    if (chosen) {
      focusOn(chosen);
      chosen = null;
    } else bar.focus({ preventScroll: true });
  });
  // Esc: the animated close
  sheet.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  // the backdrop (a click on the dialog outside its box)
  sheet.addEventListener('click', (e) => {
    const r = sheet.getBoundingClientRect();
    if (e.target === sheet && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)) close();
  });
  bar.addEventListener('click', () => (sheet.open ? close() : open()));

  // a downward swipe closes it (when its list is scrolled to the top)
  let y0 = -1;
  let dy = 0;
  sheet.addEventListener(
    'touchstart',
    (e) => {
      y0 = sheet.scrollTop <= 0 ? e.touches[0].clientY : -1;
      dy = 0;
    },
    { passive: true },
  );
  sheet.addEventListener(
    'touchmove',
    (e) => {
      if (y0 < 0) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      if (dy > 4) {
        sheet.classList.add('is-dragging');
        sheet.style.transform = `translateY(${dy}px)`;
      }
    },
    { passive: true },
  );
  sheet.addEventListener('touchend', () => {
    if (y0 < 0) return;
    y0 = -1;
    sheet.classList.remove('is-dragging');
    sheet.style.transform = '';
    if (dy > 72) close();
  });
  // leaving the page with the sheet open (back/forward cache): closed, at once
  window.addEventListener('pagehide', () => close(true));

  root.classList.add('is-ready');
  // (only now is the list the bounded scroller: mark its fades for the first chapter too)
  railFade();
  watchRail();
  update();
}
