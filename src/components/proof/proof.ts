/**
 * The credentials the proof sheet shows (design spec 3.1 "04 Credentials", 3.6 "01 Credentials"):
 * one list for About and Contact. Labels are the homepage's fact labels and their footer label
 * "Yelp"; values only from site.ts and content.ts (spec 1.2). The heading is their footer phrase
 * (site-chrome.json, footer blurb, sentence 3), a heading, so no period is added.
 */
import { company } from '../../data/site';
import { links } from '../../data/content';
import { CSLB_RECORD } from '../cover/cover';
import type { ImageMetadata } from 'astro';
import yardSign from '../../assets/photos/redacted/2501-room-addition-gallery-20.jpg';

/** A row of the sheet. */
export interface ProofRow {
  /** .label text: 'Ownership', 'License' */
  label: string;
  /** The value as shown */
  value: string;
  /** The value links to this record (external links open in a new tab) */
  href?: string;
  /** A record the visitor can check: the Verify tag and its screen-reader text */
  verify?: 'cslb' | 'yelp';
  /** Five stars after the value (decorative; the value says the rating) */
  stars?: boolean;
  /** A separate text link after the value */
  link?: { href: string; label: string };
}

/** ProofSheet.astro's props (spec 2.1: {title, rows, photo}, plus the heading's id). */
export interface ProofSheetProps {
  /** Their heading (an H2) */
  title: string;
  rows: ProofRow[];
  /** The photo beside the rows: a 3:4 frame; `fp` its focal point (object-position) */
  photo: { src: ImageMetadata; alt: string; cropW: number; fp?: string };
  /** The H2's id: `<chapter id>-title` (the contents land on it) */
  headingId: string;
}

const { street, city, region, postalCode } = company.address;

/** Their footer phrase (site-chrome.json footer blurb s3). */
export const credentialsTitle = 'Family-owned, licensed, bonded, and insured';

export const credentialRows: ProofRow[] = [
  { label: 'Ownership', value: 'Family-owned' },
  { label: 'License', value: `${company.license} · ${company.licenseClass}`, href: CSLB_RECORD, verify: 'cslb' },
  { label: 'Insurance', value: 'Bonded & insured' },
  { label: 'In construction', value: `Since ${company.since}` },
  { label: 'Office', value: `${street},\n${city}, ${region} ${postalCode}`, link: { href: links.maps, label: 'Open in Google Maps' } },
  { label: 'Yelp', value: company.yelpRating, href: links.yelp, verify: 'yelp', stars: true },
];

/** m2501, redacted (house number blurred; spec 1.14): their yard sign on a finished job. A 3:4
 *  frame on the 2000 × 1500 file shows 1125 × 1500 (fp 40 % 55 %, spec 3.1). */
export const yardSignPhoto: ProofSheetProps['photo'] = {
  src: yardSign,
  alt: 'A Level Up Contractor yard sign on the front lawn of a white stucco house with a red tile roof and an arched window',
  cropW: 1125,
  fp: '40% 55%',
};
