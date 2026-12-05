/** Search candidate footprints off the UI thread so large blocks never stall orbit or drag. */
import { prepareSite, autoPlace, type Site } from './fit';
import type { LotData } from './data';
let site: Site;
self.onmessage = ({data}: MessageEvent<{lot?: LotData; id: number; size: number; stories: 1|2; beds: number}>) => {
  if (data.lot) site = prepareSite(data.lot);
  self.postMessage({ id: data.id, result: autoPlace(site, data.size, data.stories, data.beds) });
};
