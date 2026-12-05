/**
 * ADU Studio: what the inside view adds to a cut-open floor. Furniture, the cut windows and
 * doors, and the room labels. Only the full studio loads this.
 */
import type { State } from '../data';
import { roomKey } from '../layout';
import { openingsFor, openingsGarage, type Level, type Opening } from '../openings';
import { furnishFloor, furnishGarage, zoneLabels } from '../furnish';
import { CUT_H, atOpening, type Ctx, type InsideKit } from './build';

/** In the cutaway, doors are gaps with a threshold and windows are glass strips. */
function openingCut(c: Ctx, o: Opening, W: number, D: number, y: number): void {
  const { b } = c;
  atOpening(b, o, W, D, y);
  const top = Math.min(CUT_H, o.sill + o.h);
  b.part(`cut-opening-${o.id}-${o.side}`, 'rigid', () => {
    if (o.sill >= top) return;
    const x = -o.w / 2;
    b.box(x, o.sill + 0.01, -0.13, o.w, 0.065, 0.26, 'trim', { cast: false });
    if (o.kind === 'door' || o.kind === 'garage') return;
    b.box(x, o.sill + 0.075, -0.09, 0.12, top - o.sill - 0.075, 0.18, 'trim');
    b.box(-x - 0.12, o.sill + 0.075, -0.09, 0.12, top - o.sill - 0.075, 0.18, 'trim');
    b.box(x + 0.12, o.sill + 0.075, -0.025, o.w - 0.24, top - o.sill - 0.075, 0.05, 'cutGlass', { cast: false });
  });
  b.pop();
}

export const insideKit: InsideKit = {
  level(c: Ctx, lv: Level, s: State): void {
    const { b } = c, lay = lv.lay!, y = lv.y;
    for (const it of furnishFloor(lay, s, { ac: s.opts.ac, entry: lv.entry, shared: lv.shared })) {
      if (it.y >= CUT_H - 0.4) continue;                       // upper cabinets, mirrors: above the cut
      const hh = Math.min(it.h, CUT_H + 0.9 - it.y);           // tall things are cut a little above the walls
      // Moving pieces of a sofa or bed share one pivot, including when the layout turns it.
      const cx = it.x + it.w / 2, cz = it.z + it.d / 2;
      const pose = it.pose, angle = pose ? { n: 0, w: Math.PI / 2, s: Math.PI, e: -Math.PI / 2 }[pose.side] : 0;
      const dx = cx - (pose?.x ?? cx), dz = cz - (pose?.z ?? cz);
      const lx = Math.cos(angle) * dx - Math.sin(angle) * dz, lz = Math.sin(angle) * dx + Math.cos(angle) * dz;
      const turns = pose?.side === 'e' || pose?.side === 'w', w = turns ? it.d : it.w, d = turns ? it.w : it.d;
      b.push(pose?.x ?? cx, y, pose?.z ?? cz, angle);
      b.part('fixture-' + it.key, pose ? 'rigid' : 'deform', () => {
        if (it.m === 'glass') b.box(lx - w / 2, it.y, lz - d / 2, w, Math.min(hh, CUT_H - it.y), d, 'showerGlass', { cast: false });
        else b.box(lx - w / 2, it.y + 0.04, lz - d / 2, w, hh, d, it.m, { unit: it.m === 'showerWall' ? c.bathUnit : 4 });
      });
      b.pop();
    }
    for (const o of openingsFor(lay, s, lv.entry, lv.shared)) openingCut(c, o, lay.W, lay.D, y);
  },
  garage(c: Ctx, W: number, D: number, y: number): void {
    for (const it of furnishGarage(W, D)) c.b.box(it.x, y + it.y, it.z, it.w, it.h, it.d, it.m);
    for (const o of openingsGarage(W, D)) openingCut(c, o, W, D, y);
  },
  labels(c: Ctx, lv: Level, ox: number, oz: number, home = 'home'): void {
    const lay = lv.lay!;
    const floor = `${home}/floor-${lv.i}/`;
    for (const r of lay.rooms) {
      if (r.kind === 'hall' || ((r.kind === 'closet' || r.kind === 'wic') && r.w * r.d < 30)) continue;
      c.b.label(r.name, ox + r.x + r.w / 2, lv.y + 4.6, oz + r.z + r.d / 2, r.kind === 'bed' ? 'room' : 'small', floor + roomKey(r.name, r.kind));
    }
    for (const z of zoneLabels(lay)) c.b.label(z.name, ox + z.x, lv.y + 4.6, oz + z.z, 'room', floor + z.name);
  },
};
