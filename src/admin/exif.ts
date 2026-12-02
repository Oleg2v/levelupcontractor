/**
 * The little the panel needs from a photo's EXIF: where it was taken (GPS) and when.
 * JPEG only (an iPhone hands Safari a JPEG; HEIC/PNG/WebP simply report nothing).
 *
 * On an iPhone the location survives only if it was left on when picking the photo
 * (Options → Location in the photo picker); otherwise Safari strips it, and the panel falls
 * back to the address search and the pin.
 */
export type PhotoMeta = { lat: number | null; lng: number | null; taken: string | null };

const NONE: PhotoMeta = { lat: null, lng: null, taken: null };

export async function readMeta(file: Blob): Promise<PhotoMeta> {
  try {
    // EXIF sits in the first APP1 segment: 256 KB is plenty
    const buf = await file.slice(0, 256 * 1024).arrayBuffer();
    return parseJpeg(new DataView(buf));
  } catch {
    return NONE;
  }
}

function parseJpeg(v: DataView): PhotoMeta {
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return NONE;
  let p = 2;
  while (p + 4 <= v.byteLength) {
    const marker = v.getUint16(p);
    if ((marker & 0xff00) !== 0xff00) return NONE;
    const len = v.getUint16(p + 2);
    if (marker === 0xffe1 && p + 10 <= v.byteLength && v.getUint32(p + 4) === 0x45786966 /* Exif */) {
      return parseTiff(v, p + 10);
    }
    if (marker === 0xffda) return NONE; // image data: no EXIF before it
    p += 2 + len;
  }
  return NONE;
}

function parseTiff(v: DataView, t: number): PhotoMeta {
  const le = v.getUint16(t) === 0x4949;
  const u16 = (o: number) => v.getUint16(t + o, le);
  const u32 = (o: number) => v.getUint32(t + o, le);
  const inside = (o: number, n: number) => t + o >= 0 && t + o + n <= v.byteLength;

  /** tag → [type, count, value offset (relative to TIFF start) or inline offset] */
  function ifd(off: number): Map<number, [number, number, number]> {
    const out = new Map<number, [number, number, number]>();
    if (!inside(off, 2)) return out;
    const n = u16(off);
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12;
      if (!inside(e, 12)) break;
      const type = u16(e + 2);
      const count = u32(e + 4);
      const size = ([0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][type] || 1) * count;
      out.set(u16(e), [type, count, size > 4 ? u32(e + 8) : e + 8]);
    }
    return out;
  }
  const rational = (o: number) => {
    if (!inside(o, 8)) return NaN;
    const d = u32(o + 4);
    return d ? u32(o) / d : NaN;
  };
  const ascii = (o: number, n: number) => {
    let s = '';
    for (let i = 0; i < n && inside(o + i, 1); i++) {
      const c = v.getUint8(t + o + i);
      if (!c) break;
      s += String.fromCharCode(c);
    }
    return s;
  };

  const ifd0 = ifd(u32(4));
  const out: PhotoMeta = { lat: null, lng: null, taken: null };

  const gpsPtr = ifd0.get(0x8825);
  if (gpsPtr) {
    const g = ifd(readLong(gpsPtr));
    const lat = dms(g.get(0x0002));
    const lng = dms(g.get(0x0004));
    const latRef = g.get(0x0001) ? ascii(g.get(0x0001)![2], 2) : 'N';
    const lngRef = g.get(0x0003) ? ascii(g.get(0x0003)![2], 2) : 'E';
    if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
      out.lat = latRef === 'S' ? -lat : lat;
      out.lng = lngRef === 'W' ? -lng : lng;
    }
  }
  const exifPtr = ifd0.get(0x8769);
  if (exifPtr) {
    const e = ifd(readLong(exifPtr));
    const d = e.get(0x9003) || e.get(0x9004);
    if (d) {
      const m = ascii(d[2], 19).match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/);
      if (m) out.taken = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
    }
  }
  return out;

  // a LONG tag's value sits inline (offset of the value field)
  function readLong(tag: [number, number, number]) {
    return u32(tag[2]);
  }
  function dms(tag?: [number, number, number]) {
    if (!tag || tag[0] !== 5 || tag[1] < 3) return NaN;
    return rational(tag[2]) + rational(tag[2] + 8) / 60 + rational(tag[2] + 16) / 3600;
  }
}
