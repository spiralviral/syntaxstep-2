import type { SeededRNG } from '../../utils/prng';
import { ticksPerBar, ticksPerStep } from '../context';
import { chordPitchClasses } from '../harmony/chords';
import { getActiveChordAtTick } from '../harmony/context';
import { quantizeMidiToScale, stepAlongScale } from '../harmony/scales';
import type { HarmonicContext } from '../harmony/types';
import { clampToRegister, nearestOctaveMidi, pitchClass } from '../pitch';
import type { MeterSpec, NoteEvent } from '../types';
import type { RichMusicalMotif } from './motifs';

export type ResponseStrategy =
  | 'transpose-step'
  | 'tail-answer'
  | 'contour-shift'
  | 'resolve-cadence';

/**
 * Generates a call-and-response answer phrase derived from a statement motif,
 * preserving recognizable contour/rhythm while steering the final note toward
 * a stable chord tone or tonic resolution.
 */
export function buildResponsePhrase(
  motif: RichMusicalMotif,
  harmony: HarmonicContext,
  startTickOffset: number,
  rng: SeededRNG,
  opts?: { strategy?: ResponseStrategy; meter?: MeterSpec }
): NoteEvent[] {
  const meter = opts?.meter ?? { beatsPerBar: 4, beatUnit: 4 };
  const barTicks = ticksPerBar(meter);
  const stepTicks = ticksPerStep();
  const strategy: ResponseStrategy =
    opts?.strategy ?? rng.pick(['transpose-step', 'tail-answer', 'contour-shift', 'resolve-cadence']);
  const register = motif.identity.register;

  const source =
    strategy === 'tail-answer' && motif.notes.length >= 3
      ? motif.notes.slice(-Math.ceil(motif.notes.length * 0.65))
      : motif.notes;

  const firstSourceTick = source[0]?.startTick ?? 0;
  const shiftDegrees = strategy === 'transpose-step' ? rng.pick([1, -1, 2]) : 0;

  const answer = source.map((note, idx) => {
    const relativeTick = note.startTick - firstSourceTick;
    // Slight rhythmic answer shift on interior notes for natural phrasing
    const rhythmicNudge =
      strategy === 'contour-shift' && idx > 0 && idx < source.length - 1
        ? rng.pick([-stepTicks, 0, stepTicks])
        : 0;
    const absTick = Math.max(startTickOffset, startTickOffset + relativeTick + rhythmicNudge);
    const relocated =
      shiftDegrees !== 0
        ? stepAlongScale(note.pitchMidi, harmony.tonicMidi, harmony.scale, shiftDegrees, register)
        : note.pitchMidi;

    const pitchMidi = clampToRegister(
      quantizeMidiToScale(relocated, harmony.tonicMidi, harmony.scale),
      register
    );

    return {
      ...note,
      startTick: absTick,
      pitchMidi,
      velocity: Number(Math.min(0.95, note.velocity * (idx === source.length - 1 ? 1.04 : 0.94)).toFixed(3)),
    };
  });

  // Ensure the final note resolves intentionally to a strong chord tone (or tonic on cadence)
  if (answer.length > 0) {
    const last = answer[answer.length - 1];
    const { chord } = getActiveChordAtTick(harmony, last.startTick, barTicks);
    const targetPcs =
      strategy === 'resolve-cadence'
        ? [pitchClass(harmony.tonicMidi)]
        : Array.from(chordPitchClasses(chord.rootMidi, chord.quality));
    let bestPitch = last.pitchMidi;
    let bestDist = Infinity;
    for (const pc of targetPcs) {
      const candidate = nearestOctaveMidi(pc, last.pitchMidi, register);
      const dist = Math.abs(candidate - last.pitchMidi);
      if (dist < bestDist) {
        bestDist = dist;
        bestPitch = candidate;
      }
    }
    last.pitchMidi = bestPitch;
    last.articulation = 'legato';
  }

  return answer.sort((a, b) => a.startTick - b.startTick);
}
