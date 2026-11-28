/**
 * Verified company facts (supplied by the user and/or published on levelupcontractor.com).
 * Nothing in this file may be invented. Verbatim client copy lives in content.ts.
 */
export const company = {
  legalName: 'Level Up Contractor Inc.',
  shortName: 'Level Up Contractor',
  owner: 'Ray Kalini',
  ownerTitle: 'CEO & Founder',
  since: 2011,
  license: 'CSLB #1053375',
  licenseNumber: '1053375',
  licenseClass: 'B — General Building',
  bonded: true,
  insured: true,
  familyOwned: true,
  yelpRating: '4.9',
  phone: '(855) 665-0708',
  phoneHref: 'tel:+18556650708',
  email: 'info@levelupcontractor.com',
  address: {
    street: '6700 Fallbrook Ave #224B',
    city: 'West Hills',
    region: 'CA',
    postalCode: '91307',
    country: 'US',
  },
  geo: { lat: 34.1934, lng: -118.6236 }, // 6700 Fallbrook Ave, West Hills (approximate)
  liveSite: 'https://levelupcontractor.com',
} as const;

export const nav = [
  { href: '#services', label: 'Services' },
  { href: '#design-your-adu', label: 'Design your ADU' },
  { href: '#work', label: 'Our work' },
  { href: '#process', label: 'Process' },
  { href: '#ray', label: 'About' },
  { href: '#contact', label: 'Contact' },
] as const;

/**
 * Areas served. Coordinates are approximate neighborhood centers (for map pins only).
 */
export const areas = [
  { name: 'West Hills', lat: 34.1973, lng: -118.6443, home: true },
  { name: 'Sherman Oaks', lat: 34.1511, lng: -118.4492 },
  { name: 'Calabasas', lat: 34.1367, lng: -118.6615 },
  { name: 'Encino', lat: 34.1592, lng: -118.5012 },
  { name: 'Pasadena', lat: 34.1478, lng: -118.1445 },
  { name: 'Malibu', lat: 34.0259, lng: -118.7798 },
  { name: 'Burbank', lat: 34.1808, lng: -118.309 },
  { name: 'Glendale', lat: 34.1425, lng: -118.2551 },
  { name: 'Thousand Oaks', lat: 34.1706, lng: -118.8376 },
  { name: 'Santa Clarita', lat: 34.3917, lng: -118.5426 },
] as const;

/**
 * ADU pricing — published on their site (cost-estimate-adu). The configurator is
 * calibrated so its minimum and maximum equal these ranges exactly.
 */
export const aduTypes = {
  garage: { label: 'Garage conversion', sqft: [400, 600], price: [150_000, 250_000], months: [3, 5] },
  detached: { label: 'Detached ADU', sqft: [600, 1000], price: [250_000, 450_000], months: [6, 9] },
  jadu: { label: 'JADU', sqft: [200, 500], price: [100_000, 180_000], months: [2, 4] },
} as const;
