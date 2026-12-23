import type { SeededRNG } from '../../utils/prng';
import { getCompositionProfile } from '../profiles';
import {
  computeChordTension,
  getExtensionsForQuality,
  hasDiatonicChord,
  resolveChordQuality,
  romanNumeralFor,
} from './chords';
import { scaleDegreeToMidi } from './scales';
import type { HarmonicChordEvent, ProgressionProfile, ScaleDefinition } from './types';

export const BENCHMARK_HARMONIC_PROFILES: Record<string, ProgressionProfile> = {
  'hip-hop': {
    genreId: 'hip-hop',
    label: 'Hip-Hop',
    behaviour: 'modal-vamp',
    permittedScales: ['minor', 'dorian', 'minor-pentatonic', 'blues'],
    tonicRange: [50, 57],
    cycleBarsOptions: [2, 4],
    harmonicRhythmOptions: [0.5, 1],
    degreeWeights: [3.2, 0.8, 1.4, 2.2, 1.4, 2.1, 1.6],
    extensionPool: ['min7', 'min9', 'maj7', 'sus2'],
    pedalChance: 0.18,
    chordRegister: [50, 74],
    articulation: 'sustained',
    maxAvgVoiceMove: 5.5,
  },
  ukg: {
    genreId: 'ukg',
    label: 'UK Garage',
    behaviour: 'extended-loop',
    permittedScales: ['dorian', 'minor', 'minor-pentatonic'],
    tonicRange: [52, 59],
    cycleBarsOptions: [4, 8],
    harmonicRhythmOptions: [0.5, 1],
    degreeWeights: [3.0, 1.1, 1.6, 2.4, 1.5, 1.9, 2.1],
    extensionPool: ['min7', 'min9', 'maj7', 'sus4'],
    pedalChance: 0.08,
    chordRegister: [53, 77],
    articulation: 'stab',
    maxAvgVoiceMove: 5.0,
  },
  house: {
    genreId: 'house',
    label: 'House',
    behaviour: 'sparse-groove',
    permittedScales: ['dorian', 'minor', 'mixolydian', 'major'],
    tonicRange: [50, 58],
    cycleBarsOptions: [4, 8],
    harmonicRhythmOptions: [0.5, 1],
    degreeWeights: [3.4, 0.9, 1.2, 2.0, 1.6, 2.2, 2.0],
    extensionPool: ['min7', 'maj7', 'min9', 'sus2'],
    pedalChance: 0.22,
    chordRegister: [52, 76],
    articulation: 'stab',
    maxAvgVoiceMove: 4.8,
  },
  dnb: {
    genreId: 'dnb',
    label: 'Drum & Bass',
    behaviour: 'dark-modal',
    permittedScales: ['minor', 'phrygian', 'harmonic-minor'],
    tonicRange: [48, 55],
    cycleBarsOptions: [4, 8],
    harmonicRhythmOptions: [0.25, 0.5],
    degreeWeights: [3.8, 1.0, 1.1, 1.8, 1.4, 2.4, 1.6],
    extensionPool: ['min7', 'sus2', 'power', 'maj7'],
    pedalChance: 0.3,
    chordRegister: [48, 72],
    articulation: 'pad',
    maxAvgVoiceMove: 5.0,
  },
  psytrance: {
    genreId: 'psytrance',
    label: 'Psytrance',
    behaviour: 'pedal-tonic',
    permittedScales: ['phrygian', 'harmonic-minor', 'locrian'],
    tonicRange: [48, 55],
    cycleBarsOptions: [4, 8],
    harmonicRhythmOptions: [0.25, 0.5],
    degreeWeights: [6.0, 1.8, 0.5, 1.0, 0.9, 1.4, 1.1],
    extensionPool: ['power', 'sus2', 'min7'],
    pedalChance: 0.65,
    chordRegister: [50, 74],
    articulation: 'pluck',
    maxAvgVoiceMove: 5.0,
  },
};

export function getHarmonicProfile(genreId: string): ProgressionProfile {
  const direct = BENCHMARK_HARMONIC_PROFILES[genreId];
  if (direct) return direct;

  const comp = getCompositionProfile(genreId);
  const movement = comp.harmony.movement;
  const base =
    movement === 'static-pedal'
      ? BENCHMARK_HARMONIC_PROFILES.psytrance
      : movement === 'two-chord-vamp'
      ? comp.bpmRange[0] >= 155
        ? BENCHMARK_HARMONIC_PROFILES.dnb
        : BENCHMARK_HARMONIC_PROFILES['hip-hop']
      : comp.rhythm.backbeat === 'syncopated'
      ? BENCHMARK_HARMONIC_PROFILES.ukg
      : BENCHMARK_HARMONIC_PROFILES.house;

  return {
    ...base,
    genreId,
    label: comp.label,
    permittedScales: comp.preferredScales.length > 0 ? [...comp.preferredScales] : [...base.permittedScales],
    extensionPool: comp.harmony.extensions.length > 0 ? [...comp.harmony.extensions] : [...base.extensionPool],
  };
}

function weightedDegreePick(
  rng: SeededRNG,
  scaleLen: number,
  weights: number[],
  prevDegree: number,
  preferResolve: boolean
): number {
  if (preferResolve) return 0;

  const adjusted = Array.from({ length: scaleLen }, (_, deg) => {
    let w = weights[deg % weights.length] ?? 1;
    // Discourage monotonous self-repeats unless tonic pedal
    if (deg === prevDegree && deg !== 0) w *= 0.22;
    // Encourage strong voice-movement relationships from previous chord
    if (prevDegree === 0 && (deg === 3 || deg === 5 || deg === 6)) w *= 1.35;
    if (prevDegree === 3 && (deg === 4 || deg === 0 || deg === 6)) w *= 1.35;
    if (prevDegree === 5 && (deg === 3 || deg === 1 || deg === 6)) w *= 1.35;
    if (prevDegree === 4 && deg === 0) w *= 1.7;
    return Math.max(0.05, w);
  });

  const sum = adjusted.reduce((a, b) => a + b, 0);
  let roll = rng.next() * sum;
  for (let i = 0; i < adjusted.length; i++) {
    roll -= adjusted[i];
    if (roll <= 0) return i;
  }
  return 0;
}

/**
 * Generates a genre-aware chord progression over `cycleBars` using constrained
 * weighted degree selection, tension evaluation, and intentional pedal options.
 */
export function generateProgression(
  profile: ProgressionProfile,
  tonicMidi: number,
  scale: ScaleDefinition,
  rng: SeededRNG,
  barTicks: number,
  cycleBars: 1 | 2 | 4 | 8,
  harmonicRhythm: number
): HarmonicChordEvent[] {
  const chordDurationTicks = Math.max(barTicks / 2, Math.round(barTicks / harmonicRhythm));
  const totalTicks = cycleBars * barTicks;
  const slotCount = Math.max(1, Math.round(totalTicks / chordDurationTicks));
  const scaleLen = scale.intervals.length;

  const usePedal = profile.behaviour === 'pedal-tonic'
    ? rng.chance(profile.pedalChance)
    : slotCount > 1 && rng.chance(profile.pedalChance * 0.5);

  const validDegrees = Array.from({ length: scaleLen }, (_, deg) => deg).filter((deg) =>
    hasDiatonicChord(scale, deg)
  );
  const pickPool = validDegrees.length > 0 ? validDegrees : [0];

  const degrees: number[] = [];
  if (usePedal) {
    // Sustained tonal center with optional Phrygian / modal neighbor turn at the tail
    const tailCandidate =
      scale.id === 'phrygian' && pickPool.includes(1)
        ? 1
        : pickPool[pickPool.length - 1] ?? 0;
    for (let i = 0; i < slotCount; i++) {
      const isTailLift = slotCount >= 2 && i === slotCount - 1 && profile.behaviour === 'pedal-tonic' && rng.chance(0.55);
      degrees.push(isTailLift ? tailCandidate : 0);
    }
  } else {
    // Build a musically coherent progression anchored at tonic
    const tensionPool = (scaleLen >= 7 ? [4, 6, 3] : pickPool.filter((d) => d !== 0)).filter((d) =>
      pickPool.includes(d)
    );
    const maskedWeights = profile.degreeWeights.map((w, i) => (pickPool.includes(i) ? w : 0));
    for (let attempt = 0; attempt < 6; attempt++) {
      degrees.length = 0;
      degrees.push(0);
      for (let i = 1; i < slotCount; i++) {
        const isLast = i === slotCount - 1;
        const prev = degrees[i - 1];
        const preferTension = isLast && slotCount >= 4 && tensionPool.length > 0 && rng.chance(0.6);
        let deg = preferTension
          ? rng.pick(tensionPool)
          : weightedDegreePick(rng, scaleLen, maskedWeights, prev, false);
        if (!pickPool.includes(deg)) deg = rng.pick(pickPool);
        degrees.push(deg);
      }
      // Reject completely flat non-pedal loops with >= 4 slots
      const distinct = new Set(degrees).size;
      if (slotCount < 4 || distinct >= 2 || pickPool.length < 2) break;
    }
  }

  return degrees.map((rootDegree, idx) => {
    const startTick = idx * chordDurationTicks;
    const durationTicks = idx === slotCount - 1 ? totalTicks - startTick : chordDurationTicks;
    const rootMidi = scaleDegreeToMidi(tonicMidi, scale, rootDegree, 0);
    const preferRich =
      profile.behaviour === 'extended-loop' ||
      profile.behaviour === 'modal-vamp' ||
      profile.behaviour === 'sparse-groove';
    const quality = resolveChordQuality(scale, rootDegree, profile.extensionPool, preferRich);
    const extensions = getExtensionsForQuality(quality);
    const tension = computeChordTension(scale, rootDegree, quality);

    return {
      id: `ch-${idx + 1}`,
      startTick,
      durationTicks,
      rootDegree,
      rootMidi,
      quality,
      extensions,
      inversion: 0,
      symbol: romanNumeralFor(scale, rootDegree, quality),
      tension,
    };
  });
}
