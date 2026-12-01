/**
 * Content collections migrated from the WordPress site (levelupcontractor.com).
 *
 * - pages: src/content/pages/<slug>.json, one file per page (about-us, our-services, the 7 service pages,
 *   gallery + 6 sub-galleries, contact-us, privacy-policy, terms-and-conditions, blog index). Each page is
 *   served at its `path` ("/about-us/").
 * - blog: src/content/blog/<slug>.json, the 88 posts, served at "/<slug>/". Skip `draft: true`.
 *
 * Image paths in the JSON are relative to the JSON file and resolve to ImageMetadata through `image()`.
 * Schemas and the data contract: src/content/schemas.ts. Edit log for the client: docs/migration/.
 */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { pageSchema, postSchema } from './content/schemas';

const pages = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/pages' }),
  schema: ({ image }) => pageSchema(image),
});

const blog = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/blog' }),
  schema: ({ image }) => postSchema(image),
});

export const collections = { pages, blog };
