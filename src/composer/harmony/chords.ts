import { pitchClass } from '../pitch';
import type { ChordQuality } from '../types';
import { inferDiatonicQuality } from './scales';
import type { ScaleDefinition } from './types';

/** Semitone intervals above chord root defining every supported chord quality. */
export const CHORD_INTERVALS: Record<ChordQuality, number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dom7: [0, 4, 7, 10],
  min9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  power: [0, 7],
};

const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];

export function chordFitsScale(scale: ScaleDefinition, degree: number, quality: ChordQuality): boolean {
  const len = scale.intervals.length;
  const rootSemitone = scale.intervals[((degree % len) + len) % len];
  const scaleSet = new Set(scale.intervals);
  return CHORD_INTERVALS[quality].every((offset) => scaleSet.has((rootSemitone + offset) % 12));
}

export function hasDiatonicChord(scale: ScaleDefinition, degree: number): boolean {
  const base = inferDiatonicQuality(scale, degree);
  return (
    chordFitsScale(scale, degree, base) ||
    chordFitsScale(scale, degree, 'power') ||
    chordFitsScale(scale, degree, 'sus4') ||
    chordFitsScale(scale, degree, 'sus2')
  );
}

/** Upgrades a base diatonic triad quality into a stylistically suitable extended quality. */
export function resolveChordQuality(
  scale: ScaleDefinition,
  degree: number,
  preferred: ChordQuality[],
  preferRich: boolean
): ChordQuality {
  const base = inferDiatonicQuality(scale, degree);
  const candidates: ChordQuality[] = [];

  if (preferRich) {
    if (base === 'min') {
      if (preferred.includes('min9')) candidates.push('min9');
      if (preferred.includes('min7')) candidates.push('min7');
      if (preferred.includes('sus4') && degree !== 0) candidates.push('sus4');
      if (preferred.includes('sus2')) candidates.push('sus2');
    } else if (base === 'maj') {
      const isDominant = degree === 4 && scale.id === 'harmonic-minor';
      if (isDominant && preferred.includes('dom7')) candidates.push('dom7');
      if (preferred.includes('maj9')) candidates.push('maj9');
      if (preferred.includes('maj7')) candidates.push('maj7');
      if (preferred.includes('dom7')) candidates.push('dom7');
      if (preferred.includes('sus2')) candidates.push('sus2');
    } else if (base === 'dim') {
      if (preferred.includes('power')) candidates.push('power');
    }
  }

  candidates.push(base, 'power', 'sus4', 'sus2');
  for (const quality of candidates) {
    if (chordFitsScale(scale, degree, quality)) return quality;
  }
  return 'power';
}

/** Returns explicit extension intervals beyond the basic triad/fifth. */
export function getExtensionsForQuality(quality: ChordQuality): number[] {
  const intervals = CHORD_INTERVALS[quality];
  return intervals.filter((st) => st >= 10);
}

/** Builds unvoiced root-position MIDI pitches for a chord quality at `rootMidi`. */
export function buildChordPitches(rootMidi: number, quality: ChordQuality): number[] {
  return CHORD_INTERVALS[quality].map((st) => Math.round(rootMidi) + st);
}

/** Checks whether a set of MIDI pitches contains all declared chord pitch classes. */
export function chordMatchesQuality(rootMidi: number, quality: ChordQuality, pitches: number[]): boolean {
  const expected = new Set(CHORD_INTERVALS[quality].map((st) => pitchClass(rootMidi + st)));
  const actual = new Set(pitches.map((p) => pitchClass(p)));
  for (const pc of expected) {
    if (!actual.has(pc)) return false;
  }
  return true;
}

/** Returns the set of pitch classes belonging to a chord. */
export function chordPitchClasses(rootMidi: number, quality: ChordQuality): Set<number> {
  return new Set(CHORD_INTERVALS[quality].map((st) => pitchClass(rootMidi + st)));
}

/** Generates a readable roman numeral label for display and debugging. */
export function romanNumeralFor(
  scale: ScaleDefinition,
  degree: number,
  quality: ChordQuality
): string {
  const len = scale.intervals.length;
  const wrapped = ((degree % len) + len) % len;
  const isMinorLike = quality === 'min' || quality === 'min7' || quality === 'min9' || quality === 'dim';
  const base = isMinorLike ? (ROMAN_LOWER[wrapped] ?? 'i') : (ROMAN_UPPER[wrapped] ?? 'I');
  const suffix =
    quality === 'maj' || quality === 'min'
      ? ''
      : quality === 'dim'
      ? '°'
      : quality === 'aug'
      ? '+'
      : quality === 'power'
      ? '5'
      : quality === 'dom7'
      ? '7'
      : quality;
  return `${base}${suffix}`;
}

/** Relative tension estimate [0..1] based on scale degree and chord quality. */
export function computeChordTension(
  scale: ScaleDefinition,
  degree: number,
  quality: ChordQuality
): number {
  const wrapped = ((degree % scale.intervals.length) + scale.intervals.length) % scale.intervals.length;
  let tension = 0.25;
  if (wrapped === 0) tension = 0.08;
  else if (wrapped === 4) tension = 0.82;
  else if (wrapped === 6) tension = 0.68;
  else if (wrapped === 3) tension = 0.48;
  else if (wrapped === 5) tension = 0.34;
  else if (wrapped === 1) tension = 0.62;
  else if (wrapped === 2) tension = 0.4;

  if (quality === 'dim' || quality === 'aug') tension = Math.min(1, tension + 0.22);
  else if (quality === 'dom7') tension = Math.min(1, tension + 0.16);
  else if (quality === 'sus4' || quality === 'sus2') tension = Math.min(1, tension + 0.1);
  else if (quality === 'min9' || quality === 'maj9') tension = Math.min(1, tension + 0.05);

  return Number(tension.toFixed(2));
}
