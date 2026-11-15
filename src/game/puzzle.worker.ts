import { dailySeed, generate } from '../engine/generator';
import type { LoadRequest, LoadResponse } from './loader';

self.onmessage = ({ data }: MessageEvent<LoadRequest>) => {
  let response: LoadResponse;
  try {
    response = { id: data.id, puzzle: generate(data.tier, dailySeed(data.date, data.tier)) };
  } catch (e) {
    response = { id: data.id, error: e instanceof Error ? e.message : String(e) };
  }
  self.postMessage(response);
};
