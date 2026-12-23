import type { SeededRNG } from '../../utils/prng';
import { ticksPerBar, ticksPerStep } from '../context';
import { getActiveChordAtTick } from '../harmony/context';
import type { HarmonicContext } from '../harmony/types';
import { clampToRegister, nearestOctaveMidi, pitchClass } from '../pitch';
import type { MeterSpec, NoteEvent } from '../types';

export type ArpPhrasePattern =
  | 'ascending'
  | 'descending'
  | 'broken'
  | 'octave'
  | 'pendulum'
  | 'syncopated'
  | 'sparse'
  | 'evolving';

export interface ArpGenerationOptions {
  totalBars?: number;
  meter?: MeterSpec;
  pattern?: ArpPhrasePattern;
  register?: [number, number];
  stepSubdivision?: 2 | 4; // 2 = 8ths, 4 = 16ths
}

function defaultPatternFor(genreId: string, rng: SeededRNG): ArpPhrasePattern {
  switch (genreId) {
    case 'psytrance':
    case 'darkpsy':
    case 'forest-psy':
      return rng.pick(['evolving', 'pendulum', 'ascending', 'broken']);
    case 'ukg':
    case 'two-step':
      return rng.pick(['syncopated', 'broken', 'sparse']);
    case 'house':
    case 'lofi-house':
      return rng.pick(['broken', 'octave', 'sparse']);
    case 'dnb':
    case 'neurofunk':
      return rng.pick(['descending', 'evolving', 'sparse']);
    case 'hip-hop':
    case 'experimental-hip-hop':
      return rng.pick(['sparse', 'broken', 'pendulum']);
    case 'trap':
    case 'drill':
    case 'phonk':
      return rng.pick(['octave', 'syncopated', 'broken']);
    case 'breakcore':
    case 'juke':
    case 'braindance':
    case 'hyperpop':
      return rng.pick(['evolving', 'broken', 'syncopated']);
    case 'synthpop':
    case 'trance':
      return rng.pick(['ascending', 'evolving', 'pendulum']);
    case 'acid-house':
    case 'acid-electro':
      return rng.pick(['evolving', 'ascending', 'broken']);
    case 'g-funk':
      return rng.pick(['pendulum', 'ascending', 'sparse']);
    case 'industrial-hip-hop':
    case 'noise':
      return rng.pick(['sparse', 'broken', 'descending']);
    case 'vaporwave':
    case 'lofi':
      return rng.pick(['sparse', 'ascending', 'pendulum']);
    default:
      return rng.pick(['ascending', 'descending', 'broken', 'octave', 'pendulum', 'syncopated', 'sparse', 'evolving']);
  }
}

function selectArpPitch(
  pattern: ArpPhrasePattern,
  chordPitches: number[],
  index: number,
  prevPitch: number | null,
  register: [number, number],
  chordChanged: boolean
): number {
  const pool = [...chordPitches].sort((a, b) => a - b);
  if (pool.length === 0) return clampToRegister(60, register);

  // Smooth voice-led transition across chord changes rather than resetting blindly to root
  if (chordChanged && prevPitch !== null && pattern !== 'broken') {
    let best = pool[0];
    let bestDist = Infinity;
    for (const p of pool) {
      const candidate = nearestOctaveMidi(pitchClass(p), prevPitch, register);
      const dist = Math.abs(candidate - prevPitch);
      if (dist < bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }
    return best;
  }

  const len = pool.length;
  switch (pattern) {
    case 'ascending':
      return clampToRegister(pool[index % len], register);
    case 'descending':
      return clampToRegister(pool[(len - 1) - (index % len)], register);
    case 'broken': {
      const upper = index % 2 === 0 ? pool[0] : pool[1 + ((Math.floor(index / 2)) % Math.max(1, len - 1))];
      return clampToRegister(upper, register);
    }
    case 'octave': {
      const base = pool[index % len];
      const oct = Math.floor(index / len) % 2 === 1 ? 12 : 0;
      return clampToRegister(base + oct, register);
    }
    case 'pendulum': {
      const span = Math.max(1, len * 2 - 2);
      const pos = index % span;
      return clampToRegister(pool[pos < len ? pos : span - pos], register);
    }
    case 'syncopated':
    case 'sparse':
      return clampToRegister(pool[(index * 2) % len], register);
    case 'evolving':
      return clampToRegister(pool[(index + Math.floor(index / len)) % len], register);
  }
}

/**
 * Generates a harmony-aware arpeggio directly from voiced chord tones with
 * smooth voice-led continuity across chord boundaries.
 */
export function generateHarmonyArp(
  genreId: string,
  harmony: HarmonicContext,
  rng: SeededRNG,
  opts?: ArpGenerationOptions
): NoteEvent[] {
  const meter = opts?.meter ?? { beatsPerBar: 4, beatUnit: 4 };
  const barTicks = ticksPerBar(meter);
  const stepTicks = ticksPerStep();
  const totalBars = opts?.totalBars ?? 8;
  const totalTicks = totalBars * barTicks;
  const register: [number, number] = opts?.register ?? [57, 84];
  const basePattern = opts?.pattern ?? defaultPatternFor(genreId, rng);
  const strideTicks = opts?.stepSubdivision === 4 ? stepTicks : stepTicks * 2;

  const notes: NoteEvent[] = [];
  let prevPitch: number | null = null;
  let prevChordId: string | null = null;
  let seqIndex = 0;

  for (let tick = 0; tick < totalTicks; tick += strideTicks) {
    const stepInBar = Math.round((tick % barTicks) / stepTicks);

    // Give sparse & syncopated patterns intentional rhythmic breathing room
    if (basePattern === 'sparse' && stepInBar % 4 === 2) continue;
    if (basePattern === 'syncopated' && ![0, 3, 6, 8, 11, 14].includes(stepInBar)) continue;

    const { chord, voicing, index: chordIdx } = getActiveChordAtTick(harmony, tick, barTicks);
    const chordChanged = prevChordId !== null && chord.id !== prevChordId;
    const activePattern: ArpPhrasePattern =
      basePattern === 'evolving'
        ? (['ascending', 'pendulum', 'descending', 'broken'] as const)[chordIdx % 4]
        : basePattern;

    const pitchMidi = selectArpPitch(
      activePattern,
      voicing.pitches,
      seqIndex,
      prevPitch,
      register,
      chordChanged
    );

    const accent = stepInBar === 0 || chordChanged;
    notes.push({
      startTick: tick,
      durationTicks: Math.max(10, Math.round(strideTicks * 0.72)),
      pitchMidi,
      velocity: Number((accent ? rng.range(0.68, 0.84) : rng.range(0.46, 0.66)).toFixed(3)),
      articulation: accent ? 'accent' : 'staccato',
    });

    prevPitch = pitchMidi;
    prevChordId = chord.id;
    seqIndex++;
  }

  return notes;
}
