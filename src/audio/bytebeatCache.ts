import { buildBytebeatBuffer } from './dsp';

export function getCachedBytebeatBuffer(
  context: BaseAudioContext | null,
  seed: string,
  formula: number,
  clockHz: number,
  bits: number,
  cache: Map<string, AudioBuffer>
): AudioBuffer | null {
  if (!context) return null;
  const key = `${formula}:${clockHz}:${bits}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const buffer = buildBytebeatBuffer(context, seed, formula, clockHz, bits);
  if (cache.size > 16) cache.clear();
  cache.set(key, buffer);
  return buffer;
}
