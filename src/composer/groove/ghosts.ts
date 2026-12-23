import type { SeededRNG } from '../../utils/prng';
import { ticksPerStep } from '../context';
import type { GrooveGrammar, RhythmEvent } from './types';

/**
 * Stage 3B — Ghost note generation.
 * Places subtle low-velocity snare/rim ghost hits that answer primary snares
 * and fill rhythmic pockets without ever competing with genre anchors.
 */
export function generateBarGhosts(
  grammar: GrooveGrammar,
  rng: SeededRNG,
  barIndex: number,
  barTicks: number,
  snareSteps: Set<number>,
  kickSteps: Set<number>
): RhythmEvent[] {
  const stepTicks = ticksPerStep();
  const baseTick = barIndex * barTicks;
  const [minVel, maxVel] = grammar.velocityBands.ghost;
  const chosen = new Set<number>();

  // Candidate steps exclude protected kick/snare anchors to avoid clutter
  const candidates = grammar.ghostPool.filter(
    (step) => !snareSteps.has(step) && !grammar.kickAnchors.includes(step)
  );

  for (const step of candidates) {
    // Boost ghost likelihood right before or after a main snare for conversational feel
    const adjacentToSnare = snareSteps.has(step - 1) || snareSteps.has(step + 1);
    const kickConflict = kickSteps.has(step);
    let prob = grammar.ghostDensity;
    if (adjacentToSnare) prob = Math.min(0.92, prob * 1.35);
    if (kickConflict) prob *= 0.35;

    if (rng.chance(prob)) {
      chosen.add(step);
    }
  }

  // Ensure break-driven styles (DnB/UKG) don't sound sterile on sparse rolls
  if (
    chosen.size === 0 &&
    candidates.length > 0 &&
    (['rolling-dnb','shuffled-16','footwork-grid','breakcore-chopped','industrial-stutter'].includes(grammar.hatStyle))
  ) {
    const preferred = candidates.filter((s) => snareSteps.has(s - 1) || snareSteps.has(s + 1));
    chosen.add(rng.pick(preferred.length > 0 ? preferred : candidates));
  }

  return Array.from(chosen)
    .sort((a, b) => a - b)
    .map((step) => {
      const leadingIntoSnare = snareSteps.has(step + 1);
      const baseVel = leadingIntoSnare ? rng.range(minVel + 0.04, maxVel) : rng.range(minVel, maxVel - 0.04);
      const velocity = Number(Math.max(minVel, Math.min(maxVel, baseVel)).toFixed(3));
      return {
        tick: baseTick + step * stepTicks,
        velocity,
        microOffset: 0,
        probability: leadingIntoSnare ? 0.92 : 0.78,
        articulation: 'ghost',
        durationTicks: Math.round(stepTicks * 0.55),
      };
    });
}
