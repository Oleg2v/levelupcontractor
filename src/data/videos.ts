/**
 * The video library (/video/): the videos on their own YouTube channel that their old site
 * showed, on its /video/ page or in a post, each filed under one series (src/data/videos.json,
 * titles trimmed of phone numbers and hashtags; `start` is the old page's start time). The
 * stills are committed (scripts/video-posters.mjs reads the same file), so no page asks YouTube
 * for anything before a click.
 */
import type { ImageMetadata } from 'astro';
import type { SeriesKey } from './series';
import data from './videos.json';

export interface LibraryVideo {
  /** The YouTube id */
  id: string;
  series: SeriesKey;
  title: string;
  /** Seconds into the video */
  start?: number;
  /** A Short (vertical) */
  short?: boolean;
  /** The YouTube still the poster was made from, when not the default (video-posters.mjs) */
  still?: string;
  /** The graphite card instead of the still (a still with baked-in text) */
  card?: boolean;
}

export const videos: readonly LibraryVideo[] = data as LibraryVideo[];

const stills = import.meta.glob<ImageMetadata>('../assets/photos/video/*.jpg', { eager: true, import: 'default' });

/** A video's committed still */
export const stillOf = (id: string): ImageMetadata | undefined => stills[`../assets/photos/video/${id}.jpg`];

/** A series' first video that is not a Short */
export const leadOf = (key: SeriesKey): LibraryVideo | undefined => videos.find((v) => v.series === key && !v.short);
