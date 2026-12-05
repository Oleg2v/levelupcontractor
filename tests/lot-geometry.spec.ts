import fs from 'node:fs';
import { test, expect } from 'playwright/test';
import { autoPlace, conversionPlan, evaluateFit, footprint, prepareSite } from '../src/components/lot/fit';
import { ringArea } from '../src/components/lot/edges';
import type { LotData } from '../src/components/lot/data';
import { daylightSun } from '../src/components/lot/sun';

const fixture = (name:string): LotData => JSON.parse(fs.readFileSync(new URL('../3d/lot/fixtures/'+name+'.json',import.meta.url),'utf8'));

test('fit table on the eight County lots', () => {
  const table = [];
  for (const name of ['typical','narrow','pie','corner','tight','hillside','large','burbank']) {
    const site = prepareSite(fixture(name)), result=autoPlace(site);
    const {verdict,pose,nearestSize} = result;
    expect(site.edges.some(e=>e.kind==='front')).toBeTruthy();
    expect(site.edges.some(e=>e.kind==='rear')).toBeTruthy();
    expect(verdict).toEqual(evaluateFit(site,pose,footprint(800)));
    if (verdict.fits) {
      expect(verdict.clearances.side).toBeGreaterThanOrEqual(3.99999);
      expect(verdict.clearances.rear).toBeGreaterThanOrEqual(3.99999);
      expect(verdict.clearances.house).toBeGreaterThan(0);
    } else {
      expect(verdict.reason.length).toBeGreaterThan(0);
      if (nearestSize !== null) expect(autoPlace(site,nearestSize).verdict.fits).toBe(true);
    }
    expect(evaluateFit(site,{...pose,x:5000},footprint(800)).fits).toBe(false);
    table.push({name,lot:site.data.lot.area,fits:verdict.fits,nearestSize,frontYard:verdict.frontYard,
      side:verdict.clearances.side?.toFixed(1),rear:verdict.clearances.rear?.toFixed(1),
      house:verdict.clearances.house?.toFixed(1),yard:verdict.yardLeft});
  }
  console.table(table);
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
  expect(autoPlace(site).verdict.fits).toBe(true);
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
