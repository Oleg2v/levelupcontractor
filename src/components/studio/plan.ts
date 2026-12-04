/**
 * ADU Studio: the floor plan and the site plan, as SVG strings drawn from the same layout as
 * the 3D model. Units are feet (1 SVG unit = 1 ft), so font sizes are in feet too.
 *
 * Pure string building: no DOM, no three.js. Only the full studio loads this.
 */
import type { State } from './data';
import { LEGAL_NOTES } from './rules-notes';
import type { FloorLayout, Room } from './layout';
import { openingsFor, openingsGarage, type Level, type Opening } from './openings';
import { furnishFloor, furnishGarage, zoneLabels } from './furnish';
import { LOT, type Project } from './site';

/** Outside wall thickness, ft (the 3D model uses the same). */
const T = 0.45;

export const ftIn = (v: number) => { const i = Math.round(v * 12); return `${Math.floor(i / 12)}′${i % 12 ? ` ${i % 12}″` : ''}`; };
export const esc = (t: unknown) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const FILL: Record<string, string> = { bed: '#f3ebdf', bath: '#e3ecee', half: '#e3ecee', laundry: '#e9e8e3', closet: '#ece8e1', wic: '#ece8e1', hall: '#f8f6f2' };
const n2 = (v: number) => +v.toFixed(2);

interface Box { x: number; y: number; w: number; h: number }
const hit = (a: Box, b: Box) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.05 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.05;
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

export function planSVG(level: Level, s: State): string {
  if (level.kind === 'garage' || level.kind === 'house' || !level.lay) return planSimple(level);
  const lay: FloorLayout = level.lay, { W, D } = lay;
  const pad = 5;
  const out: string[] = [];
  /** what a label must stay off: door swings and the furniture */
  const swings: Box[] = [], things: Box[] = [];
  out.push(`<svg class="st-plan__svg" viewBox="${-pad} ${-pad} ${n2(W + pad * 2)} ${n2(D + pad * 2)}" role="img" aria-label="Floor plan, ${Math.round(W)} by ${Math.round(D)} feet">`);
  out.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="#fbfaf7"/>`);
  for (const r of lay.rooms) out.push(`<rect x="${r.x}" y="${r.z}" width="${r.w}" height="${r.d}" fill="${FILL[r.kind] || '#f7f5f1'}"/>`);
  if (lay.hall) out.push(`<rect x="${lay.hall.x}" y="${lay.hall.z}" width="${lay.hall.w}" height="${lay.hall.d}" fill="${FILL.hall}"/>`);

  // furniture
  for (const it of furnishFloor(lay, s, { entry: level.entry, shared: level.shared })) {
    if (!it.plan) continue;
    const r = it.planRect || it;
    things.push({ x: r.x, y: r.z, w: r.w, h: r.d });
    const rx = it.label === 'tub' ? 0.8 : it.label === 'wc' ? 0.7 : 0.25;
    out.push(`<rect x="${n2(r.x)}" y="${n2(r.z)}" width="${n2(r.w)}" height="${n2(r.d)}" rx="${rx}" fill="${it.m === 'void' ? '#e6e1d9' : '#fff'}" stroke="#b9b1a4" stroke-width="0.09"/>`);
    if (it.label === 'bed') {
      const horiz = r.w > r.d; // studio bed runs along x
      if (horiz) out.push(`<line x1="${n2(r.x + 1.3)}" y1="${n2(r.z + 0.3)}" x2="${n2(r.x + 1.3)}" y2="${n2(r.z + r.d - 0.3)}" stroke="#b9b1a4" stroke-width="0.08"/>`);
      else out.push(`<line x1="${n2(r.x + 0.3)}" y1="${n2(r.z + 1.4)}" x2="${n2(r.x + r.w - 0.3)}" y2="${n2(r.z + 1.4)}" stroke="#b9b1a4" stroke-width="0.08"/>`);
    }
    if (it.label === 'stair') for (let i = 1; i < 12; i++) out.push(`<line x1="${n2(r.x)}" y1="${n2(r.z + i)}" x2="${n2(r.x + r.w)}" y2="${n2(r.z + i)}" stroke="#c9c1b4" stroke-width="0.07"/>`);
  }

  // interior walls
  for (const w of lay.walls) {
    const [x1, y1, x2, y2] = w.axis === 'h' ? [w.a, w.c, w.b, w.c] : [w.c, w.a, w.c, w.b];
    out.push(`<line x1="${n2(x1)}" y1="${n2(y1)}" x2="${n2(x2)}" y2="${n2(y2)}" stroke="#2b2926" stroke-width="0.38" stroke-linecap="square"/>`);
  }
  // door swings
  for (const d of lay.doors) {
    const r = d.b - d.a;
    if (d.axis === 'h') {
      const y = d.c, dy = d.into * r;
      swings.push({ x: d.a, y: Math.min(y, y + dy), w: r, h: r });
      out.push(`<path d="M${n2(d.a)} ${n2(y)} L${n2(d.a)} ${n2(y + dy)} A${n2(r)} ${n2(r)} 0 0 ${d.into > 0 ? 0 : 1} ${n2(d.b)} ${n2(y)}" fill="none" stroke="#9a9286" stroke-width="0.07"/>`);
    } else {
      const x = d.c, dx = d.into * r;
      swings.push({ x: Math.min(x, x + dx), y: d.a, w: r, h: r });
      out.push(`<path d="M${n2(x)} ${n2(d.a)} L${n2(x + dx)} ${n2(d.a)} A${n2(r)} ${n2(r)} 0 0 ${d.into > 0 ? 1 : 0} ${n2(x)} ${n2(d.b)}" fill="none" stroke="#9a9286" stroke-width="0.07"/>`);
    }
  }
  // outside walls + openings
  out.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="none" stroke="#1d1b19" stroke-width="${T}"/>`);
  for (const o of openingsFor(lay, s, level.entry, level.shared)) {
    out.push(openingSVG(o, W, D));
    if (o.kind === 'door') {
      const a = o.at - o.w / 2, r = o.w;
      swings.push(o.side === 's' ? { x: a, y: D - r, w: r, h: r } : o.side === 'w' ? { x: 0, y: a, w: r, h: r } : { x: W - r, y: a, w: r, h: r });
    }
  }

  // Labels. Font sizes shrink to fit narrow rooms. A label never sits on a door swing, and it
  // stays off the furniture where the room has a free spot: several spots are tried, the
  // preferred one first, then the label without its dimensions.
  const placed: Box[] = [];
  const label = (bounds: Box, spots: [number, number][], name: string, dim: string, big: boolean) => {
    const width = bounds.w;
    const fs = Math.min(big ? 1.05 : 0.78, (width - 0.7) / (name.length * 0.58));
    if (fs < 0.42) return;
    const dfs = dim ? Math.min(0.72, (width - 0.6) / (dim.length * 0.5)) : 0;
    const canDim = !!dim && dfs >= 0.45;
    const boxAt = (x: number, y: number, withDim: boolean): Box => {
      const w = Math.max(name.length * 0.58 * fs, withDim ? dim.length * 0.5 * dfs : 0) + 0.3;
      return withDim ? { x: x - w / 2, y: y - 0.35 - fs, w, h: fs + 1.6 } : { x: x - w / 2, y: y + 0.3 - fs, w, h: fs + 0.3 };
    };
    const inside = (b: Box) => b.x >= bounds.x + 0.15 && b.x + b.w <= bounds.x + bounds.w - 0.15 && b.y >= bounds.y + 0.2 && b.y + b.h <= bounds.y + bounds.h - 0.2;
    let best: { x: number; y: number; withDim: boolean; cost: number } | null = null;
    for (const withDim of canDim ? [true, false] : [false]) {
      for (const [x, y] of spots) {
        const b = boxAt(x, y, withDim);
        if (!inside(b)) continue;
        if (swings.some((q) => hit(b, q)) || placed.some((q) => hit(b, q))) continue;
        const cost = things.reduce((a, q) => a + overlap(b, q), 0) + (withDim ? 0 : 0.01);
        if (!best || cost < best.cost - 1e-6) best = { x, y, withDim, cost };
        if (cost === 0) break;
      }
      if (best && best.cost < 0.02) break;
    }
    if (!best) return;
    placed.push(boxAt(best.x, best.y, best.withDim));
    out.push(`<text x="${n2(best.x)}" y="${n2(best.y - (best.withDim ? 0.35 : -0.3))}" class="st-plan__name" font-size="${fs.toFixed(2)}" text-anchor="middle">${esc(name)}</text>`);
    if (best.withDim) out.push(`<text x="${n2(best.x)}" y="${n2(best.y + 1.05)}" class="st-plan__dim" font-size="${dfs.toFixed(2)}" text-anchor="middle">${dim}</text>`);
  };
  /** the preferred spot, then a grid over the room, nearest to the preferred spot first */
  const spotsIn = (b: Box, px: number, py: number): [number, number][] => {
    const pts: [number, number][] = [];
    for (let i = 1; i < 8; i++) for (let j = 1; j < 10; j++) pts.push([b.x + b.w * i / 8, b.y + b.h * j / 10]);
    pts.sort((p, q) => Math.hypot(p[0] - px, p[1] - py) - Math.hypot(q[0] - px, q[1] - py));
    return [[px, py], ...pts];
  };
  for (const r of lay.rooms as Room[]) {
    if (r.w < 3.2 || r.d < 3) continue;
    const big = r.kind === 'bed';
    const dim = (r.w >= 6 && r.d >= 5.5) ? `${ftIn(r.w)} × ${ftIn(r.d)}` : '';
    const name = r.kind === 'wic' ? 'WIC' : r.name;
    if ((r.kind === 'closet' || r.kind === 'wic') && r.w * r.d < 26) continue;
    // bedrooms label toward the door side, away from the bed
    const cy = r.kind === 'bed' ? (r.back === 'n' ? r.z + r.d - 2.2 : r.z + 2.4) : r.z + r.d / 2;
    const b = { x: r.x, y: r.z, w: r.w, h: r.d };
    label(b, spotsIn(b, r.x + r.w / 2, cy), name, dim, big);
  }
  const pub = { x: 0, y: 0, w: lay.Wpub, h: D };
  for (const z of zoneLabels(lay)) label(pub, [[z.x, z.z], [z.x, z.z - 1.2], [z.x, z.z + 1.2], [z.x - 1.5, z.z], [z.x + 1.5, z.z], [z.x, z.z - 2.4], [z.x, z.z + 2.4], [z.x - 3, z.z], [z.x + 3, z.z]], z.name, '', true);

  // overall dimensions
  out.push(dimLine(0, -2.6, W, -2.6, ftIn(W)));
  out.push(dimLine(-2.6, 0, -2.6, D, ftIn(D), true));
  out.push('</svg>');
  return out.join('');
}

function openingSVG(o: Opening, W: number, D: number): string {
  const t = T + 0.04, a = n2(o.at - o.w / 2);
  let x = 0, y = 0, w = 0, h = 0, horiz = true;
  if (o.side === 's') { x = a; y = D - t / 2; w = o.w; h = t; }
  if (o.side === 'n') { x = a; y = -t / 2; w = o.w; h = t; }
  if (o.side === 'e') { x = W - t / 2; y = a; w = t; h = o.w; horiz = false; }
  if (o.side === 'w') { x = -t / 2; y = a; w = t; h = o.w; horiz = false; }
  x = n2(x); y = n2(y); w = n2(w); h = n2(h);
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fbfaf7"/>`;
  if (o.kind === 'window' || o.kind === 'slider') {
    if (horiz) s += `<line x1="${x}" y1="${n2(y + h / 2)}" x2="${n2(x + w)}" y2="${n2(y + h / 2)}" stroke="#2b2926" stroke-width="0.08"/><line x1="${x}" y1="${y}" x2="${x}" y2="${n2(y + h)}" stroke="#2b2926" stroke-width="0.12"/><line x1="${n2(x + w)}" y1="${y}" x2="${n2(x + w)}" y2="${n2(y + h)}" stroke="#2b2926" stroke-width="0.12"/>`;
    else s += `<line x1="${n2(x + w / 2)}" y1="${y}" x2="${n2(x + w / 2)}" y2="${n2(y + h)}" stroke="#2b2926" stroke-width="0.08"/><line x1="${x}" y1="${y}" x2="${n2(x + w)}" y2="${y}" stroke="#2b2926" stroke-width="0.12"/><line x1="${x}" y1="${n2(y + h)}" x2="${n2(x + w)}" y2="${n2(y + h)}" stroke="#2b2926" stroke-width="0.12"/>`;
  }
  if (o.kind === 'door') {
    const r = o.w;
    if (o.side === 's') s += `<path d="M${a} ${D} L${a} ${n2(D - r)} A${r} ${r} 0 0 1 ${n2(a + r)} ${D}" fill="none" stroke="#e8650d" stroke-width="0.1"/>`;
    if (o.side === 'w') s += `<path d="M0 ${n2(a + r)} L${r} ${n2(a + r)} A${r} ${r} 0 0 0 0 ${a}" fill="none" stroke="#e8650d" stroke-width="0.1"/>`;
    if (o.side === 'e') s += `<path d="M${W} ${n2(a + r)} L${n2(W - r)} ${n2(a + r)} A${r} ${r} 0 0 1 ${W} ${a}" fill="none" stroke="#e8650d" stroke-width="0.1"/>`;
  }
  if (o.kind === 'garage') s += `<line x1="${x}" y1="${n2(y + h / 2)}" x2="${n2(x + w)}" y2="${n2(y + h / 2)}" stroke="#2b2926" stroke-width="0.1" stroke-dasharray="0.5 0.4"/>`;
  return s;
}

function dimLine(x1: number, y1: number, x2: number, y2: number, text: string, vertical = false, tick = 0.6, gap = 0.8): string {
  let s = `<g class="st-plan__dimline"><line x1="${x1}" y1="${y1}" x2="${n2(x2)}" y2="${n2(y2)}"/>`;
  if (vertical) s += `<line x1="${x1 - tick}" y1="${y1}" x2="${x1 + tick}" y2="${y1}"/><line x1="${x2 - tick}" y1="${n2(y2)}" x2="${x2 + tick}" y2="${n2(y2)}"/><text transform="translate(${x1 - gap} ${n2((y1 + y2) / 2)}) rotate(-90)" text-anchor="middle">${text}</text>`;
  else s += `<line x1="${x1}" y1="${y1 - tick}" x2="${x1}" y2="${y1 + tick}"/><line x1="${n2(x2)}" y1="${y2 - tick}" x2="${n2(x2)}" y2="${y2 + tick}"/><text x="${n2((x1 + x2) / 2)}" y="${y1 - gap}" text-anchor="middle">${text}</text>`;
  return s + '</g>';
}

function planSimple(level: Level): string {
  const { W, D } = level.size, pad = 5;
  const garage = level.kind === 'garage';
  const out = [`<svg class="st-plan__svg" viewBox="${-pad} ${-pad} ${n2(W + pad * 2)} ${n2(D + pad * 2)}" role="img" aria-label="${garage ? 'Garage' : 'House'} plan">`];
  out.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="#f1eee8"/>`);
  if (garage) {
    for (const it of furnishGarage(W, D)) if (it.plan) out.push(`<rect x="${n2(it.x)}" y="${n2(it.z)}" width="${n2(it.w)}" height="${n2(it.d)}" rx="${it.label === 'car' ? 1.6 : 0.2}" fill="#fff" stroke="#b9b1a4" stroke-width="0.09"/>`);
  }
  out.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="none" stroke="#1d1b19" stroke-width="${T}"/>`);
  if (garage) for (const o of openingsGarage(W, D)) out.push(openingSVG(o, W, D));
  // (in the garage the label sits between the back shelf and the cars)
  out.push(`<text x="${n2(W / 2)}" y="${garage ? 4.2 : n2(D / 2)}" class="st-plan__name" font-size="1.05" text-anchor="middle">${garage ? 'Two-car garage' : 'Your house'}</text>`);
  out.push(dimLine(0, -2.6, W, -2.6, ftIn(W)));
  out.push(dimLine(-2.6, 0, -2.6, D, ftIn(D), true));
  out.push('</svg>');
  return out.join('');
}

/** Site plan for two ADUs / SB 9. */
export function sitePlanSVG(P: Project): string {
  const { lot } = P;
  const pad = 12, bottom = 16;
  const o: string[] = [];
  o.push(`<svg class="st-plan__svg st-plan__svg--site" viewBox="${-pad} ${-pad} ${n2(lot.W + pad * 2)} ${n2(lot.D + pad + bottom)}" role="img" aria-label="Site plan, lot ${Math.round(lot.W)} by ${Math.round(lot.D)} feet">`);
  // street and sidewalk
  o.push(`<rect x="${-pad}" y="${n2(lot.D + 1)}" width="${n2(lot.W + pad * 2)}" height="3.2" fill="#e4e1da"/>`);
  o.push(`<rect x="${-pad}" y="${n2(lot.D + 4.2)}" width="${n2(lot.W + pad * 2)}" height="${bottom - 4.2}" fill="#cfccc5"/>`);
  o.push(`<text x="${n2(lot.W / 2)}" y="${n2(lot.D + 11.5)}" class="st-site__street" text-anchor="middle">STREET</text>`);
  // lot and setbacks
  o.push(`<rect x="0" y="0" width="${n2(lot.W)}" height="${n2(lot.D)}" fill="#e6ebdc" stroke="#4b4740" stroke-width="0.4"/>`);
  o.push(`<path d="M${LOT.side} ${n2(lot.D - LOT.front)} V${LOT.rear} H${n2(lot.W - LOT.side)} V${n2(lot.D - LOT.front)}" fill="none" stroke="#9aa08e" stroke-width="0.18" stroke-dasharray="0.9 0.6"/>`);
  // driveways / access easement
  for (const d of P.drives) {
    o.push(`<rect x="${n2(d.x)}" y="${n2(d.z)}" width="${n2(d.w)}" height="${n2(d.d)}" fill="#d9d5cd"/>`);
    if (d.kind === 'access') o.push(`<text transform="translate(${n2(d.x + d.w / 2 + 1)} ${n2(d.z + d.d / 2)}) rotate(-90)" class="st-site__note" text-anchor="middle">Access to lot 2</text>`);
  }
  // SB 9 split line and lot labels
  if (P.splitZ != null && P.lots) {
    o.push(`<line x1="0" y1="${n2(P.splitZ)}" x2="${n2(lot.W)}" y2="${n2(P.splitZ)}" stroke="#ff6e00" stroke-width="0.55" stroke-dasharray="1.6 0.9"/>`);
    o.push(`<text x="1.4" y="${n2(P.splitZ - 1.6)}" class="st-site__lot">${P.lots[1].name} · ${P.lots[1].area.toLocaleString('en-US')} sq ft</text>`);
    o.push(`<text x="1.4" y="${n2(P.splitZ + 4.6)}" class="st-site__lot">${P.lots[0].name} · ${P.lots[0].area.toLocaleString('en-US')} sq ft</text>`);
  }
  // buildings
  const boxes: Box[] = [];
  const bld = (x: number, z: number, w: number, d: number, fill: string, stroke: string, name: string, sub: string) => {
    boxes.push({ x, y: z, w, h: d });
    o.push(`<rect x="${n2(x)}" y="${n2(z)}" width="${n2(w)}" height="${n2(d)}" fill="${fill}" stroke="${stroke}" stroke-width="0.5"/>`);
    const fs = Math.min(4.2, (w - 2) / (name.length * 0.58));
    o.push(`<text x="${n2(x + w / 2)}" y="${n2(z + d / 2 - (sub ? 0.6 : -1.2))}" class="st-site__name" font-size="${fs.toFixed(2)}" text-anchor="middle">${esc(name)}</text>`);
    if (sub) { const ss = Math.min(2.6, (w - 2) / (sub.length * 0.52)); o.push(`<text x="${n2(x + w / 2)}" y="${n2(z + d / 2 + ss + 1.4)}" class="st-site__sub" font-size="${ss.toFixed(2)}" text-anchor="middle">${esc(sub)}</text>`); }
  };
  for (const h of P.existing) bld(h.x, h.z, h.W, h.D, '#d9d3c7', '#7b7468', h.jadu ? 'Existing house + JADU' : h.name, '');
  for (const u of P.units) {
    const sub = `${u.st.sqft.toLocaleString('en-US')} sq ft · ${u.st.beds ? `${u.st.beds} bed` : 'studio'}${u.levels.length > 1 ? ' · 2 stories' : ''}`;
    bld(u.x, u.z, u.W, u.D, '#ffffff', '#1d1b19', u.name, sub);
  }
  // The setback note goes in the back corner unless a building is there.
  const note: Box = { x: LOT.side + 0.8, y: LOT.rear + 1, w: LEGAL_NOTES.setbacks.length * 1.3, h: 2.8 };
  if (!boxes.some((b) => hit(b, note))) o.push(`<text x="${note.x}" y="${LOT.rear + 3.4}" class="st-site__note">${LEGAL_NOTES.setbacks}</text>`);
  else o.push(`<text x="${LOT.side + 0.8}" y="${n2(lot.D - LOT.front + 3)}" class="st-site__note">${LEGAL_NOTES.setbacks}</text>`);
  // overall dimensions
  o.push(dimLine(0, -4.5, lot.W, -4.5, ftIn(lot.W), false, 1.8, 1.4));
  o.push(dimLine(-4.5, 0, -4.5, lot.D, ftIn(lot.D), true, 1.8, 1.4));
  o.push('</svg>');
  return o.join('');
}
