import type { SeededRNG } from '../../utils/prng';
import { ticksPerBar, ticksPerStep } from '../context';
import { chordPitchClasses } from '../harmony/chords';
import { getActiveChordAtTick } from '../harmony/context';
import { quantizeMidiToScale, stepAlongScale } from '../harmony/scales';
import type { HarmonicContext } from '../harmony/types';
import { clampToRegister, nearestOctaveMidi, pitchClass } from '../pitch';
import { getCompositionProfile } from '../profiles';
import type { MeterSpec, NoteEvent } from '../types';
import {
  describeContour,
  nextContourStep,
  rhythmicFingerprint,
} from './contour';
import type { MelodicContourType } from './contour';

export interface RichMusicalMotif {
  id: string;
  bars: number;
  notes: NoteEvent[];
  identity: {
    contour: string;
    rhythmicFingerprint: string;
    register: [number, number];
    anchorDegrees: number[];
  };
  development: {
    repeatProbability: number;
    transpositionAllowed: boolean;
    rhythmicVariation: number;
    ornamentation: number;
  };
}

function chooseRhythmSlots(
  rng: SeededRNG,
  density: number,
  bars: number
): number[] {
  const stepCount = bars * 16;
  const target = Math.max(3, Math.min(bars * 7, Math.round(density * bars * 10)));
  const pool = [0, 2, 3, 4, 6, 8, 10, 11, 12, 14];
  const slots = new Set<number>([0]);

  while (slots.size < target) {
    const bar = rng.int(0, bars - 1);
    const step = bar * 16 + rng.pick(pool);
    if (step < stepCount - 1) slots.add(step);
  }
  return Array.from(slots).sort((a, b) => a - b);
}

/**
 * Generates a recognizable melodic motif anchored to the shared HarmonicContext:
 * strong beats favor chord tones, weak beats introduce passing/neighbor motion,
 * and intentional rests preserve musical space.
 */
export function generateMotif(
  genreId: string,
  harmony: HarmonicContext,
  rng: SeededRNG,
  opts?: { id?: string; bars?: 1 | 2; meter?: MeterSpec; contour?: MelodicContourType }
): RichMusicalMotif {
  const comp = getCompositionProfile(genreId);
  const meter = opts?.meter ?? { beatsPerBar: 4, beatUnit: 4 };
  const barTicks = ticksPerBar(meter);
  const stepTicks = ticksPerStep();
  const bars = opts?.bars ?? Math.min(2, comp.melody.motifBars) as 1 | 2;
  const contour = opts?.contour ?? comp.melody.contour;
  const register = comp.melody.register;

  const slots = chooseRhythmSlots(rng, comp.melody.density, bars);
  const startChord = getActiveChordAtTick(harmony, 0, barTicks).chord;
  const chordPcs0 = Array.from(chordPitchClasses(startChord.rootMidi, startChord.quality));

  // Start on a clear chord tone inside the lead register
  let currentMidi = nearestOctaveMidi(
    rng.pick(chordPcs0),
    Math.round((register[0] + register[1]) / 2),
    register
  );

  let prevStep = 0;
  const notes: NoteEvent[] = [];

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const startTick = slot * stepTicks;
    const nextSlot = i < slots.length - 1 ? slots[i + 1] : bars * 16;
    const gapSteps = Math.max(1, nextSlot - slot);
    const durSteps = gapSteps === 1 ? 1 : Math.min(gapSteps - 0.25, rng.chance(0.55) ? 2 : 1.5);
    const durationTicks = Math.max(Math.round(stepTicks * 0.7), Math.round(durSteps * stepTicks));

    const { chord } = getActiveChordAtTick(harmony, startTick, barTicks);
    const chordPcs = chordPitchClasses(chord.rootMidi, chord.quality);
    const isStrongBeat = slot % 4 === 0 || i === 0 || i === slots.length - 1;
    const progress = i / Math.max(1, slots.length - 1);

    if (i > 0) {
      const move = nextContourStep(contour, progress, prevStep, rng);
      currentMidi = stepAlongScale(currentMidi, harmony.tonicMidi, harmony.scale, move, register);
      prevStep = move;
    }

    // Snap strong structural beats to the nearest chord tone in the active harmony
    if (isStrongBeat && !chordPcs.has(pitchClass(currentMidi))) {
      let best = currentMidi;
      let bestDist = Infinity;
      for (const pc of chordPcs) {
        const candidate = nearestOctaveMidi(pc, currentMidi, register);
        const dist = Math.abs(candidate - currentMidi);
        if (dist < bestDist) {
          bestDist = dist;
          best = candidate;
        }
      }
      currentMidi = best;
    } else {
      currentMidi = clampToRegister(
        quantizeMidiToScale(currentMidi, harmony.tonicMidi, harmony.scale),
        register
      );
    }

    notes.push({
      startTick,
      durationTicks,
      pitchMidi: currentMidi,
      velocity: Number((isStrongBeat ? rng.range(0.76, 0.92) : rng.range(0.58, 0.76)).toFixed(3)),
      articulation: i === slots.length - 1 ? 'legato' : gapSteps >= 3 ? 'normal' : 'staccato',
    });
  }

  return {
    id: opts?.id ?? 'motif-a',
    bars,
    notes,
    identity: {
      contour: describeContour(notes.map((n) => n.pitchMidi)),
      rhythmicFingerprint: rhythmicFingerprint(notes.map((n) => n.startTick), stepTicks),
      register: [...register],
      anchorDegrees: [0, 2, 4],
    },
    development: {
      repeatProbability: comp.melody.repetition,
      transpositionAllowed: true,
      rhythmicVariation: 0.25,
      ornamentation: 0.2,
    },
  };
}
