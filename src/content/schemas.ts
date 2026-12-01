/**
 * Zod schemas for the migrated WordPress content (collections `pages` and `blog`, see src/content.config.ts).
 *
 * The schemas are factories that take Astro's `image()` helper, so image paths stored in the JSON
 * (relative to the JSON file, e.g. "../../assets/photos/site/gallery/adu/2541-adu-gallery-1.jpg")
 * resolve to ImageMetadata. scripts/content/verify.ts calls the same factories with a stub `image()`
 * to validate the JSON outside Astro.
 *
 * Data contract (see docs/migration/content-edits.md for how the text was cleaned):
 * - pages: blocks keep the WordPress block types and order. A paragraph is plain `text` plus `links`
 *   ({text, href, occurrence?}: wrap the n-th occurrence of `text`, the first when absent). Popup buttons
 *   target "#consultation" (the consultation form). A `faq` block marks where `faq` items render; a `gallery`
 *   block with `source: "photos"` marks where `photos` render; a `loop` block marks a list built from `blog`.
 * - blog: blocks are h2/h3/h4 {id, html}, p {html}, ul/ol {items} (an item is inline HTML, or an array of
 *   paragraphs), img {photo}. Inline HTML is limited to <a href>, <strong> and <em>. `faq` repeats the FAQ
 *   section that sits in `blocks[faqRange[0]..faqRange[1]]` as structured data (for an accordion or
 *   FAQPage JSON-LD). Posts with `draft: true` must not be built.
 * - every entry carries `edits`: the log of each deletion or fix ({where, kind, before, after, rule}).
 */
import type { ImageFunction } from 'astro:content';
import { z } from 'astro/zod';

type ImageFn = ImageFunction | (() => z.ZodType);

const INLINE_TAG = /<(?!\/?(?:a|strong|em)\b)[^>]*>/i;

/** Inline HTML: only <a href>, <strong>, <em>. */
const inlineHtml = z
  .string()
  .refine((s) => !INLINE_TAG.test(s), 'inline HTML may only contain <a>, <strong> and <em>')
  .refine((s) => [...s.matchAll(/<a\b[^>]*>/gi)].every((m) => /^<a href="[^"\s]+">$/.test(m[0])), '<a> may only carry an href');

const edit = z.strictObject({
  where: z.string(),
  kind: z.string(),
  before: z.string(),
  after: z.string(),
  rule: z.string(),
  note: z.string().optional(),
});

const seo = z.strictObject({ title: z.string().min(1), description: z.string() });

const link = z.strictObject({
  text: z.string().min(1),
  href: z.string().min(1),
  occurrence: z.number().int().positive().optional(),
});

/** A photo stored under src/assets/photos/site/<group>/. */
export const photoFields = (image: ImageFn) => ({
  src: image(),
  alt: z.string().min(1),
  /** "wordpress": the alt text WordPress had (after the content rules); "generated": neutral topic + position. */
  altSource: z.enum(['wordpress', 'generated']),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** WordPress media id of the stored original (largest version of the photo). */
  wpId: z.number().int().positive(),
  /** true when this photo replaces an excluded one (stock, AI, watermark): pending Ray's approval. */
  replacement: z.literal(true).optional(),
});

const photo = (image: ImageFn) =>
  z.strictObject({
    ...photoFields(image),
    label: z.string().optional(), // "Before" / "After" in before/after sliders
    link: z.string().optional(),
    categories: z.array(z.string()).optional(), // gallery categories (the /gallery/ filters)
    caption: z.string().optional(),
  });

const layout = { ui: z.string().optional(), group: z.string().optional(), slide: z.number().int().optional(), section: z.number().int().optional() };

export const pageBlock = (image: ImageFn) =>
  z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('heading'), level: z.number().int().min(1).max(6), text: z.string().min(1), href: z.string().optional(), ...layout }),
    z.strictObject({ type: z.literal('paragraph'), text: z.string().min(1), links: z.array(link).optional(), ...layout }),
    z.strictObject({
      type: z.literal('list'),
      ordered: z.boolean(),
      items: z.array(z.string().min(1)).min(1),
      rows: z.array(z.array(z.string())).optional(),
      links: z.array(link).optional(),
      ...layout,
    }),
    z.strictObject({ type: z.literal('button'), text: z.string().min(1), href: z.string().min(1), ...layout }),
    z.strictObject({ type: z.literal('image'), ...photoFields(image), link: z.string().optional(), caption: z.string().optional(), ...layout }),
    z.strictObject({
      type: z.literal('gallery'),
      layout: z.string().optional(),
      linkTo: z.string().optional(),
      link: z.string().optional(),
      /** "photos": the page-level `photos` render here. */
      source: z.literal('photos').optional(),
      filters: z.array(z.string()).optional(),
      images: z.array(photo(image)).optional(),
      ...layout,
    }),
    z.strictObject({ type: z.literal('faq'), ...layout }),
    z.strictObject({
      type: z.literal('video'),
      provider: z.literal('youtube'),
      src: z.string().url(),
      youtubeId: z.string().length(11).nullable(),
      start: z.number().int().optional(),
      poster: photo(image).optional(),
      ...layout,
    }),
    z.strictObject({
      type: z.literal('quote'),
      text: z.string().min(1),
      cite: z.string().min(1),
      stars: z.number().int().min(1).max(5).optional(),
      image: photo(image).optional(),
      ...layout,
    }),
    z.strictObject({
      type: z.literal('form'),
      provider: z.string(),
      formName: z.string().optional(),
      submitTo: z.string().optional(),
      submitText: z.string().optional(),
      hiddenFields: z.array(z.strictObject({ label: z.string(), value: z.string() })).optional(),
      fields: z.array(
        z.strictObject({
          label: z.string(),
          type: z.string(),
          required: z.boolean(),
          text: z.string().optional(),
          links: z.array(link).optional(),
        }),
      ),
      ...layout,
    }),
    z.strictObject({ type: z.literal('embed'), kind: z.string(), src: z.string().url(), title: z.string(), ...layout }),
    /** A list generated from the blog collection at build time (post cards, categories, newest posts). */
    z.strictObject({ type: z.literal('loop'), source: z.literal('blog'), ...layout }),
  ]);

export const pageSchema = (image: ImageFn) =>
  z.strictObject({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    path: z.string().regex(/^\/[a-z0-9-]+\/$/),
    /** WordPress page title (menu label / browser tab), not shown as a heading. */
    title: z.string().min(1),
    h1: z.string().min(1),
    seo,
    hero: photo(image).optional(),
    /** Section background photos other than the hero (section = blocks[].section). */
    backgrounds: z.array(z.strictObject({ section: z.number().int(), image: photo(image) })).optional(),
    blocks: z.array(pageBlock(image)).min(1),
    faq: z.array(z.strictObject({ q: z.string().min(1), a: z.string().min(1), links: z.array(link).optional() })).optional(),
    /** Calls to action on the page (unique label + target). "#consultation" opens the consultation form. */
    ctas: z.array(z.strictObject({ label: z.string().min(1), target: z.string().min(1) })),
    /** Gallery pages: every photo in display order, with its gallery categories. */
    photos: z.array(photo(image)).optional(),
    /** /gallery/ only: the category filters, in the live order. */
    filters: z.array(z.string()).optional(),
    edits: z.array(edit),
  });

const heading = (level: 'h2' | 'h3' | 'h4') => z.strictObject({ type: z.literal(level), id: z.string().regex(/^[a-z0-9-]+$/), html: inlineHtml });

export const postBlock = (image: ImageFn) =>
  z.discriminatedUnion('type', [
    heading('h2'),
    heading('h3'),
    heading('h4'),
    z.strictObject({ type: z.literal('p'), html: inlineHtml.refine((s) => s.trim().length > 0, 'empty paragraph') }),
    z.strictObject({ type: z.literal('ul'), items: z.array(z.union([inlineHtml, z.array(inlineHtml).min(1)])).min(1) }),
    z.strictObject({ type: z.literal('ol'), items: z.array(z.union([inlineHtml, z.array(inlineHtml).min(1)])).min(1) }),
    z.strictObject({ type: z.literal('img'), ...photoFields(image) }),
  ]);

export const postSchema = (image: ImageFn) =>
  z
    .strictObject({
      slug: z.string().regex(/^[a-z0-9-]+$/),
      path: z.string().regex(/^\/[a-z0-9-]+\/$/),
      title: z.string().min(1),
      seo,
      date: z.coerce.date(),
      modified: z.coerce.date(),
      categories: z.array(z.string().min(1)).min(1),
      excerpt: z.string().min(1),
      readingMinutes: z.number().int().positive(),
      wordCount: z.number().int().positive(),
      /** The byline as shown on the live site today. */
      byline: z.string().min(1),
      featured: photo(image),
      outline: z.array(z.strictObject({ level: z.number().int().min(2).max(4), text: z.string().min(1), id: z.string() })),
      blocks: z.array(postBlock(image)).min(1),
      faq: z.array(z.strictObject({ q: z.string().min(1), a: inlineHtml.refine((s) => s.trim().length > 0) })).optional(),
      /** Inclusive block indices of the FAQ section (its heading through the last answer). */
      faqRange: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]).optional(),
      cta: z.strictObject({ label: z.string().min(1), href: z.string().min(1) }).nullable(),
      /** true: not built (rule 2, a cost article that lost its substance with the prices). */
      draft: z.boolean(),
      edits: z.array(edit),
    })
    .refine((p) => p.path === `/${p.slug}/`, 'path must be /<slug>/')
    .refine((p) => !p.faqRange || (p.faqRange[0] <= p.faqRange[1] && p.faqRange[1] < p.blocks.length), 'faqRange out of bounds');
