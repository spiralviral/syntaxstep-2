import type { SeededRNG } from '../../utils/prng';
import type { InstrumentFamily } from '../instruments/catalog';

export interface SampleAsset {
  id: string;
  label: string;
  family: InstrumentFamily;
  /** Relative local asset path (offline bundled — zero external CDN dependency). */
  localPath: string;
  license: string;
  attribution: string;
  chokeGroup?: 'hats' | 'crash';
  velocityRange: [number, number];
  gainDb: number;
  tuneSemitones: number;
  roundRobinGroup: string;
}

/**
 * Compact curated local sample metadata registry with explicit licensing records,
 * velocity layers, round-robin grouping, and hat choke groups.
 */
export const LOCAL_SAMPLE_BANK: SampleAsset[] = [
  {
    id: 'kick-punch-01',
    label: 'Tight Punch Kick A',
    family: 'kick',
    localPath: '/samples/kick-punch-01.wav',
    license: 'SYNTAXSTEP-Original-CC0',
    attribution: 'Procedural offline studio synthesis',
    velocityRange: [0.0, 1.0],
    gainDb: 0,
    tuneSemitones: 0,
    roundRobinGroup: 'kick-punch',
  },
  {
    id: 'kick-punch-02',
    label: 'Tight Punch Kick B',
    family: 'kick',
    localPath: '/samples/kick-punch-02.wav',
    license: 'SYNTAXSTEP-Original-CC0',
    attribution: 'Procedural offline studio synthesis',
    velocityRange: [0.0, 1.0],
    gainDb: -0.3,
    tuneSemitones: 0,
    roundRobinGroup: 'kick-punch',
  },
  {
    id: 'snare-tight-01',
    label: 'Tight Snare A',
    family: 'snare',
    localPath: '/samples/snare-tight-01.wav',
    license: 'SYNTAXSTEP-Original-CC0',
    attribution: 'Procedural offline studio synthesis',
    velocityRange: [0.55, 1.0],
    gainDb: 0,
    tuneSemitones: 0,
    roundRobinGroup: 'snare-tight',
  },
  {
    id: 'snare-ghost-01',
    label: 'Soft Snare Ghost',
    family: 'snare',
    localPath: '/samples/snare-ghost-01.wav',
    license: 'SYNTAXSTEP-Original-CC0',
    attribution: 'Procedural offline studio synthesis',
    velocityRange: [0.0, 0.55],
    gainDb: -3.0,
    tuneSemitones: 0,
    roundRobinGroup: 'snare-ghost',
  },
  {
    id: 'hat-closed-01',
    label: 'Closed Hat A',
    family: 'hat',
    localPath: '/samples/hat-closed-01.wav',
    license: 'SYNTAXSTEP-Original-CC0',
    attribution: 'Procedural offline studio synthesis',
    chokeGroup: 'hats',
    velocityRange: [0.0, 1.0],
    gainDb: -1.5,
    tuneSemitones: 0,
    roundRobinGroup: 'hat-closed',
  },
  {
    id: 'hat-closed-02',
    label: 'Closed Hat B',
    family: 'hat',
    localPath: '/samples/hat-closed-02.wav',
    license: 'SYNTAXSTEP-Original-CC0',
    attribution: 'Procedural offline studio synthesis',
    chokeGroup: 'hats',
    velocityRange: [0.0, 1.0],
    gainDb: -1.8,
    tuneSemitones: 0,
    roundRobinGroup: 'hat-closed',
  },
  {
    id: 'hat-open-01',
    label: 'Open Hat A',
    family: 'hat',
    localPath: '/samples/hat-open-01.wav',
    license: 'SYNTAXSTEP-Original-CC0',
    attribution: 'Procedural offline studio synthesis',
    chokeGroup: 'hats',
    velocityRange: [0.0, 1.0],
    gainDb: -1.2,
    tuneSemitones: 0,
    roundRobinGroup: 'hat-open',
  },
];

/** Deterministically chooses a matching velocity layer and round-robin sample asset. */
export function selectSampleAsset(
  family: InstrumentFamily,
  velocity: number,
  rng: SeededRNG,
  roundRobinCounter?: number
): SampleAsset | undefined {
  const candidates = LOCAL_SAMPLE_BANK.filter(
    (s) => s.family === family && velocity >= s.velocityRange[0] && velocity <= s.velocityRange[1]
  );
  if (candidates.length === 0) return LOCAL_SAMPLE_BANK.find((s) => s.family === family);
  if (roundRobinCounter !== undefined) {
    return candidates[roundRobinCounter % candidates.length];
  }
  return rng.pick(candidates);
}
