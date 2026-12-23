import { clampToRegister, pitchClass } from '../pitch';
import type { ChordQuality, ScaleId } from '../types';
import type { ScaleDefinition } from './types';

export const SCALE_DEFINITIONS: Record<ScaleId, ScaleDefinition> = {
  minor: {
    id: 'minor',
    label: 'Natural Minor',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    degreeQualities: ['min', 'dim', 'maj', 'min', 'min', 'maj', 'maj'],
  },
  major: {
    id: 'major',
    label: 'Major (Ionian)',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    degreeQualities: ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'],
  },
  dorian: {
    id: 'dorian',
    label: 'Dorian',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    degreeQualities: ['min', 'min', 'maj', 'maj', 'min', 'dim', 'maj'],
  },
  phrygian: {
    id: 'phrygian',
    label: 'Phrygian',
    intervals: [0, 1, 3, 5, 7, 8, 10],
    degreeQualities: ['min', 'maj', 'maj', 'min', 'dim', 'maj', 'min'],
  },
  lydian: {
    id: 'lydian',
    label: 'Lydian',
    intervals: [0, 2, 4, 6, 7, 9, 11],
    degreeQualities: ['maj', 'maj', 'min', 'dim', 'maj', 'min', 'min'],
  },
  mixolydian: {
    id: 'mixolydian',
    label: 'Mixolydian',
    intervals: [0, 2, 4, 5, 7, 9, 10],
    degreeQualities: ['maj', 'min', 'dim', 'maj', 'min', 'min', 'maj'],
  },
  locrian: {
    id: 'locrian',
    label: 'Locrian',
    intervals: [0, 1, 3, 5, 6, 8, 10],
    degreeQualities: ['dim', 'maj', 'min', 'min', 'maj', 'maj', 'min'],
  },
  'harmonic-minor': {
    id: 'harmonic-minor',
    label: 'Harmonic Minor',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    degreeQualities: ['min', 'dim', 'aug', 'min', 'maj', 'maj', 'dim'],
  },
  'minor-pentatonic': {
    id: 'minor-pentatonic',
    label: 'Minor Pentatonic',
    intervals: [0, 3, 5, 7, 10],
    degreeQualities: ['min', 'maj', 'min', 'min', 'maj'],
  },
  blues: {
    id: 'blues',
    label: 'Blues',
    intervals: [0, 3, 5, 6, 7, 10],
    degreeQualities: ['min', 'maj', 'min', 'dim', 'min', 'maj'],
  },
};

export function getScaleDefinition(scaleId: ScaleId): ScaleDefinition {
  return SCALE_DEFINITIONS[scaleId] ?? SCALE_DEFINITIONS.minor;
}

/** Converts a diatonic scale degree (can be negative or >= length) to MIDI pitch. */
export function scaleDegreeToMidi(
  tonicMidi: number,
  scale: ScaleDefinition,
  degree: number,
  octaveOffset = 0
): number {
  const len = scale.intervals.length;
  const wrapped = ((degree % len) + len) % len;
  const octShift = Math.floor(degree / len);
  return tonicMidi + scale.intervals[wrapped] + (octShift + octaveOffset) * 12;
}

export function isMidiInScale(midi: number, tonicMidi: number, scale: ScaleDefinition): boolean {
  const rel = ((Math.round(midi) - tonicMidi) % 12 + 12) % 12;
  return scale.intervals.includes(rel);
}

/** Snaps an arbitrary MIDI pitch to the nearest tone inside the active scale. */
export function quantizeMidiToScale(
  midi: number,
  tonicMidi: number,
  scale: ScaleDefinition
): number {
  const rounded = Math.round(midi);
  if (isMidiInScale(rounded, tonicMidi, scale)) return rounded;
  for (let delta = 1; delta <= 6; delta++) {
    if (isMidiInScale(rounded - delta, tonicMidi, scale)) return rounded - delta;
    if (isMidiInScale(rounded + delta, tonicMidi, scale)) return rounded + delta;
  }
  return rounded;
}

/** Moves from a MIDI pitch by `steps` scale degrees (positive = up, negative = down). */
export function stepAlongScale(
  midi: number,
  tonicMidi: number,
  scale: ScaleDefinition,
  steps: number,
  register?: [number, number]
): number {
  const rel = ((Math.round(midi) - tonicMidi) % 12 + 12) % 12;
  const octaveBase = Math.floor((Math.round(midi) - tonicMidi) / 12);
  let idx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < scale.intervals.length; i++) {
    const dist = Math.abs(scale.intervals[i] - rel);
    if (dist < bestDist) {
      bestDist = dist;
      idx = i;
    }
  }
  const target = scaleDegreeToMidi(tonicMidi, scale, idx + steps, octaveBase);
  return register ? clampToRegister(target, register) : target;
}

export function inferDiatonicQuality(scale: ScaleDefinition, degree: number): ChordQuality {
  const len = scale.degreeQualities.length;
  return scale.degreeQualities[((degree % len) + len) % len] ?? 'min';
}

export function getScalePitchClasses(tonicMidi: number, scale: ScaleDefinition): Set<number> {
  return new Set(scale.intervals.map((st) => pitchClass(tonicMidi + st)));
}
