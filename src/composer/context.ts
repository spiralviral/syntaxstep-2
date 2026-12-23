import type {
  CompositionConstraints,
  CompositionProfile,
  KeySpec,
  MeterSpec,
  MusicalContext,
  ScaleId,
} from './types';
import { PPQ } from './types';
import { createSeedStreams, type SeedStreams } from './seedStreams';

export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export const SCALE_INTERVALS: Record<ScaleId, readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  'harmonic-minor': [0, 2, 3, 5, 7, 8, 11],
  'minor-pentatonic': [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
};

export const DEFAULT_METER: MeterSpec = { beatsPerBar: 4, beatUnit: 4 };

export function ticksPerBeat(meter: MeterSpec = DEFAULT_METER): number {
  return Math.round(PPQ * (4 / meter.beatUnit));
}

export function ticksPerBar(meter: MeterSpec = DEFAULT_METER): number {
  return ticksPerBeat(meter) * meter.beatsPerBar;
}

/** 16th-note grid resolution in ticks (24 ticks at 96 PPQ). */
export function ticksPerStep(): number {
  return PPQ / 4;
}

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function hzToMidi(hz: number): number {
  return Math.round(69 + 12 * Math.log2(Math.max(1, hz) / 440));
}

export function midiToName(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

export function isPitchInScale(pitchMidi: number, key: KeySpec): boolean {
  const intervals = SCALE_INTERVALS[key.scale] ?? SCALE_INTERVALS.minor;
  const pc = (((Math.round(pitchMidi) - key.tonicMidi) % 12) + 12) % 12;
  return intervals.includes(pc);
}

export function scalePitchMidi(key: KeySpec, degree: number, octaveOffset = 0): number {
  const intervals = SCALE_INTERVALS[key.scale] ?? SCALE_INTERVALS.minor;
  const len = intervals.length;
  const oct = Math.floor(degree / len) + octaveOffset;
  const deg = ((degree % len) + len) % len;
  return key.tonicMidi + oct * 12 + intervals[deg];
}

export function quantizeToScale(pitchMidi: number, key: KeySpec): number {
  if (isPitchInScale(pitchMidi, key)) return Math.round(pitchMidi);
  const rounded = Math.round(pitchMidi);
  for (let delta = 1; delta <= 6; delta++) {
    if (isPitchInScale(rounded + delta, key)) return rounded + delta;
    if (isPitchInScale(rounded - delta, key)) return rounded - delta;
  }
  return rounded;
}

export function createMusicalContext(
  profile: CompositionProfile,
  streams: SeedStreams | string,
  constraints: CompositionConstraints = {}
): MusicalContext {
  const s = typeof streams === 'string' ? createSeedStreams(streams) : streams;
  const meter: MeterSpec = constraints.meter ?? { ...DEFAULT_METER };

  const bpm = constraints.bpmLocked && constraints.lockedBpm !== undefined
    ? Math.max(40, Math.min(240, Math.round(constraints.lockedBpm)))
    : s.identity.int(profile.bpmRange[0], profile.bpmRange[1]);

  const swing = s.groove.int(profile.swingRange[0], profile.swingRange[1]);

  const kit = constraints.kitLocked && constraints.lockedKit
    ? constraints.lockedKit
    : s.sound.pick(profile.preferredKits);

  const scale = s.harmony.pick(profile.preferredScales);
  // Pick a musical tonic pitch class around C3..B3 (MIDI 48..59)
  const tonicMidi = 48 + s.harmony.int(0, 11);

  return {
    seed: s.masterSeed,
    genreId: profile.genreId,
    bpm,
    swing,
    kit,
    meter,
    key: { tonicMidi, scale },
    ppq: PPQ,
    ticksPerBeat: ticksPerBeat(meter),
    ticksPerBar: ticksPerBar(meter),
    ticksPerStep: ticksPerStep(),
  };
}
