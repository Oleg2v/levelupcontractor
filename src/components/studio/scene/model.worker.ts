import { assembleModel, type ModelInput, type PackedModel } from './model-data';
import { modelTiles } from './materials';
import { paintTile, type TexName } from './textures';

export interface ModelResponse { model: PackedModel; tiles: [TexName, ImageData][] }
const sent = new Set<TexName>();

self.onmessage = ({ data }: MessageEvent<ModelInput>) => {
  const model = assembleModel(data);
  const tiles: ModelResponse['tiles'] = [];
  const transfers: Transferable[] = [];
  for (const p of model.parts) transfers.push(p.pos.buffer, p.nor.buffer, p.uv.buffer, p.idx.buffer);
  for (const name of modelTiles(data.design, model.parts)) {
    if (sent.has(name)) continue;
    const tile = paintTile(name);
    if (tile) { tiles.push([name, tile]); transfers.push(tile.data.buffer); }
    sent.add(name);
  }
  self.postMessage({ model, tiles } satisfies ModelResponse, { transfer: transfers });
};
