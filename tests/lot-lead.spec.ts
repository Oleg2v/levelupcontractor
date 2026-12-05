import { expect, test } from 'playwright/test';
import { buildLotLead, studioUrl } from '../src/components/lot/lead';
import { manualLot } from '../src/components/lot/data';
import { decode } from '../src/components/studio/codec';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XrN0AAAAASUVORK5CYII=';
const data = {...manualLot(50, 130, 1200), address:'Example address', ain:'example-ain'};
const plan = {type:'detached' as const, size:800,width:32,depth:25,stories:1 as const,beds:1,
  pose:{x:4,y:9,rotation:15},fit:{fits:true,clearances:{side:4,rear:8,house:12}}};
test('the consultation preserves the exact drawing and owns a copy of its measurements', () => {
  const lead = buildLotLead(data,plan,png);
  expect(lead).toMatchObject({address:data.address,ain:data.ain,lotArea:6500,snapshot:png,
    adu:{width:32,depth:25,position:{x:4,y:9},rotation:15},fits:true,clearances:plan.fit.clearances});
  expect(lead.clearances).not.toBe(plan.fit.clearances);
  expect(() => buildLotLead(data,plan,'data:image/jpeg;base64,AAAA')).toThrow();
  expect(() => buildLotLead(data,plan,'data:image/png;base64,iVBORw0KGgo'+'A'.repeat(280000))).toThrow();
});
test('only Studio design choices enter the destination URL', () => {
  const url = new URL(studioUrl({...plan,type:'conversion',size:480}), 'https://example.test');
  expect(decode(url.search).state).toMatchObject({type:'conversion',sqft:480,beds:1});
  expect(url.href).not.toContain(data.ain);
  expect([...url.searchParams.keys()]).toEqual(expect.arrayContaining(['t','a']));
});
test('an unplaced detached design carries the lot study without invented coordinates', () => {
  const fit={fits:false,clearances:{side:null,rear:null,house:null}};
  const lead=buildLotLead(data,{...plan,pose:null,fit},png);
  expect(lead).toMatchObject({snapshot:png,fits:false,clearances:fit.clearances,
    adu:{type:'detached',sqft:800,position:null,rotation:null}});
});
