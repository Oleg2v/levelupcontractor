import { expect, test } from 'playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rankMatch, statePlane, PARCEL_FIELDS } from '../src/components/lot/county';
import { manualLot, normalizeLot, permitAuthority, type Feature, type LotData, type Ring } from '../src/components/lot/data';

const fixtures = fileURLToPath(new URL('../3d/lot/fixtures/', import.meta.url));
for (const name of fs.readdirSync(fixtures).filter(f => f.endsWith('.json'))) {
  test('County geometry round trip: ' + name, () => {
    const d: LotData = JSON.parse(fs.readFileSync(path.join(fixtures, name), 'utf8'));
    const x = 6380000, y = 1900000, elev = 600;
    const absolute = (ring: Ring): Ring => ring.map(p => [p[0] + x, p[1] + y]);
    const source = (ring: Ring, attributes: Feature['attributes']): Feature => ({ attributes, geometry: { rings: [absolute(ring)] } });
    const parcel = source(d.lot.rings[0], { AIN: '1', TaxRateCity: d.lot.jurisdiction, CENTER_X: x, CENTER_Y: y, CENTER_LAT: 34.2, CENTER_LON: -118.5 });
    const lots = d.neighbors.map((ring, i) => source(ring, { AIN: String(i + 2) }));
    const buildings = d.buildings.map(b => source(b.ring, { HEIGHT: b.height, ELEV: b.ground != null && b.height != null ? elev + b.height + b.ground : null }));
    const res = normalizeLot(parcel, [parcel, ...lots], buildings, [], '2026-11-12');
    expect(res.lot.rings).toEqual(d.lot.rings);
    expect(res.lot.area).toBe(d.lot.area);
    expect(res.neighbors).toEqual(d.neighbors);
    expect(res.buildings).toEqual(d.buildings);
    expect(res.lot.jurisdiction).toBe(d.lot.jurisdiction);
    expect(res.neighborAins).toHaveLength(res.neighbors.length);
    expect(res.location).toEqual({ lat: 34.2, lon: -118.5 });
  });
}

test('address ranking respects the score floor and point precision', () => {
  const candidate = (type: string, score: number) => ({ attributes: { Addr_type: type }, score, address: '1234567890 Parcel', location: { x: -118.5, y: 34.2 } });
  expect(rankMatch([candidate('StreetAddress', 100), candidate('PointAddress', 97)])?.type).toBe('PointAddress');
  expect(rankMatch([candidate('StreetAddress', 100), candidate('PointAddress', 96), candidate('Parcel', 98)])?.ain).toBe('1234567890');
  expect(rankMatch([candidate('StreetAddress', 84), candidate('StreetName', 100)])).toBeNull();
  expect(rankMatch([])).toBeNull();
});

test('US survey-foot projection at zone V false origin', () => {
  const { x, y } = statePlane(33.5, -118);
  expect(x).toBeCloseTo(6561666.666667, 3);
  expect(y).toBeCloseTo(1640416.666667, 3);
});

test('only the whitelisted parcel fields are requested', () => {
  expect(PARCEL_FIELDS.split(',')).toEqual('AIN SitusFullAddress UseType UseDescription TaxRateCity SQFTmain1 YearBuilt1 Units1 Bedrooms1 Bathrooms1 CENTER_LAT CENTER_LON CENTER_X CENTER_Y'.split(' '));
});

test('manual study holds the entered footprint and omits County identity', () => {
  const lot = manualLot(50, 130, 1200);
  const [a, b, c] = lot.buildings[0].ring;
  expect((b[1] - a[1]) * (c[0] - b[0])).toBeCloseTo(1200);
  expect(lot.lot.area).toBe(6500);
  expect(lot.manual).toBe(true);
  expect(lot.ain).toBeUndefined();
  expect(() => manualLot(20, 30, 601)).toThrow();
  expect(permitAuthority('LOS ANGELES')).toBe('LADBS');
  expect(permitAuthority('BURBANK')).toBe('City of Burbank');
  expect(permitAuthority('UNINCORPORATED')).toBe('Los Angeles County');
  expect(permitAuthority('')).toBe('Confirm on site');
});

test('when CAMS fails, assessor suggestions preserve the full typed street, city and ZIP', async () => {
  const { suggest, geocode } = await import('../src/components/lot/county');
  const original = globalThis.fetch;
  let queries = 0;
  globalThis.fetch = async url => {
    const u = new URL(String(url));
    if (u.host === 'geocode.gis.lacounty.gov') return new Response(null, { status: 403 });
    queries++;
    expect(u.searchParams.get('where')).toMatch(/^SitusAddress LIKE '100 MOD(?:EL)?%'$/);
    expect(u.searchParams.get('returnGeometry')).toBe('false');
    return Response.json({ features: [{ attributes: { AIN: '1234567890', SitusFullAddress: '100 MODEL AVE BURBANK CA 91502', CENTER_LAT: 34.2, CENTER_LON: -118.4, CENTER_X: 6300000, CENTER_Y: 1800000 } }] });
  };
  try {
    const [option] = await suggest('100 Model Avenue, Burbank');
    expect(option.text).toEqual('100 MODEL AVE BURBANK CA 91502');
    expect((await geocode(option.text, option.magicKey))?.ain).toBe('1234567890');
    await suggest('100 Model Avenue, Burbank');
    expect(queries).toBe(1);
    expect(await suggest('100 Model Avenue, Oak Park')).toEqual([]);
    expect(await geocode('100 Model Avenue Burbank CA 91377')).toBeNull();
    expect(await geocode('100 Model Avenue Burbank CA 91502')).toMatchObject({ ain: '1234567890', type: 'Parcel' });
    expect(await geocode('100 Mod')).toBeNull();
  } finally {
    globalThis.fetch = original;
  }
});

test('multipart structures retain courtyard boundaries on the correct exterior', () => {
  const ring = (a: number, b: number, c: number, d: number): Ring => [[a,b],[a,d],[c,d],[c,b],[a,b]];
  const lot: Feature = { attributes: { AIN: '1234567890', CENTER_X: 0, CENTER_Y: 0 }, geometry: { rings: [ring(-50,-50,50,50)] } };
  const outer = ring(-20,-15,0,15), detached = ring(10,0,20,10), court = ring(-15,-5,-5,5).reverse();
  const result = normalizeLot(lot, [], [{ attributes: { HEIGHT: 16, ELEV: 420 }, geometry: { rings: [detached, outer, court] } }], []);
  expect(result.buildings).toHaveLength(2);
  expect(result.buildings[0].holes).toBeUndefined();
  expect(result.buildings[1].holes).toEqual([court]);
});
