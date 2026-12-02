/**
 * A picked photo → what the panel uploads: a full image (long edge 2400 px) and a thumbnail
 * (720 px), both JPEG, drawn upright (the browser applies the EXIF orientation when it decodes).
 * Phones shoot 12–48 MP: sending them as they are would be slow on a site and pointless on the
 * site's pages, which never show a photo wider than this.
 */
export type Prepared = { full: Blob; thumb: Blob; w: number; h: number; preview: string };

const FULL = 2400;
const THUMB = 720;

async function decode(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('This photo could not be opened. Try a JPEG.');
  }
  return img;
}

function draw(img: HTMLImageElement, edge: number, q: number): Promise<{ blob: Blob; w: number; h: number }> {
  const s = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * s));
  const h = Math.max(1, Math.round(img.naturalHeight * s));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('This browser cannot resize photos.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    c.toBlob((b) => {
      // free the canvas memory at once (iOS keeps a tight budget)
      c.width = c.height = 0;
      if (b) resolve({ blob: b, w, h });
      else reject(new Error('This photo could not be resized.'));
    }, 'image/jpeg', q),
  );
}

export async function prepare(file: Blob): Promise<Prepared> {
  const img = await decode(file);
  try {
    const full = await draw(img, FULL, 0.84);
    const thumb = await draw(img, THUMB, 0.8);
    return { full: full.blob, thumb: thumb.blob, w: full.w, h: full.h, preview: URL.createObjectURL(thumb.blob) };
  } finally {
    URL.revokeObjectURL(img.src);
  }
}
