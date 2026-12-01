/**
 * Unit test of the blog's rules (design spec 3.7): the featured rule, the list order and paging,
 * the next and related articles, the date format. Plain Node, no build needed:
 *
 *   node --test src/components/blog/rules.test.ts
 *
 * The last cases run the rules on the real collection (src/content/blog/*.json).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PER_PAGE,
  canFeature,
  cropWidth,
  featurable,
  formatDate,
  listOrder,
  nextOf,
  pageCount,
  pageSlice,
  pickFeatured,
  plateable,
  relatedOf,
  type PostLike,
} from './rules.ts';

let n = 0;
const post = (o: Partial<PostLike> & { date: string }): PostLike => ({
  slug: o.slug ?? `post-${++n}`,
  title: o.title ?? 'Should You Remodel Before Selling Your Home?',
  date: new Date(o.date),
  categories: o.categories ?? ['Home Renovation Tips'],
  featured: o.featured ?? { width: 2400, height: 1600, wpId: 2551 },
  edits: o.edits ?? [{ rule: 'media' }],
});

test('the featured rule: price edits, ranking titles and weak photos never feature', () => {
  assert.equal(canFeature(post({ date: '2026-07-24' })), true);
  // no price edits (the migration's rule 2)
  assert.equal(canFeature(post({ date: '2026-07-24', edits: [{ rule: '2' }, { rule: 'media' }] })), false);
  assert.equal(canFeature(post({ date: '2026-07-24', edits: [{ rule: '3' }, { rule: '5' }] })), true);
  // no ranking word in the title
  for (const title of ['The Best Kitchen Flooring Options', 'Top Kitchen Design Ideas for 2026', '2026 Trends: Top 5 Ideas', 'Why We Are #1', 'The Leading Choice', 'Highest Returns', 'BEST Patio Ideas'])
    assert.equal(canFeature(post({ date: '2026-07-24', title })), false, title);
  for (const title of ['Stop Overspending', 'Laptop-Friendly Offices', 'Rooftop Decks That Work'])
    assert.equal(canFeature(post({ date: '2026-07-24', title })), true, title);
  // the photo: not a replacement, landscape, at least 1,600 px wide, not excluded
  assert.equal(canFeature(post({ date: '2026-07-24', featured: { width: 2400, height: 1600, wpId: 2548, replacement: true } })), false);
  assert.equal(canFeature(post({ date: '2026-07-24', featured: { width: 1800, height: 2400, wpId: 7024 } })), false);
  assert.equal(canFeature(post({ date: '2026-07-24', featured: { width: 1600, height: 1600, wpId: 1 } })), false);
  assert.equal(canFeature(post({ date: '2026-07-24', featured: { width: 1599, height: 1000, wpId: 1 } })), false);
  assert.equal(canFeature(post({ date: '2026-07-24', featured: { width: 1600, height: 1066, wpId: 1824 } })), true);
  assert.equal(canFeature(post({ date: '2026-07-24', featured: { width: 1600, height: 1066, wpId: 2095 } })), false, 'm2095 is out (listing shoot)');
});

test('the plate test allows replacements; the featured test does not', () => {
  const replacement = { width: 2400, height: 1800, wpId: 2467, replacement: true };
  assert.equal(plateable(replacement), true);
  assert.equal(featurable(replacement), false);
  assert.equal(plateable({ width: 800, height: 536, wpId: 923 }), false);
  // documentary proof (spec 1.14: limited to the pages the spec lists, no blog page among them)
  assert.equal(plateable({ width: 2000, height: 1500, wpId: 2501 }), false);
});

test('pickFeatured takes the newest eligible post, whatever the input order', () => {
  const a = post({ date: '2026-11-28', edits: [{ rule: '2' }] });
  const b = post({ date: '2026-10-02', title: 'Best Patio Ideas' });
  const c = post({ date: '2026-07-24' });
  const d = post({ date: '2026-05-01' });
  assert.equal(pickFeatured([d, b, c, a]), c);
  assert.equal(pickFeatured([a, b]), undefined);
});

test('the list: the featured post first, then the rest newest first, 10 per page', () => {
  const posts = Array.from({ length: 23 }, (_, i) => post({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString() }));
  const featured = posts[15];
  const list = listOrder(posts, featured);
  assert.equal(list[0], featured);
  assert.equal(list.length, posts.length);
  assert.deepEqual(list.slice(1, 4).map((p) => p.date.getUTCDate()), [23, 22, 21]);
  assert.ok(!list.slice(1).includes(featured));
  assert.equal(pageCount(list.length), 3);
  assert.equal(pageSlice(list, 1).length, PER_PAGE);
  assert.equal(pageSlice(list, 3).length, 3);
  // without a featured post, page 1 shows ten plain rows
  assert.deepEqual(listOrder(posts).slice(0, 2).map((p) => p.date.getUTCDate()), [23, 22]);
});

test('next article: the next older post; the oldest wraps to the newest', () => {
  const list = ['a', 'b', 'c'].map((slug) => ({ slug }));
  assert.equal(nextOf(list, 'a')?.slug, 'b');
  assert.equal(nextOf(list, 'c')?.slug, 'a');
  assert.equal(nextOf([{ slug: 'a' }], 'a'), undefined);
});

test('related articles: the first category first, then shared categories, never the post itself', () => {
  const p = { slug: 'p', categories: ['Kitchen Remodeling', 'Home Renovation Tips'] };
  const list = [
    { slug: 'x', categories: ['Home Renovation Tips'] },
    p,
    { slug: 'k1', categories: ['Kitchen Remodeling'] },
    { slug: 'y', categories: ['Bathroom Remodeling'] },
    { slug: 'k2', categories: ['Kitchen Remodeling'] },
  ];
  assert.deepEqual(relatedOf(list, p).map((r) => r.slug), ['k1', 'k2', 'x']);
  assert.deepEqual(relatedOf(list, list[3]).map((r) => r.slug), []);
});

test('dates read as the WordPress site shows them (UTC)', () => {
  assert.equal(formatDate(new Date('2026-07-24T05:16:36Z')), 'Jul 24, 2026');
  assert.equal(formatDate(new Date('2025-09-30T23:59:00Z')), 'Sep 30, 2025');
});

test('cropWidth: what a frame of a ratio shows of a photo', () => {
  assert.equal(cropWidth({ width: 2400, height: 1800 }, 3 / 2), 2400);
  assert.equal(cropWidth({ width: 2400, height: 1350 }, 3 / 2), 2025);
  assert.equal(cropWidth({ width: 896, height: 988 }, 1), 896);
});

// — The real collection —
const BLOG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../content/blog');
const collection = fs
  .readdirSync(BLOG)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(BLOG, f), 'utf8')))
  .filter((d) => !d.draft)
  .map((d) => ({ ...d, date: new Date(d.date) }) as PostLike);

test('today the featured post is "Should You Remodel Before Selling Your Los Angeles Home?" (spec 3.7)', () => {
  const featured = pickFeatured(collection);
  assert.equal(featured?.slug, 'should-you-remodel-before-selling-your-los-angeles-home-what-actually-adds-value');
  assert.equal(featured?.featured.wpId, 2551);
});

test('today page 1 shows the ten newest posts, the featured one first; 9 pages in all', () => {
  // (the post held for Q8 would not change this: its title has a ranking word and it is older
  // than the ten newest; src/data/blog.ts leaves it out of the list)
  const featured = pickFeatured(collection);
  const list = listOrder(collection, featured);
  const newest = [...collection].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, PER_PAGE);
  assert.deepEqual(new Set(pageSlice(list, 1).map((p) => p.slug)), new Set(newest.map((p) => p.slug)));
  assert.equal(pageSlice(list, 1)[0].slug, featured?.slug);
  assert.equal(pageCount(list.length - 1), 9);
});
