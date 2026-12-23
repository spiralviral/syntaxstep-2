import type { SeededRNG } from '../../utils/prng';
import { ticksPerStep } from '../context';
import type { GrooveArticulation, GrooveGrammar, RhythmEvent } from './types';

interface BassDraft {
  step: number;
  lengthSteps: number;
  articulation: GrooveArticulation;
  vel: number;
}

function buildModeDrafts(
  grammar: GrooveGrammar,
  rng: SeededRNG,
  kickSteps: Set<number>,
  snareSteps: Set<number>
): BassDraft[] {
  const drafts: BassDraft[] = [];

  switch (grammar.bassMode) {
    case 'syncopated-gaps': {
      // Boom-bap / hip-hop: anchor around beat 1 or pick up into empty pockets
      drafts.push({ step: 0, lengthSteps: rng.chance(0.5) ? 3 : 2, articulation: 'accent', vel: 0.9 });
      for (const s of [3, 6, 7, 10, 11, 14]) {
        const weight = !kickSteps.has(s) && !snareSteps.has(s) ? 0.48 : kickSteps.has(s) ? 0.34 : 0.12;
        if (rng.chance(weight)) {
          drafts.push({
            step: s,
            lengthSteps: s === 14 ? 2 : rng.chance(0.4) ? 2 : 1,
            articulation: s === 3 || s === 11 ? 'slide' : 'normal',
            vel: s === 10 || s === 6 ? 0.84 : 0.76,
          });
        }
      }
      break;
    }
    case 'ukg-skip': {
      // UKG: buoyant offbeat / dotted-eighth skips leaving room for the kick
      const basePool = [2, 3, 6, 7, 10, 11, 14, 15];
      for (const s of basePool) {
        if (kickSteps.has(s)) continue;
        const prob = s === 2 || s === 6 || s === 10 ? 0.62 : 0.44;
        if (rng.chance(prob)) {
          drafts.push({
            step: s,
            lengthSteps: s === 14 || s === 6 ? 1 : rng.chance(0.35) ? 2 : 1,
            articulation: s % 4 === 2 ? 'accent' : rng.chance(0.25) ? 'slide' : 'normal',
            vel: s % 4 === 2 ? 0.88 : 0.74,
          });
        }
      }
      if (drafts.length < 2) {
        drafts.push({ step: 2, lengthSteps: 2, articulation: 'accent', vel: 0.86 });
        drafts.push({ step: 10, lengthSteps: 2, articulation: 'normal', vel: 0.82 });
      }
      break;
    }
    case 'offbeat-house': {
      // Classic house: strong offbeat pump between four-on-the-floor kicks
      for (const s of [2, 6, 10, 14]) {
        if (rng.chance(0.86)) {
          drafts.push({ step: s, lengthSteps: 2, articulation: 'accent', vel: 0.88 });
        }
      }
      for (const s of [3, 7, 11, 15]) {
        if (rng.chance(0.32)) {
          drafts.push({ step: s, lengthSteps: 1, articulation: 'sidechained', vel: 0.74 });
        }
      }
      break;
    }
    case 'reese-space': {
      // DnB: sparse sustained sub/reese phrases anchored between kick & snare hits
      const starters = [0, 2, 6, 10].filter((s) => !grammar.suppressBassOnKick || !kickSteps.has(s));
      if (starters.length > 0) {
        drafts.push({ step: starters[0], lengthSteps: rng.int(2, 4), articulation: 'accent', vel: 0.92 });
      }
      for (const s of [3, 6, 7, 10, 11, 14]) {
        if (kickSteps.has(s) && grammar.suppressBassOnKick) continue;
        if (rng.chance(s === 6 || s === 10 ? 0.56 : 0.3)) {
          drafts.push({
            step: s,
            lengthSteps: s === 14 ? 2 : rng.int(1, 3),
            articulation: rng.chance(0.4) ? 'slide' : 'normal',
            vel: s === 10 ? 0.88 : 0.8,
          });
        }
      }
      if (drafts.length === 0) {
        drafts.push({ step: 2, lengthSteps: 3, articulation: 'sidechained', vel: 0.88 });
      }
      break;
    }
    case 'rolling-16th': {
      // Psytrance: hypnotic K-B-B-B rolling 16th bassline suppressing step 0/4/8/12 under kicks
      for (let s = 0; s < 16; s++) {
        if (s % 4 === 0) continue;
        const pos = s % 4;
        const articulation: GrooveArticulation =
          pos === 1 ? 'sidechained' : pos === 2 ? 'accent' : 'normal';
        const vel = pos === 1 ? 0.76 : pos === 2 ? 0.9 : 0.84;
        drafts.push({ step: s, lengthSteps: 1, articulation, vel });
      }
      break;
    }
  }

  return drafts;
}

/**
 * Stage 4 — Bass/drum interlocking.
 * Generates bass rhythm impulses coordinated against kick and snare hits.
 * When `grammar.suppressBassOnKick` is true, coincident kick hits are cleared
 * or converted into clean pocket spaces to keep the low end punchy.
 */
export function generateBarBassPulse(
  grammar: GrooveGrammar,
  rng: SeededRNG,
  barIndex: number,
  barTicks: number,
  kickSteps: Set<number>,
  snareSteps: Set<number>
): RhythmEvent[] {
  const stepTicks = ticksPerStep();
  const baseTick = barIndex * barTicks;
  const [minVel, maxVel] = grammar.velocityBands.bassPulse;

  const rawDrafts = buildModeDrafts(grammar, rng, kickSteps, snareSteps);
  const byStep = new Map<number, BassDraft>();

  for (const draft of rawDrafts) {
    if (draft.step < 0 || draft.step >= 16) continue;
    if (grammar.suppressBassOnKick && kickSteps.has(draft.step)) continue;
    const prev = byStep.get(draft.step);
    if (!prev || draft.vel > prev.vel) {
      byStep.set(draft.step, draft);
    }
  }

  // Fallback ensures bass pulse never disappears entirely due to kick suppression
  if (byStep.size === 0) {
    const openOffbeat = [2, 6, 10, 14, 3, 7, 11, 15].find((s) => !kickSteps.has(s)) ?? 2;
    byStep.set(openOffbeat, {
      step: openOffbeat,
      lengthSteps: 2,
      articulation: 'sidechained',
      vel: Math.min(maxVel, 0.82),
    });
  }

  const ordered = Array.from(byStep.values()).sort((a, b) => a.step - b.step);
  return ordered.map((item, idx) => {
    const nextStep = idx < ordered.length - 1 ? ordered[idx + 1].step : 16;
    const maxLen = Math.max(1, nextStep - item.step);
    const lengthSteps = Math.min(item.lengthSteps, maxLen);
    const durationTicks = Math.max(Math.round(stepTicks * 0.65), lengthSteps * stepTicks - 2);
    const velocity = Number(Math.max(minVel, Math.min(maxVel, item.vel)).toFixed(3));
    return {
      tick: baseTick + item.step * stepTicks,
      velocity,
      microOffset: 0,
      probability: 1,
      articulation: item.articulation,
      durationTicks,
    };
  });
}
