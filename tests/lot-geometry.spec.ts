import fs from 'node:fs';
import { test, expect } from 'playwright/test';
import { autoPlace, conversionPlan, evaluateFit, footprint, prepareSite } from '../src/components/lot/fit';
import { ringArea } from '../src/components/lot/edges';
import type { LotData } from '../src/components/lot/data';
import { daylightSun } from '../src/components/lot/sun';
import checks from '../3d/tools/lot/check.cjs';

const fixture = (name:string): LotData => JSON.parse(fs.readFileSync(new URL('../3d/lot/fixtures/'+name+'.json',import.meta.url),'utf8'));

test('automatic placement agrees with surveyed rear-fit witnesses on all eight lots', () => {
  const table = [];
  for (const name of Object.keys(checks.fixtures)) {
    const data = fixture(name), site = prepareSite(data), result = autoPlace(site);
    const expected = checks.fixtures[name];
    expect(site.edges.some(e => e.kind === 'front')).toBeTruthy();
    expect(site.edges.some(e => e.kind === 'rear')).toBeTruthy();
    if (expected.size === null) {
      expect(result.pose, name + ': rear cannot fit a 400 sq ft detached plan').toBeNull();
      expect(result.verdict.fits).toBe(false);
      expect(result.nearestSize).toBe(expected.elsewhere);
      expect(site.garages).not.toHaveLength(0);
      const [x, y, rotation] = expected.witness;
      const dim = footprint(result.nearestSize!);
      const manual = evaluateFit(site, {x, y, rotation}, dim);
      expect(manual.fits).toBe(true);
      expect(manual.frontYard).toBe(true);
      table.push({name, placement: 'unplaced', garage: true, manual: result.nearestSize});
      continue;
    }
    expect(result.pose, name + ': expected a detached rear placement').not.toBeNull();
    expect(result.size, name + ': largest rear size at least three feet from every recorded building').toBe(expected.size);
    const pose = result.pose!, dim = footprint(result.size), verdict = result.verdict;
    const measured = checks.assertDetached(name, data, pose, dim.width, dim.depth);
    checks.assertComfort(name, data, dim.width, dim.depth, measured);
    expect(verdict.fits).toBe(true);
    expect(verdict.frontYard).toBe(false);
    const larger = result.tighter;
    if (expected.tighter) {
      expect(larger?.size, name + ' offers its largest tighter rear plan').toBe(expected.tighter);
      const dims = footprint(larger!.size);
      const gap = checks.assertDetached(name, data, larger!.pose, dims.width, dims.depth);
      expect(gap.nearestBuilding).toBeLessThan(3);
      expect(larger!.verdict.fits).toBe(true);
      expect(larger!.nearestBuilding).toBeCloseTo(gap.nearestBuilding, 3);
      expect(larger!.verdict.clearances.house).toBeCloseTo(gap.house, 3);
    } else {
      expect(larger).toBeNull();
    }
    for (const kind of ['side','rear','house'] as const) {
      expect(verdict.clearances[kind]).toBeCloseTo(measured[kind], 3);
    }
    expect(evaluateFit(site, {...pose, x:5000}, dim).fits).toBe(false);
    table.push({name, placement:'rear', size:result.size, side:measured.side.toFixed(2),
      rear:measured.rear.toFixed(2), house:measured.house.toFixed(2), nearestBuilding:measured.nearestBuilding.toFixed(2)});
  }
  console.table(table);
});

test('the largest rear size is bounded by measured yard depth at every rotation', () => {
  // The minimum projected depth of a rectangle, at any heading, is its shorter
  // side. This rear strip admits 470 sq ft with three feet to the house.
  // With just enough clearance for the eaves, 610 fits. The front admits 800.
  const data = fixture('typical');
  const box = (x0:number, y0:number, x1:number, y1:number): [number,number][] =>
    [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  const roofOverhang = .42 + .14 * Math.sin(Math.atan(.21));
  const rear = 4 + roofOverhang + (footprint(610).depth + footprint(620).depth) / 2;
  data.lot.rings = [box(-45,-100,45,rear)];
  data.lot.area = 90 * (100 + rear);
  data.neighbors = [];
  data.buildings = [{ring:box(-44,-34,44,0), onLot:true, ground:0, height:14}];
  const site = prepareSite(data), largest = autoPlace(site);
  expect(footprint(470).depth + 4 + 3).toBeLessThan(rear);
  expect(footprint(480).depth + 4 + 3).toBeGreaterThan(rear);
  expect(largest.size).toBe(470);
  expect(largest.verdict.clearances.house).toBeGreaterThanOrEqual(3 - 1e-6);
  expect(largest.tighter?.size).toBe(610);
  expect(largest.pose).not.toBeNull();
  expect(largest.verdict.fits).toBe(true);
  expect(largest.verdict.frontYard).toBe(false);

  // A shallower rear strip admits the 410 sq ft slab and roof. Even 400
  // cannot keep three feet, so the largest physically fitting rear size opens.
  const shallow = 4 + roofOverhang + (footprint(410).depth + footprint(420).depth) / 2;
  expect(footprint(400).depth + 4 + 3).toBeGreaterThan(shallow);
  data.lot.rings = [box(-45,-100,45,shallow)];
  const only = autoPlace(prepareSite(data));
  expect(only.size).toBe(410);
  expect(only.verdict.fits).toBe(true);
  expect(only.verdict.frontYard).toBe(false);
  expect(only.tighter).toBeNull();

  // Removing the rear strip leaves no detached rear placement and no garage.
  // A front position still fits, but only as an explicit user edit.
  data.lot.rings = [box(-45,-100,45,8)];
  const blocked = prepareSite(data), none = autoPlace(blocked);
  expect(blocked.garages).toHaveLength(0);
  expect(none.pose).toBeNull();
  expect(none.verdict.fits).toBe(false);
  expect(none.nearestSize).toBe(800);
  const front = evaluateFit(blocked, {x:0, y:-69, rotation:0}, footprint(800));
  expect(front.fits && front.frontYard).toBe(true);
});

test('corner, curved and rotated street frontages follow their recorded boundaries', () => {
  const corner = prepareSite(fixture('corner'));
  expect(corner.insideDirection[1]).toBeLessThan(-.8);
  expect(corner.edges.some(e=>e.street && e.kind === 'side')).toBe(true);
  const pie = prepareSite(fixture('pie'));
  expect(pie.insideDirection[1]).toBeLessThan(-.6);
  const burbank = prepareSite(fixture('burbank'));
  expect(burbank.insideDirection[0]).toBeGreaterThan(.8);
  expect(burbank.insideDirection[1]).toBeGreaterThan(.2);
});

test('a conversion retains the accessory polygon and open yard', () => {
  const site=prepareSite(fixture('typical'));
  expect(site.garages).toHaveLength(1);
  const plan=conversionPlan(site);
  expect(plan.verdict.yardLeft).toBe(Math.round(site.openArea));
  expect(plan.verdict.fits).toBe(true);
  expect(plan.width*plan.depth).toBeGreaterThanOrEqual(ringArea(site.garages[0].ring)-.01);
});

test('solar noon and the summer solstice at the address, including local date across UTC midnight', () => {
  const day = new Date('2026-06-22T02:00:00Z');
  const at = (t:number) => daylightSun(day,34.18,-118.47,t);
  const morning=at(0), noon=at(.5), evening=at(1);
  expect(morning.east).toBeGreaterThan(.7);
  expect(evening.east).toBeLessThan(-.7);
  expect(noon.east).toBeCloseTo(0);
  expect(noon.up).toBeCloseTo(.983,2);
  expect(noon.north).toBeLessThan(0);
  expect(noon.instant.getUTCDate()).toBe(21);
  expect(noon.instant.getUTCHours()).toBe(19);
  expect((evening.instant.getTime()-morning.instant.getTime())/3600000).toBeCloseTo(14.44,1);
});

test('a long civic parcel uses a bounded search and keeps its surveyed boundary for validation', () => {
  const data = fixture('large');
  data.lot.rings = [Array.from({length:512},(_,i)=> {
    const a = i*2*Math.PI/512;
    return [250*Math.cos(a),250*Math.sin(a)];
  })];
  const site = prepareSite({...data,neighbors:[],buildings:[]});
  const {verdict} = autoPlace(site);
  expect(site.edges).toHaveLength(512);
  expect(verdict.fits).toBe(true);
  expect(evaluateFit(site,{x:0,y:-249,rotation:0},footprint(800)).fits).toBe(false);
});

test('interior voids and a concave indentation cannot hide between four valid corners', () => {
  const template=fixture('typical');
  template.buildings=[];
  template.neighbors=[];
  template.lot.rings=[[[-40,-40],[40,-40],[40,40],[-40,40]],
    [[-4,-4],[-4,4],[4,4],[4,-4]]];
  const pose={x:0,y:0,rotation:0}, dims={width:24,depth:18};
  expect(evaluateFit(prepareSite(template),pose,dims).fits).toBe(false);
  template.lot.rings=[[[-40,-40],[40,-40],[40,40],[3,40],[3,0],[-3,0],[-3,40],[-40,40]]];
  expect(evaluateFit(prepareSite(template),pose,dims).fits).toBe(false);
});

test('a recorded courtyard remains open, with distance measured to its inner walls', () => {
  const data = fixture('typical');
  const square = (half: number): [number, number][] => [[-half,-half],[half,-half],[half,half],[-half,half]];
  data.lot.rings = [square(60)];
  data.lot.area = 14400;
  data.neighbors = [];
  data.buildings = [{ ring:square(40), holes:[square(25).reverse()], onLot:true, height:14, ground:0 }];
  const site = prepareSite(data);
  const inside = evaluateFit(site, {x:0,y:0,rotation:0}, {width:24,depth:18});
  expect(inside.fits).toBe(true);
  expect(inside.clearances.house).toBeCloseTo(13);
  expect(inside.yardLeft).toBe(14400 - (6400 - 2500) - 432);
  for (const x of [18,31]) {
    const crossing = evaluateFit(site, {x,y:0,rotation:0}, {width:24,depth:18});
    expect(crossing.fits).toBe(false);
    expect(crossing.clearances.house).toBe(0);
  }
  // The courtyard is a valid explicit placement but lies inside the main
  // building’s frontage silhouette. The rear strip is only 16 feet deep.
  expect(autoPlace(site).pose).toBeNull();
});

test('garage qualification and size use only the roofed footprint', () => {
  const data = fixture('typical');
  const box = (x:number,y:number,w:number,h:number): [number, number][] => [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  data.lot.rings = [box(-60,-60,120,120)];
  data.lot.area = 14400;
  data.neighbors = [];
  const building = (ring:[number,number][], holes:[number,number][][]=[]) => ({
    ring,holes,onLot:true,ground:0,height:14,
  });
  const house = building(box(-55,-55,30,30));
  const garage = building(box(0,0,30,25),[box(5,5,15,10).reverse()]);
  const small = building(box(35,0,15,15),[box(40,5,7,7).reverse()]);
  data.buildings = [house,garage,small];
  const site = prepareSite(data);
  expect(site.garages).toEqual([garage]);
  expect(conversionPlan(site).area).toBe(600);
  expect(site.openArea).toBe(14400 - 900 - 600 - 176);
});

test('a footprint extending onto the neighboring parcel cannot be offered for conversion', () => {
  const data = fixture('typical');
  const box = (x:number,y:number,w:number,h:number): [number,number][] => [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  data.lot.rings = [box(-50,-50,100,100)];
  data.neighbors = [];
  const house = {ring:box(-30,-35,35,35),onLot:true,height:16,ground:0};
  const straddling = {ring:box(35,0,20,20),onLot:true,height:12,ground:0};
  data.buildings = [house,straddling];
  expect(prepareSite(data).garages).toHaveLength(0);
  // A recorded wall may already stand directly on a boundary.
  straddling.ring=box(30,0,20,20);
  expect(prepareSite(data).garages).toHaveLength(1);
});
