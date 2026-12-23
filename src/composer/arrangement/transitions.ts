import type { SeededRNG } from '../../utils/prng';
import type { SongSectionNode, TransitionEvent, TransitionKind } from './types';

function chooseTransitionKind(
  from: SongSectionNode,
  to: SongSectionNode,
  rng: SeededRNG
): TransitionKind | null {
  const rising = to.energy > from.energy + 0.08;
  const falling = to.energy < from.energy - 0.1;

  if (to.role === 'hook' || to.role === 'climax') {
    if (from.role === 'lift') return rng.pick(['riser', 'silence', 'drum-fill']);
    return rng.pick(['drum-fill', 'rhythmic-dropout', 'pickup']);
  }
  if (to.role === 'breakdown') {
    return rng.pick(['downlifter', 'harmonic-transition', 'instrument-handoff']);
  }
  if (to.role === 'lift') {
    return rng.pick(['pickup', 'motif-pickup', 'drum-fill']);
  }
  if (to.role === 'outro') {
    return falling ? 'downlifter' : 'harmonic-transition';
  }
  if (rising) {
    return rng.chance(0.75) ? rng.pick(['drum-fill', 'pickup']) : null;
  }
  // Avoid adding unnecessary fills at every single low-contrast boundary
  return rng.chance(0.4) ? 'instrument-handoff' : null;
}

/**
 * Generates explicit, non-overlapping transition events at intentional section
 * boundaries ahead of playback so the real-time scheduler never guesses fills.
 */
export function generateTransitions(
  sections: SongSectionNode[],
  barTicks: number,
  rng: SeededRNG
): TransitionEvent[] {
  const transitions: TransitionEvent[] = [];
  let lastEndTick = -1;

  for (let i = 0; i < sections.length - 1; i++) {
    const from = sections[i];
    const to = sections[i + 1];
    const kind = chooseTransitionKind(from, to, rng);
    if (!kind) continue;

    const boundaryTick = (from.startBar + from.bars) * barTicks;
    const durationTicks =
      kind === 'riser' || kind === 'downlifter'
        ? Math.min(from.bars * barTicks, barTicks * 2)
        : kind === 'silence'
        ? Math.round(barTicks * 0.25)
        : kind === 'drum-fill' || kind === 'pickup' || kind === 'motif-pickup'
        ? Math.min(barTicks, Math.round(barTicks * 0.5))
        : Math.round(barTicks * 0.75);

    const startTick = Math.max(from.startBar * barTicks, boundaryTick - durationTicks);
    // Prevent accidental overlaps between consecutive transition events
    if (startTick < lastEndTick) continue;

    const targetChannel =
      kind === 'riser' || kind === 'downlifter' || kind === 'reverse-accent'
        ? 'sfx'
        : kind === 'motif-pickup'
        ? 'lead'
        : kind === 'harmonic-transition'
        ? 'perc'
        : 'click';

    transitions.push({
      id: `tr-${i + 1}-${from.id}-${to.id}`,
      kind,
      fromSectionId: from.id,
      toSectionId: to.id,
      startTick,
      durationTicks: Math.max(12, boundaryTick - startTick),
      targetChannel,
      intensity: Number(Math.max(0.35, Math.min(1, (from.energy + to.energy) * 0.55)).toFixed(2)),
      resolvesAtTick: boundaryTick,
    });
    lastEndTick = boundaryTick;
  }

  return transitions;
}
