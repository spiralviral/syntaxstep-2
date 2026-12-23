import { ticksPerBar } from '../context';
import { createSeedStreams } from '../seedStreams';
import type { MeterSpec } from '../types';
import { developPhrase } from './phrases';
import { getGrooveGrammar } from './profiles';
import type { GrooveBlueprint } from './types';

export * from './types';
export * from './profiles';
export * from './anchors';
export * from './subdivisions';
export * from './ghosts';
export * from './interlock';
export * from './timing';
export * from './velocity';
export * from './phrases';
export * from './compiler';
export * from './validate';

export interface GrooveGenerationOptions {
  barsPerPhrase?: 2 | 4 | 8;
  meter?: MeterSpec;
}

/**
 * Generates a complete, deterministic Phase 2 GrooveBlueprint across all six
 * groove stages using isolated seed streams (`groove`, `bass`, `fills`).
 */
export function generateGrooveBlueprint(
  genreId: string,
  seed: string,
  opts?: GrooveGenerationOptions
): GrooveBlueprint {
  const grammar = getGrooveGrammar(genreId);
  const barsPerPhrase: 2 | 4 | 8 = opts?.barsPerPhrase ?? 8;
  const meter: MeterSpec = opts?.meter ?? { beatsPerBar: 4, beatUnit: 4 };
  const barTicks = ticksPerBar(meter);
  const streams = createSeedStreams(seed);

  const { roles, variations } = developPhrase(grammar, streams, barTicks, barsPerPhrase);

  return {
    schemaVersion: 1,
    profileId: grammar.profileId,
    seed: streams.masterSeed,
    barsPerPhrase,
    meter,
    roles,
    timing: {
      ...grammar.timing,
      laneFeel: { ...grammar.timing.laneFeel },
      laneBiasTicks: { ...grammar.timing.laneBiasTicks },
    },
    variations,
  };
}
