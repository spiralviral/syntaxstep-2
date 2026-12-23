import type { SeededRNG } from '../../utils/prng';
import { ticksPerBar } from '../context';
import type { HarmonicContext } from '../harmony/types';
import type { MeterSpec, NoteEvent } from '../types';
import { buildResponsePhrase } from './callResponse';
import { generateMotif } from './motifs';
import type { RichMusicalMotif } from './motifs';

export interface MelodicPhraseResult {
  motif: RichMusicalMotif;
  notes: NoteEvent[];
}

/**
 * Develops a multi-bar melodic phrase (default 8 bars) from one recognizable motif:
 * statement -> space -> call-and-response answer -> return -> cadential resolution.
 */
export function generateMelodicPhrase(
  genreId: string,
  harmony: HarmonicContext,
  rng: SeededRNG,
  opts?: { totalBars?: number; meter?: MeterSpec }
): MelodicPhraseResult {
  const meter = opts?.meter ?? { beatsPerBar: 4, beatUnit: 4 };
  const barTicks = ticksPerBar(meter);
  const totalBars = Math.max(2, opts?.totalBars ?? 8);
  const motifBars: 1 | 2 = totalBars >= 4 ? 2 : 1;

  const motif = generateMotif(genreId, harmony, rng, {
    id: 'motif-lead-a',
    bars: motifBars,
    meter,
  });

  const notes: NoteEvent[] = [];
  const blockTicks = motif.bars * barTicks;
  const maxTick = totalBars * barTicks;

  for (let start = 0, blockIdx = 0; start < maxTick; start += blockTicks, blockIdx++) {
    const isLastBlock = start + blockTicks >= maxTick;
    if (blockIdx === 0) {
      // Bar 1-2: pure statement of motif
      for (const n of motif.notes) {
        if (n.startTick + start < maxTick) notes.push({ ...n, startTick: n.startTick + start });
      }
    } else if (isLastBlock) {
      // Final phrase block: cadential resolution back to tonic/chord tone
      notes.push(
        ...buildResponsePhrase(motif, harmony, start, rng, {
          strategy: 'resolve-cadence',
          meter,
        }).filter((n) => n.startTick < maxTick)
      );
    } else if (blockIdx % 2 === 1) {
      // Response block answering the opening statement
      notes.push(
        ...buildResponsePhrase(motif, harmony, start, rng, {
          strategy: rng.pick(['transpose-step', 'tail-answer', 'contour-shift']),
          meter,
        }).filter((n) => n.startTick < maxTick)
      );
    } else {
      // Re-state motif to anchor listener memory
      for (const n of motif.notes) {
        if (n.startTick + start < maxTick) {
          notes.push({ ...n, startTick: n.startTick + start });
        }
      }
    }
  }

  // Deduplicate exact start ticks keeping the higher-velocity event
  const byTick = new Map<number, NoteEvent>();
  for (const n of notes) {
    const prev = byTick.get(n.startTick);
    if (!prev || n.velocity >= prev.velocity) byTick.set(n.startTick, n);
  }
  const cleaned = Array.from(byTick.values()).sort((a, b) => a.startTick - b.startTick);

  // Trim overlapping durations slightly for clean articulation
  for (let i = 0; i < cleaned.length - 1; i++) {
    const cur = cleaned[i];
    const next = cleaned[i + 1];
    if (cur.startTick + cur.durationTicks > next.startTick) {
      cur.durationTicks = Math.max(8, next.startTick - cur.startTick - 1);
    }
  }

  return { motif, notes: cleaned };
}
