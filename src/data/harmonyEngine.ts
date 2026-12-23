import type { HarmonicChordPlan, HarmonicPlan, StudioPatch } from '../types';
import type { SeededRNG } from '../utils/prng';
import type { GenreProfile } from './genreTypes';

type Progression = [number, number];

function progressionOptions(profile: GenreProfile): Progression[] {
  const family = profile.family.toLowerCase();
  if (family.includes('hip-hop')) return [[0, 4], [0, 3], [4, 5], [0, 5]];
  if (family.includes('uk') || family.includes('break')) return [[0, 3], [0, 4], [2, 5], [0, 5]];
  if (family.includes('four-on-the-floor')) return [[0, 3], [0, 4], [0, 5], [3, 5]];
  if (family.includes('psychedelic')) return [[0, 1], [0, 4], [1, 5], [0, 5]];
  if (family.includes('heavy')) return [[0, 5], [0, 2], [1, 4], [0, 1]];
  return [[0, 4], [0, 5], [0, 3], [2, 5]];
}

function pitchClass(ratio: number): number {
  const semitones = 12 * Math.log2(ratio);
  return ((semitones % 12) + 12) % 12;
}

function findScaleTone(
  ratios: number[],
  scaleLength: number,
  rootIndex: number,
  targetSemitones: number,
  excluded: Set<number>
): number {
  const rootPitch = pitchClass(ratios[rootIndex]);
  let best = rootIndex;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < scaleLength; index++) {
    if (excluded.has(index)) continue;
    const relative = pitchClass(ratios[index] / ratios[rootIndex]);
    const delta = Math.abs(relative - targetSemitones);
    const distance = Math.min(delta, 12 - delta);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}

function createChord(
  ratios: number[],
  scaleLength: number,
  bar: number,
  rootDegree: number,
  thirdSemitones: number
): HarmonicChordPlan {
  const rootRatioIndex = rootDegree % scaleLength;
  const third = findScaleTone(ratios, scaleLength, rootRatioIndex, thirdSemitones, new Set([rootRatioIndex]));
  const fifth = findScaleTone(ratios, scaleLength, rootRatioIndex, 7, new Set([rootRatioIndex, third]));
  return {
    bar,
    rootRatioIndex,
    chordToneRatioIndices: [rootRatioIndex, third, fifth],
  };
}

export function createHarmonicPlan(
  patch: StudioPatch,
  profile: GenreProfile,
  rng: SeededRNG
): HarmonicPlan {
  const ratios = patch.intervalRatios;
  if (!ratios.length || ratios.some((ratio) => !Number.isFinite(ratio) || ratio <= 0)) {
    throw new Error('Cannot build harmony without a valid pitch-ratio scale.');
  }
  const scaleLength = ratios.filter((ratio) => ratio < 2).length;
  if (scaleLength < 3) throw new Error('The scale needs at least three notes below the octave.');

  const scalePitchClasses = ratios.slice(0, scaleLength).map((ratio) => Math.round(pitchClass(ratio)));
  const hasMajorThird = scalePitchClasses.includes(4);
  const hasMinorThird = scalePitchClasses.includes(3);
  const thirdSemitones = hasMajorThird && !hasMinorThird ? 4 : 3;
  const [firstRoot, secondRoot] = rng.pick(progressionOptions(profile));
  const bars = patch.stepCount / 16;
  const progression = [firstRoot, secondRoot]
    .slice(0, bars)
    .map((degree, bar) => createChord(ratios, scaleLength, bar, degree, thirdSemitones));

  return {
    version: 1,
    rootFrequencyHz: patch.synth.byte.bass?.rootHz ?? patch.synth.sub.freqHz,
    progression,
  };
}

function closestChordTone(ratioIndex: number, chord: HarmonicChordPlan, ratios: number[]): number {
  const target = pitchClass(ratios[ratioIndex]);
  return chord.chordToneRatioIndices.reduce((best, candidate) => {
    const distance = Math.abs(target - pitchClass(ratios[candidate]));
    const bestDistance = Math.abs(target - pitchClass(ratios[best]));
    const circular = Math.min(distance, 12 - distance);
    const bestCircular = Math.min(bestDistance, 12 - bestDistance);
    return circular < bestCircular ? candidate : best;
  }, chord.chordToneRatioIndices[0]);
}

/** Constrains bass roots/fifths and strong-beat lead/arp notes to the active chord. */
export function applyHarmonyToPatch(
  patch: StudioPatch,
  profile: GenreProfile,
  rng: SeededRNG
): StudioPatch {
  const harmony = createHarmonicPlan(patch, profile, rng);
  const patterns = { ...patch.patterns };

  patterns.byte = patterns.byte.map((cell, step) => {
    if (!cell.active) return cell;
    const chord = harmony.progression[Math.floor(step / 16) % harmony.progression.length];
    const tones = chord.chordToneRatioIndices;
    let ratioIndex = cell.ratioIndex;
    if (step % 16 === 0) ratioIndex = chord.rootRatioIndex;
    else if (step % 16 === 8) ratioIndex = tones[2];
    else if (!tones.includes(ratioIndex)) ratioIndex = closestChordTone(ratioIndex, chord, patch.intervalRatios);
    return { ...cell, ratioIndex };
  });

  for (const channel of ['lead', 'arp'] as const) {
    patterns[channel] = patterns[channel].map((cell, step) => {
      if (!cell.active || step % 4 !== 0) return cell;
      const chord = harmony.progression[Math.floor(step / 16) % harmony.progression.length];
      if (chord.chordToneRatioIndices.includes(cell.ratioIndex)) return cell;
      return { ...cell, ratioIndex: closestChordTone(cell.ratioIndex, chord, patch.intervalRatios) };
    });
  }

  return { ...patch, harmony, patterns };
}
