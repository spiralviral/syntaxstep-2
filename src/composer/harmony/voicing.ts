import { clampToRegister, pitchClass } from '../pitch';
import { CHORD_INTERVALS } from './chords';
import type { ChordArticulationStyle, HarmonicChordEvent, VoicedChord } from './types';

function averageCenter(pitches: number[]): number {
  if (pitches.length === 0) return 60;
  return pitches.reduce((sum, p) => sum + p, 0) / pitches.length;
}

/**
 * Generates candidate inversions for a chord, placing notes inside `register`
 * and preventing muddy low-register minor/major second clusters.
 */
function buildCandidateInversion(
  chord: HarmonicChordEvent,
  inversion: number,
  register: [number, number]
): number[] {
  const intervals = CHORD_INTERVALS[chord.quality];
  const count = intervals.length;
  const inv = ((inversion % count) + count) % count;

  // Rotate chord tones so `inv` sits in the bass
  const ordered: number[] = [];
  for (let i = 0; i < count; i++) {
    const raw = intervals[(i + inv) % count] + (i + inv >= count ? 12 : 0);
    ordered.push(chord.rootMidi + raw);
  }

  // Fit base chord center cleanly inside target register
  const [minMidi, maxMidi] = register;
  const midTarget = (minMidi + maxMidi) / 2;
  let shifted = ordered.map((p) => p);
  while (averageCenter(shifted) < midTarget - 6) shifted = shifted.map((p) => p + 12);
  while (averageCenter(shifted) > midTarget + 6) shifted = shifted.map((p) => p - 12);

  // Pull outliers inward by octave, then spread any tight low-frequency (< MIDI 48) clusters
  const fitted = shifted
    .map((p) => clampToRegister(p, register))
    .sort((a, b) => a - b);

  const spaced: number[] = [];
  for (const p of fitted) {
    let note = p;
    if (spaced.length > 0) {
      const prev = spaced[spaced.length - 1];
      // Prevent duplicate exact MIDI pitches
      if (note === prev && note + 12 <= maxMidi) note += 12;
      // Avoid muddy seconds below MIDI 50
      if (note < 50 && note - prev <= 2 && note + 12 <= maxMidi) note += 12;
    }
    spaced.push(note);
  }

  return spaced.sort((a, b) => a - b);
}

function voiceLeadingDistance(prev: number[], next: number[]): number {
  const len = Math.max(prev.length, next.length);
  if (len === 0) return 0;
  let total = 0;
  for (let i = 0; i < len; i++) {
    const a = prev[Math.min(i, prev.length - 1)];
    const b = next[Math.min(i, next.length - 1)];
    total += Math.abs(b - a);
  }
  return total / len;
}

function countCommonPitchClasses(prev: number[], next: number[]): number {
  const prevPcs = new Set(prev.map(pitchClass));
  const nextPcs = new Set(next.map(pitchClass));
  let common = 0;
  for (const pc of nextPcs) {
    if (prevPcs.has(pc)) common++;
  }
  return common;
}

/** Voices a single chord choosing the inversion that minimizes motion from `previousPitches`. */
export function voiceChord(
  chord: HarmonicChordEvent,
  register: [number, number],
  articulation: ChordArticulationStyle,
  previousPitches: number[] | null
): VoicedChord {
  const intervals = CHORD_INTERVALS[chord.quality];
  const maxInversions = Math.min(intervals.length, 4);

  let bestPitches = buildCandidateInversion(chord, 0, register);
  let bestInv = 0;
  let bestCost = previousPitches ? voiceLeadingDistance(previousPitches, bestPitches) : 0;
  let bestCommon = previousPitches ? countCommonPitchClasses(previousPitches, bestPitches) : 0;

  if (previousPitches) {
    let bestScore = bestCost - bestCommon * 0.65;
    for (let inv = 0; inv < maxInversions; inv++) {
      const candidate = buildCandidateInversion(chord, inv, register);
      const cost = voiceLeadingDistance(previousPitches, candidate);
      const common = countCommonPitchClasses(previousPitches, candidate);
      const score = cost - common * 0.65;
      if (score < bestScore) {
        bestScore = score;
        bestCost = cost;
        bestCommon = common;
        bestPitches = candidate;
        bestInv = inv;
      }
    }
  }

  return {
    chordId: chord.id,
    startTick: chord.startTick,
    durationTicks: chord.durationTicks,
    pitches: bestPitches,
    inversion: bestInv,
    articulation,
    voiceLeadingCost: Number(bestCost.toFixed(2)),
    commonTonesRetained: bestCommon,
  };
}

/** Voices an entire chord progression with continuous voice leading across chord boundaries. */
export function voiceProgression(
  progression: HarmonicChordEvent[],
  register: [number, number],
  articulation: ChordArticulationStyle
): VoicedChord[] {
  const voicings: VoicedChord[] = [];
  let prev: number[] | null = null;
  for (const chord of progression) {
    const voiced = voiceChord(chord, register, articulation, prev);
    chord.inversion = voiced.inversion;
    voicings.push(voiced);
    prev = voiced.pitches;
  }
  return voicings;
}

export function totalVoiceLeadingCost(voicings: VoicedChord[]): number {
  if (voicings.length <= 1) return 0;
  const total = voicings.slice(1).reduce((sum, v) => sum + v.voiceLeadingCost, 0);
  return Number((total / (voicings.length - 1)).toFixed(2));
}
