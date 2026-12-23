import { ticksPerBar } from '../context';
import { midiToName } from '../pitch';
import { createSeedStreams } from '../seedStreams';
import type { MeterSpec, ScaleId } from '../types';
import { generateProgression, getHarmonicProfile } from './progression';
import { getScaleDefinition } from './scales';
import type { HarmonicContext } from './types';
import { voiceProgression } from './voicing';

export interface HarmonicContextOptions {
  cycleBars?: 1 | 2 | 4 | 8;
  harmonicRhythm?: number;
  meter?: MeterSpec;
  tonicMidi?: number;
  scaleId?: ScaleId;
}

/**
 * Creates the shared single-source-of-truth HarmonicContext for a composition
 * using the isolated `harmony` seed stream from Phase 1.
 */
export function createHarmonicContext(
  genreId: string,
  seed: string,
  opts?: HarmonicContextOptions
): HarmonicContext {
  const profile = getHarmonicProfile(genreId);
  const streams = createSeedStreams(seed);
  const rng = streams.harmony;

  const meter: MeterSpec = opts?.meter ?? { beatsPerBar: 4, beatUnit: 4 };
  const barTicks = ticksPerBar(meter);

  const scaleId = opts?.scaleId ?? rng.pick(profile.permittedScales);
  const scale = getScaleDefinition(scaleId);
  const tonicMidi = opts?.tonicMidi ?? rng.int(profile.tonicRange[0], profile.tonicRange[1]);
  const cycleBars = opts?.cycleBars ?? rng.pick(profile.cycleBarsOptions);
  const harmonicRhythm = opts?.harmonicRhythm ?? rng.pick(profile.harmonicRhythmOptions);

  const progression = generateProgression(
    profile,
    tonicMidi,
    scale,
    rng,
    barTicks,
    cycleBars,
    harmonicRhythm
  );
  const voicings = voiceProgression(progression, profile.chordRegister, profile.articulation);

  return {
    tonicMidi,
    tonicName: midiToName(tonicMidi),
    scale,
    mode: scale.id,
    tuning: '12tet',
    harmonicRhythm,
    cycleBars,
    behaviour: profile.behaviour,
    progression,
    voicings,
  };
}

/** Looks up the active chord at any tick position (wrapping across the harmonic cycle). */
export function getActiveChordAtTick(context: HarmonicContext, tick: number, barTicks = 384) {
  const cycleTicks = context.cycleBars * barTicks;
  const localTick = ((tick % cycleTicks) + cycleTicks) % cycleTicks;
  for (let i = 0; i < context.progression.length; i++) {
    const ch = context.progression[i];
    if (localTick >= ch.startTick && localTick < ch.startTick + ch.durationTicks) {
      return { chord: ch, voicing: context.voicings[i], index: i };
    }
  }
  return {
    chord: context.progression[0],
    voicing: context.voicings[0],
    index: 0,
  };
}
