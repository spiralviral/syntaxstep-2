import type { SeededRNG } from '../../utils/prng';
import { clampToRegister } from '../pitch';
import type { NoteEvent } from '../types';
import type { DevelopmentOp, MotifInstruction, SectionRole } from './types';

/** Chooses intentional musical development operations based on section role and recurrence. */
export function chooseDevelopmentOps(
  role: SectionRole,
  occurrenceIndex: number,
  rng: SeededRNG
): DevelopmentOp[] {
  switch (role) {
    case 'introduction':
      return ['subtraction', 'density-change'];
    case 'establishment':
      return occurrenceIndex === 0 ? ['repetition', 'addition'] : ['rhythmic-variation', 'addition'];
    case 'verse':
      return occurrenceIndex === 0
        ? ['repetition', 'density-change']
        : ['rhythmic-variation', 'motif-transformation'];
    case 'lift':
      return ['density-change', 'harmonic-development'];
    case 'hook':
      return occurrenceIndex === 0
        ? ['addition', 'motif-transformation']
        : ['addition', 'register-movement', 'rhythmic-variation'];
    case 'breakdown':
      return ['subtraction', 'harmonic-development', 'reinterpretation'];
    case 'variation':
      return ['rhythmic-variation', 'motif-transformation', 'instrumentation-change'];
    case 'climax':
      return ['addition', 'register-movement', 'motif-transformation', 'density-change'];
    case 'outro':
      return ['subtraction', 'density-change'];
  }
  return [rng.pick(['repetition', 'density-change'])];
}

/** Defines how the composition's central motif behaves in a given section. */
export function buildMotifInstructions(
  motifId: string,
  role: SectionRole,
  occurrenceIndex: number
): MotifInstruction[] {
  if (!motifId) return [];
  switch (role) {
    case 'introduction':
      return [{ motifId, action: 'omit' }];
    case 'establishment':
      return [{ motifId, action: 'introduce', variationLabel: 'exposed' }];
    case 'verse':
      return [
        {
          motifId,
          action: occurrenceIndex === 0 ? 'introduce' : 'develop',
          variationLabel: occurrenceIndex === 0 ? 'statement' : 'varied-rhythm',
        },
      ];
    case 'lift':
      return [{ motifId, action: 'fragment', variationLabel: 'tease' }];
    case 'hook':
      return [
        {
          motifId,
          action: occurrenceIndex === 0 ? 'repeat' : 'develop',
          transposeSemitones: occurrenceIndex > 0 ? 12 : 0,
          variationLabel: occurrenceIndex === 0 ? 'full-statement' : 'octave-lift',
        },
      ];
    case 'breakdown':
      return [{ motifId, action: 'fragment', variationLabel: 'sparse-echo' }];
    case 'variation':
      return [{ motifId, action: 'develop', variationLabel: 'transformed' }];
    case 'climax':
      return [
        {
          motifId,
          action: 'develop',
          transposeSemitones: 12,
          variationLabel: 'peak-return',
        },
      ];
    case 'outro':
      return [{ motifId, action: 'resolve', variationLabel: 'closing' }];
  }
}

/**
 * Applies concrete musical development operations to a clip's note events so
 * sections contain genuinely distinct musical material rather than mute masks.
 */
export function transformClipEvents(
  baseEvents: NoteEvent[],
  baseLengthBars: number,
  targetBars: number,
  barTicks: number,
  ops: DevelopmentOp[],
  register: [number, number],
  opts?: { octaveShift?: number; densityScale?: number; seedOffset?: number }
): NoteEvent[] {
  const baseTicks = Math.max(1, baseLengthBars) * barTicks;
  const totalTicks = Math.max(1, targetBars) * barTicks;
  const out: NoteEvent[] = [];
  const octaveShift = opts?.octaveShift ?? 0;
  const densityScale = opts?.densityScale ?? (ops.includes('subtraction') ? 0.55 : 1);

  for (let offset = 0; offset < totalTicks; offset += baseTicks) {
    for (let i = 0; i < baseEvents.length; i++) {
      const ev = baseEvents[i];
      const startTick = offset + ev.startTick;
      if (startTick >= totalTicks) continue;

      // Deterministic subtraction / thinning preserves downbeats and structural hits
      if (densityScale < 0.99) {
        const beatPos = startTick % barTicks;
        const isAnchor = beatPos === 0 || beatPos === barTicks / 2;
        if (!isAnchor && ((i + (opts?.seedOffset ?? 0)) % 3 === 1 || (densityScale <= 0.4 && i % 2 === 1))) {
          continue;
        }
      }

      const rawPitch = ev.pitchMidi + octaveShift * 12;
      const pitchMidi = clampToRegister(rawPitch, register);

      // Rhythmic variation lightly accents offbeat responses in developed sections
      const isOffbeat = Math.round((startTick % barTicks) / (barTicks / 16)) % 2 === 1;
      const velScale = ops.includes('addition')
        ? 1.04
        : ops.includes('subtraction')
        ? 0.84
        : ops.includes('rhythmic-variation') && isOffbeat
        ? 1.06
        : 1.0;

      const durationTicks = Math.max(
        8,
        Math.min(ev.durationTicks, totalTicks - startTick)
      );

      out.push({
        ...ev,
        startTick,
        durationTicks,
        pitchMidi,
        velocity: Number(Math.max(0.08, Math.min(1, ev.velocity * velScale)).toFixed(3)),
      });
    }
  }

  return out.sort((a, b) => a.startTick - b.startTick);
}
