import { SeededRNG } from '../utils/prng';

export const SEED_STREAM_LABELS = [
  'identity',
  'harmony',
  'groove',
  'bass',
  'melody',
  'arrangement',
  'sound',
  'fills',
] as const;

export type SeedStreamLabel = (typeof SEED_STREAM_LABELS)[number];

export interface SeedStreams {
  readonly masterSeed: string;
  readonly identity: SeededRNG;
  readonly harmony: SeededRNG;
  readonly groove: SeededRNG;
  readonly bass: SeededRNG;
  readonly melody: SeededRNG;
  readonly arrangement: SeededRNG;
  readonly sound: SeededRNG;
  readonly fills: SeededRNG;
  fork(stream: SeedStreamLabel, subLabel: string): SeededRNG;
}

/**
 * Derives eight isolated deterministic RNG streams from one master seed.
 * Consuming values from one stream (e.g. `melody`) never perturbs any other
 * stream (e.g. `groove`, `harmony`, or `bass`).
 */
export function createSeedStreams(masterSeed: string): SeedStreams {
  const normalized = masterSeed.trim() || 'syntaxstep';
  const root = new SeededRNG(normalized);

  const identity = root.fork('composer:identity');
  const harmony = root.fork('composer:harmony');
  const groove = root.fork('composer:groove');
  const bass = root.fork('composer:bass');
  const melody = root.fork('composer:melody');
  const arrangement = root.fork('composer:arrangement');
  const sound = root.fork('composer:sound');
  const fills = root.fork('composer:fills');

  return {
    masterSeed: normalized,
    identity,
    harmony,
    groove,
    bass,
    melody,
    arrangement,
    sound,
    fills,
    fork(stream: SeedStreamLabel, subLabel: string): SeededRNG {
      return new SeededRNG(`${normalized}:composer:${stream}:${subLabel}`);
    },
  };
}
