/** The full studio's pure room and lot feasibility calculations, on a separate browser thread. */
import type { CheckRequest } from './option-checker';
import { collectFitEstimates } from './layout';
import { sb9Rules } from './sb9';
import { blocked } from './state';

self.onmessage = ({ data }: MessageEvent<CheckRequest>) => {
  const response = collectFitEstimates(() =>
    data.choices.map(({ key, value, checked }) => checked ? '' : blocked(key, value, data.state, sb9Rules)));
  self.postMessage(response);
};
