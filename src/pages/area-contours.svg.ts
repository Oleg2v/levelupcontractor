/**
 * The service area placeholder's topographic contours as a static SVG file (built once, cached,
 * loaded lazily with the section) instead of ~9 KB of paths inline in every page view.
 * Same paths as before (contours.ts) and the same look: the strokes that area.css used to
 * set on the inline <svg> now live in the file itself.
 */
import type { APIRoute } from 'astro';
import { contours, VIEW } from '../components/area/contours';

export const GET: APIRoute = () => {
  const paths = contours()
    .map((l) => `<path d="${l.d}"${l.index ? ' class="i"' : ''}/>`)
    .join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW.w} ${VIEW.h}" preserveAspectRatio="xMidYMid slice">` +
    `<style>path{fill:none;stroke:rgb(245,245,243);stroke-opacity:.075;stroke-width:1;vector-effect:non-scaling-stroke}.i{stroke-opacity:.13}</style>` +
    paths +
    `</svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
};
