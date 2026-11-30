/**
 * The Process picture's line drawing as a static SVG, for visitors without JS only (a <noscript>
 * image in Visual.astro). It bakes in the static presentation of process.css: ink strokes at
 * the default --u (2.5 user units per px), the ink group at 0.42 opacity, no guide lines and
 * no detail group. With JS, process.ts draws the live, animatable strokes instead.
 */
import type { APIRoute } from 'astro';
import drawing from '../components/process/kitchen-lines.json';

const U = 2.5;
const width: Record<number, number> = { 1: 0.6 * U, 2: 0.75 * U, 3: 0.9 * U };

export const GET: APIRoute = () => {
  const lines = (drawing.lines as { g: string; w: number; d: string }[]).filter((l) => ['room', 'cab', 'fix'].includes(l.g));
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${drawing.w} ${drawing.h}" preserveAspectRatio="none">` +
    `<g fill="none" stroke="#0b0b0b" stroke-linecap="round" stroke-linejoin="round" opacity="0.42">` +
    lines.map((l) => `<path stroke-width="${width[l.w] ?? width[2]}" d="${l.d}"/>`).join('') +
    `</g></svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
};
