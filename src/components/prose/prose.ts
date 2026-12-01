/**
 * Prose contracts (design spec 1.8, 2.1, 3.8): page prose as inline HTML, or a post's blocks
 * (the blog collection's block types, rendered by prose/PostBlocks.astro).
 */
import type { CollectionEntry } from 'astro:content';

/** One block of a post (h2, h3, h4, p, ul, ol, img), as the blog collection stores it. */
export type PostBlock = CollectionEntry<'blog'>['data']['blocks'][number];

export type ProseProps =
  | {
      /** Plain semantic HTML: p h2 h3 ul ol li a strong em figure img (built by the page's fill,
       *  holds applied: src/data/holds textHtml) */
      html: string;
      blocks?: never;
      class?: string;
    }
  | {
      /** A post's body */
      blocks: PostBlock[];
      html?: never;
      class?: string;
    };

/** A paragraph that is one bold run ("<strong>Title</strong>"): rendered as a run-in subhead
 *  (class "runin", spec 1.3). A bold lead followed by text is not one. */
export const isRunIn = (html: string): boolean => /^\s*<strong>[^<]*<\/strong>\s*$/.test(html);
