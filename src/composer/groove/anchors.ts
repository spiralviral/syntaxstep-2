import type { SeededRNG } from '../../utils/prng';
import { ticksPerStep } from '../context';
import type { GrooveGrammar, RhythmEvent } from './types';

function dedupeSorted(steps: number[]): number[] {
  return Array.from(new Set(steps)).filter((s) => s >= 0 && s < 16).sort((a, b) => a - b);
}

/**
 * Stage 2 — Anchor generation.
 * Builds protected genre-defining kick and snare landmarks for a single bar
 * before any subdivision, ghost, or ornamental layer is added.
 */
export function generateBarAnchors(
  grammar: GrooveGrammar,
  rng: SeededRNG,
  barIndex: number,
  barTicks: number
): { kick: RhythmEvent[]; snare: RhythmEvent[] } {
  const stepTicks = ticksPerStep();
  const baseTick = barIndex * barTicks;

  const kickSteps = [...grammar.kickAnchors];
  const targetKicks = rng.int(grammar.kickMinPerBar, grammar.kickMaxPerBar);
  const optionalPool = [...grammar.kickOptionalPool].filter((s) => !kickSteps.includes(s));

  // Weighted kick selection favoring stylistically musical syncopations
  while (kickSteps.length < targetKicks && optionalPool.length > 0) {
    // Avoid back-to-back crowding with existing snares except in break-oriented genres
    const idx = rng.int(0, optionalPool.length - 1);
    const candidate = optionalPool.splice(idx, 1)[0];
    if (grammar.profileId === 'ukg' && grammar.snareAnchors.includes(candidate)) continue;
    if (grammar.profileId === 'hip-hop' && grammar.snareAnchors.includes(candidate)) continue;
    kickSteps.push(candidate);
  }

  const snareSteps = [...grammar.snareAnchors];
  if (grammar.snareOptionalPool.length > 0 && rng.chance(0.32)) {
    snareSteps.push(rng.pick(grammar.snareOptionalPool));
  }

  const kick: RhythmEvent[] = dedupeSorted(kickSteps).map((step) => {
    const isAnchor = grammar.kickAnchors.includes(step);
    return {
      tick: baseTick + step * stepTicks,
      velocity: isAnchor ? 0.96 : 0.88,
      microOffset: 0,
      probability: 1,
      articulation: isAnchor ? 'accent' : 'normal',
      anchor: isAnchor,
      durationTicks: stepTicks * 2,
    };
  });

  const snare: RhythmEvent[] = dedupeSorted(snareSteps).map((step) => {
    const isAnchor = grammar.snareAnchors.includes(step);
    return {
      tick: baseTick + step * stepTicks,
      velocity: isAnchor ? 0.92 : 0.78,
      microOffset: 0,
      probability: 1,
      articulation: isAnchor ? 'accent' : 'normal',
      anchor: isAnchor,
      durationTicks: stepTicks,
    };
  });

  return { kick, snare };
}
