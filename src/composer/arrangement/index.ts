import { ticksPerBar } from '../context';
import { generatePitchedComposition, type PitchedCompositionBundle } from '../pitchedPlan';
import { buildDefaultPartRouting } from '../routing';
import { createSeedStreams } from '../seedStreams';
import type { MeterSpec } from '../types';
import { generateArrangementAutomation } from './automation';
import { compileArrangementTimeline } from './compiler';
import { selectArrangementForm } from './forms';
import { buildSongSections } from './structure';
import { generateTransitions } from './transitions';
import type {
  ArrangementPlan,
  ArrangementPlaybackMode,
  CompiledArrangementTimeline,
  CompositionLengthMode,
} from './types';

export * from './types';
export * from './forms';
export * from './energy';
export * from './development';
export * from './clips';
export * from './transitions';
export * from './automation';
export * from './structure';
export * from './compiler';
export * from './validate';

export interface ArrangementGenerationOptions {
  lengthMode?: CompositionLengthMode;
  playbackMode?: ArrangementPlaybackMode;
  meter?: MeterSpec;
  motifId?: string;
  /** Optional fixed BPM; omitted preserves deterministic genre-specific seed tempo. */
  bpm?: number;
}

export interface FullSongBundle {
  composition: PitchedCompositionBundle;
  arrangement: ArrangementPlan;
  timeline: CompiledArrangementTimeline;
}

/** Generates a deterministic finite ArrangementPlan for a genre and seed. */
export function generateArrangementPlan(
  genreId: string,
  seed: string,
  opts?: ArrangementGenerationOptions
): ArrangementPlan {
  const streams = createSeedStreams(seed);
  const meter: MeterSpec = opts?.meter ?? { beatsPerBar: 4, beatUnit: 4 };
  const barTicks = ticksPerBar(meter);
  const lengthMode: CompositionLengthMode = opts?.lengthMode ?? 'standard';
  const playbackMode: ArrangementPlaybackMode = opts?.playbackMode ?? 'one-shot';

  const form = selectArrangementForm(genreId, streams.arrangement, lengthMode);
  const routing = buildDefaultPartRouting(genreId);
  const sections = buildSongSections(form, routing, opts?.motifId ?? 'motif-lead-a', streams.arrangement);
  const totalBars = sections.reduce((sum, s) => sum + s.bars, 0);
  const transitions = generateTransitions(sections, barTicks, streams.fills);
  const automation = generateArrangementAutomation(sections, barTicks);

  return {
    schemaVersion: 1,
    genreId,
    seed: streams.masterSeed,
    lengthMode,
    totalBars,
    meter,
    sections,
    transitions,
    automation,
    playback: { mode: playbackMode },
  };
}

/**
 * End-to-end Phases 1–4 composition pipeline: builds groove, harmony, melody,
 * bass, arp, full song arrangement, and the precompiled deterministic timeline.
 */
export function generateFullSong(
  genreId: string,
  seed: string,
  opts?: ArrangementGenerationOptions
): FullSongBundle {
  const meter: MeterSpec = opts?.meter ?? { beatsPerBar: 4, beatUnit: 4 };
  const composition = generatePitchedComposition(genreId, seed, { totalBars: 8, meter, bpm: opts?.bpm });
  const arrangement = generateArrangementPlan(genreId, seed, {
    ...opts,
    meter,
    motifId: composition.motif.id,
  });
  const timeline = compileArrangementTimeline(arrangement, composition);
  return { composition, arrangement, timeline };
}
