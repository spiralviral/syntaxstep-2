import type { SeededRNG } from '../../utils/prng';
import { ticksPerStep } from '../context';
import type { GrooveGrammar, RhythmEvent } from './types';

function makeEvent(
  tick: number,
  articulation: RhythmEvent['articulation'],
  velocity: number,
  durationTicks: number,
  ratchet: 1 | 2 | 3 | 4 = 1
): RhythmEvent {
  return { tick, velocity, microOffset: 0, probability: 1, articulation, durationTicks, ratchet };
}

/**
 * Stage 3A — Subdivision generation.
 * Generates hi-hats and auxiliary percussion from genre rhythmic vocabularies
 * rather than independent random coin flips, preserving intentional gaps.
 */
export function generateBarSubdivisions(
  grammar: GrooveGrammar,
  rng: SeededRNG,
  barIndex: number,
  barTicks: number,
  kickSteps: Set<number>,
  snareSteps: Set<number>
): { closedHat: RhythmEvent[]; openHat: RhythmEvent[]; percussion: RhythmEvent[] } {
  const stepTicks = ticksPerStep();
  const baseTick = barIndex * barTicks;
  const closedSteps: Array<{ step: number; ratchet?: 1 | 2 | 3 | 4; vel: number }> = [];
  const openSteps: number[] = [];

  switch (grammar.hatStyle) {
    case 'swung-8': {
      // Strong 8th-note foundation with breathing room & occasional pickup double
      const gapStep = rng.chance(0.55) ? rng.pick([6, 14]) : -1;
      for (let s = 0; s < 16; s += 2) {
        if (s === gapStep) continue;
        const vel = s % 4 === 0 ? 0.72 : 0.56;
        closedSteps.push({ step: s, vel });
      }
      if (rng.chance(0.45)) closedSteps.push({ step: 15, vel: 0.48, ratchet: rng.chance(0.35) ? 2 : 1 });
      if (rng.chance(0.45)) closedSteps.push({ step: rng.pick([3, 7, 11]), vel: 0.46 });
      break;
    }
    case 'shuffled-16': {
      // Skipping 2-step / UKG hat vocabulary answering the syncopated kick
      for (let s = 0; s < 16; s++) {
        if (snareSteps.has(s) && rng.chance(0.4)) continue;
        if (s % 2 === 0 || rng.chance(0.58)) {
          const vel = s % 4 === 2 ? 0.74 : s % 2 === 0 ? 0.58 : 0.48;
          closedSteps.push({ step: s, vel, ratchet: s === 15 && rng.chance(0.28) ? 2 : 1 });
        }
      }
      break;
    }
    case 'offbeat-house': {
      // Clean offbeat pulse with restrained shaker ticks
      for (const s of [2, 6, 10, 14]) {
        closedSteps.push({ step: s, vel: 0.72 });
      }
      for (const s of [0, 3, 7, 11, 15]) {
        if (rng.chance(0.52)) closedSteps.push({ step: s, vel: 0.46 });
      }
      break;
    }
    case 'rolling-dnb': {
      // Crisp 8th foundation filled with tight 16th responses between snare hits
      for (let s = 0; s < 16; s += 2) closedSteps.push({ step: s, vel: s % 4 === 2 ? 0.76 : 0.62 });
      for (let s = 1; s < 16; s += 2) {
        if (rng.chance(0.68)) {
          closedSteps.push({ step: s, vel: 0.5, ratchet: s === 15 && rng.chance(0.35) ? 2 : 1 });
        }
      }
      break;
    }
    case 'rolling-psy': {
      // Relentless forward-driving offbeat & 16th ticks while keeping kick downbeat clear
      for (let s = 0; s < 16; s++) {
        if (s % 4 === 0) continue;
        const isOffbeat = s % 4 === 2;
        if (isOffbeat || rng.chance(0.7)) {
          closedSteps.push({ step: s, vel: isOffbeat ? 0.74 : 0.52 });
        }
      }
      break;
    }
  }

  // Open hats placed selectively from genre pool, leaving space for closed hat phrasing
  const openTarget = Math.min(grammar.openHatMaxPerBar, grammar.openHatPool.length);
  const openPool = [...grammar.openHatPool];
  for (let i = 0; i < openTarget; i++) {
    if (grammar.hatStyle !== 'rolling-psy' && i > 0 && !rng.chance(0.55)) continue;
    if (openPool.length === 0) break;
    const pickIdx = rng.int(0, openPool.length - 1);
    openSteps.push(openPool.splice(pickIdx, 1)[0]);
  }
  const openSet = new Set(openSteps);

  const closedHat = closedSteps
    .filter((item) => !openSet.has(item.step))
    .sort((a, b) => a.step - b.step)
    .map((item) => makeEvent(baseTick + item.step * stepTicks, 'closed', item.vel, Math.round(stepTicks * 0.7), item.ratchet));

  const openHat = openSteps
    .sort((a, b) => a - b)
    .map((step) => makeEvent(baseTick + step * stepTicks, 'open', 0.72, stepTicks * 2));

  // Auxiliary percussion fills gaps left by kick & snare
  const percPool = grammar.percPool.filter((s) => !snareSteps.has(s));
  const percTarget = rng.int(1, Math.min(grammar.percMaxPerBar, Math.max(1, percPool.length)));
  const percSteps: number[] = [];
  for (let i = 0; i < percTarget && percPool.length > 0; i++) {
    // Slightly prefer steps that answer kick syncopations rather than stack directly on kick
    const preferred = percPool.filter((s) => !kickSteps.has(s));
    const source = preferred.length > 0 && rng.chance(0.7) ? preferred : percPool;
    const pick = rng.pick(source);
    percSteps.push(pick);
    const removeIdx = percPool.indexOf(pick);
    if (removeIdx >= 0) percPool.splice(removeIdx, 1);
  }
  const percussion = percSteps
    .sort((a, b) => a - b)
    .map((step) => makeEvent(baseTick + step * stepTicks, step % 2 === 1 ? 'rim' : 'normal', 0.62, stepTicks));

  return { closedHat, openHat, percussion };
}
