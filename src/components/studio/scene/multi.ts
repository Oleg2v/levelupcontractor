/**
 * ADU Studio: a whole lot with several homes (two ADUs, SB 9). Only the full studio loads this.
 */
import type { State } from '../data';
import { SLAB, openingsFor } from '../openings';
import { LOT, type Project } from '../site';
import type { Builder } from './batch';
import { T, WALL_H, aduLevel, ctxFor, houseBox, roof, tree, type Framing, type InsideKit } from './build';

export function buildMulti(b: Builder, s: State, P: Project, view: 'outside' | 'inside', level: number, kit: InsideKit): Framing {
  const c = ctxFor(b, s, kit);
  const inside = view === 'inside';
  const { lot } = P;

  // ground, sidewalk and street
  const R = Math.max(lot.W, lot.D) * 1.5 + 80;
  b.disc(lot.W / 2, lot.D / 2, R, 'grass', R / 5);
  b.box(-R / 2, 0, lot.D + 2, lot.W + R, 0.06, 5, 'drive', { cast: false, unit: 8 });
  b.box(-R / 2, 0, lot.D + 9, lot.W + R, 0.04, 26, 'asphalt', { cast: false, unit: 12 });

  // fences: back and sides
  const fence = (x0: number, z0: number, x1: number, z1: number, h = 6) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 8);
    for (let i = 0; i < n; i++) {
      const a = i / n, e = (i + 1) / n;
      if (z0 === z1) b.box(x0 + (x1 - x0) * a, 0, z0 - 0.2, (x1 - x0) * (e - a) + 0.05, h, 0.4, 'fence', { unit: 6 });
      else b.box(x0 - 0.2, 0, z0 + (z1 - z0) * a, 0.4, h, (z1 - z0) * (e - a) + 0.05, 'fence', { unit: 6 });
    }
  };
  fence(0, 0, lot.W, 0);
  fence(0, 0, 0, lot.D - 20);
  fence(lot.W, 0, lot.W, lot.D - 20);

  // SB 9 split line: orange line on the ground and a low fence on lot 1's side
  if (P.splitZ != null) {
    b.box(0, 0, P.splitZ - 0.3, lot.W, 0.12, 0.6, 'split', { cast: false });
    fence(0, P.splitZ, lot.W - LOT.access - 1, P.splitZ, 4);
  }
  for (const d of P.drives) b.box(d.x, 0, d.z, d.w, 0.1, d.d, 'drive', { cast: false, unit: 8 });

  // What the camera frames: from outside the lot's homes, their labels and the lot up to the
  // front of the homes; from inside, the new homes only.
  // existing house(s) stay closed, even in the inside view
  b.framing = !inside;
  for (const h of P.existing) {
    houseBox(c, h.x, h.z, h.W, h.D, SLAB, { roofed: true });
    b.label(h.jadu ? 'Existing house + JADU' : h.name, h.x + h.W / 2, WALL_H + 9, h.z + h.D / 2, 'house');
  }

  // new homes
  b.framing = true;
  const bb = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  for (const u of P.units) {
    bb.x0 = Math.min(bb.x0, u.x); bb.z0 = Math.min(bb.z0, u.z); bb.x1 = Math.max(bb.x1, u.x + u.W); bb.z1 = Math.max(bb.z1, u.z + u.D);
    b.push(u.x, 0, u.z);
    const L = u.levels;
    const cutAt = inside ? Math.min(level, L.length - 1) : -1;
    for (const lv of inside ? L.slice(0, cutAt + 1) : L) aduLevel(c, lv, u.st, lv.i === cutAt);
    let top = L[L.length - 1].y + WALL_H;
    if (!inside) top = roof(c, 0, u.W, u.D, top, u.st.roof, { skylights: s.opts.skylights ? L[L.length - 1].lay : null, solar: s.opts.solar });
    const lv0 = L[0];
    const door = openingsFor(lv0.lay!, u.st, lv0.entry, lv0.shared).find((o) => o.kind === 'door');
    const deckOn = !!(s.opts.deck && door && door.side === 's' && lv0.shared !== 's');
    if (deckOn && door) {
      const dw = Math.min(u.W + 0.4, lv0.lay!.Wpub + 2);
      b.box(-0.2, 0, u.D + T / 2, dw, 0.8, 7, 'deck');
      b.box(door.at - 2.5, 0, u.D + T / 2 + 7, 5, 0.4, 1.2, 'deck');
    }
    if (door && s.opts.porch && !inside) {
      if (door.side === 's') {
        if (!deckOn) b.box(door.at - 3.5, 0, u.D + T / 2, 7, 0.4, 4.5, 'slab');
        b.box(door.at - 3.8, 8.6, u.D, 7.6, 0.4, 5, 'trim');
        for (const px of [door.at - 3.6, door.at + 3.2]) b.box(px, 0, u.D + 4.5, 0.4, 8.6, 0.4, 'trim');
      } else if (door.side === 'w') b.box(-4.6, 8.4, door.at - 2.8, 4.8, 0.4, 5.6, 'trim');
    }
    if (s.opts.ac) {
      b.box(u.W + 1, 0, u.D * 0.45, 1.3, 0.3, 3.2, 'slab');
      b.box(u.W + 1.1, 0.3, u.D * 0.45 + 0.1, 1.1, 2.3, 3, 'appliance');
    }
    b.framing = false;
    if (s.opts.landscape && !inside) for (let x = 2; x < u.W - 1.5; x += 4.5) {
      if (door && door.side === 's' && Math.abs(x - door.at) < 5) continue;
      b.sphere(x, 0.9, u.D + 1.5, 1.25, 'shrub', 0.75);
    }
    b.framing = true;
    b.pop();
    if (inside) {
      const lv = L[cutAt];
      kit.labels(c, lv, u.x, u.z);
      b.label(u.name, u.x + u.W / 2, lv.y + 6, u.z - 4, 'adu');
    } else b.label(u.name, u.x + u.W / 2, top + 3, u.z + u.D / 2, 'adu');
  }
  if (P.lots && P.splitZ != null && !inside) {
    b.label(`${P.lots[0].name} · ${P.lots[0].area.toLocaleString('en-US')} sq ft`, lot.W * 0.3, 0.6, P.splitZ + 9, 'lot');
    b.label(`${P.lots[1].name} · ${P.lots[1].area.toLocaleString('en-US')} sq ft`, lot.W * 0.3, 0.6, P.splitZ - 7, 'lot');
  }

  b.framing = false;

  // trees in open spots (front yard and corners)
  const free = (x: number, z: number, r: number) => P.units.every((u) => x + r < u.x - 2 || x - r > u.x + u.W + 2 || z + r < u.z - 2 || z - r > u.z + u.D + 2)
    && P.existing.every((h) => x + r < h.x - 2 || x - r > h.x + h.W + 2 || z + r < h.z - 2 || z - r > h.z + h.D + 2)
    && P.drives.every((d) => x + r < d.x || x - r > d.x + d.w || z + r < d.z || z - r > d.z + d.d);
  for (const [x, z, k] of [[lot.W * 0.72, lot.D - 9, 0.9], [6, lot.D - 8, 0.7], [5.5, 5.5, 0.8], [lot.W - 5.5, 5.5, 0.8], [5.5, lot.D * 0.5, 0.7]]) if (free(x, z, 4.5 * k)) tree(b, x, z, k);

  // framing
  const all = { ...bb };
  for (const h of P.existing) { all.x0 = Math.min(all.x0, h.x); all.z0 = Math.min(all.z0, h.z); all.x1 = Math.max(all.x1, h.x + h.W); all.z1 = Math.max(all.z1, h.z + h.D); }
  const f = inside ? bb : { x0: 0, z0: 0, x1: lot.W, z1: Math.min(lot.D, all.z1 + 6) };
  // (from outside: the lot's back corners, fence and all, and its width at the front of the homes)
  if (!inside) for (const [x, y, z] of [[f.x0, 6, f.z0], [f.x1, 6, f.z0], [f.x0, 0, f.z1], [f.x1, 0, f.z1]]) b.include(x, y, z);
  return {
    cx: (f.x0 + f.x1) / 2, cz: (f.z0 + f.z1) / 2, inside,
    span: Math.max(Math.hypot(f.x1 - f.x0, f.z1 - f.z0) * (inside ? 1.0 : 0.92), 40),
    targetY: inside ? 1 : 5,
    box: { ...b.bounds },
  };
}
