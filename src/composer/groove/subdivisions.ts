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
    case 'footwork-grid': {
      // Juke/footwork: broken 8ths with quick 16th answers and deliberate holes.
      for (const s of [0, 2, 4, 6, 8, 10, 12, 14]) {
        if (rng.chance(0.78)) closedSteps.push({ step: s, vel: s % 4 === 0 ? 0.68 : 0.54 });
      }
      for (const s of [3, 5, 7, 11, 13, 15]) {
        if (rng.chance(0.42)) closedSteps.push({ step: s, vel: 0.44, ratchet: rng.chance(0.24) ? 2 : 1 });
      }
      break;
    }
    case 'breakcore-chopped': {
      // Breakcore: dense but non-uniform 16ths, chopped gaps, and short ratchet bursts.
      for (let s = 0; s < 16; s++) {
        const anchorNeighbour = [3, 7, 11, 15].includes(s);
        const probability = anchorNeighbour ? 0.78 : 0.56;
        if (rng.chance(probability)) {
          const ratchet = rng.chance(0.22) ? 4 : rng.chance(0.34) ? 2 : 1;
          closedSteps.push({ step: s, vel: s % 4 === 2 ? 0.72 : 0.42 + rng.range(0, 0.16), ratchet });
        }
      }
      break;
    }
    case 'electro-syncopated': {
      // Electro: clocked 8th-note pulse with syncopated 16th pickups.
      for (const s of [0, 2, 4, 6, 8, 10, 12, 14]) {
        if (!snareSteps.has(s) || rng.chance(0.5)) {
          closedSteps.push({ step: s, vel: s % 4 === 0 ? 0.64 : 0.54 });
        }
      }
      for (const s of [3, 7, 11, 15]) {
        if (rng.chance(0.55)) closedSteps.push({ step: s, vel: 0.4, ratchet: s === 15 && rng.chance(0.3) ? 2 : 1 });
      }
      break;
    }
    case 'trap-ratchet': {
      // Trap: sparse 8ths punctuated by deliberate 16th/32nd hat rolls.
      for (let s = 0; s < 16; s += 2) {
        if (rng.chance(0.76)) {
          const ratchet = [6, 7, 14, 15].includes(s) && rng.chance(0.62)
            ? (rng.chance(0.56) ? 2 : 4) : 1;
          closedSteps.push({ step: s, vel: s % 4 === 0 ? 0.62 : 0.48, ratchet });
        }
      }
      for (const s of [3, 7, 11, 15]) {
        if (rng.chance(0.26)) closedSteps.push({ step: s, vel: 0.36, ratchet: rng.chance(0.5) ? 2 : 1 });
      }
      break;
    }
    case 'straight-pop': {
      // Synthpop: dependable 8th-note pulse, dynamics rather than random density.
      for (let s = 0; s < 16; s += 2) {
        closedSteps.push({ step: s, vel: s % 4 === 0 ? 0.68 : 0.54 });
      }
      break;
    }
    case 'industrial-stutter': {
      // Industrial: rigid pulse repeatedly interrupted by short stutters and dead air.
      for (const s of [0, 2, 4, 6, 8, 10, 12, 14]) {
        if (rng.chance(0.7)) closedSteps.push({ step: s, vel: s % 4 === 0 ? 0.72 : 0.5 });
      }
      for (const s of [1, 5, 9, 13, 15]) {
        if (rng.chance(0.38)) closedSteps.push({ step: s, vel: 0.42, ratchet: rng.chance(0.4) ? 3 : 2 });
      }
      break;
    }
    case 'acid-electro': {
      // Acid electro: offbeat ticks plus sequenced 16th-note flickers.
      for (const s of [2, 6, 10, 14]) closedSteps.push({ step: s, vel: 0.7 });
      for (const s of [1, 3, 5, 7, 9, 11, 13, 15]) {
        if (rng.chance(0.5)) closedSteps.push({ step: s, vel: 0.42, ratchet: rng.chance(0.18) ? 2 : 1 });
      }
      break;
    }
    case 'lofi-house': {
      // Lo-fi house: warm 8ths, gentle gaps, and light shuffled ghost taps.
      const gap = rng.pick([6, 14, -1]);
      for (let s = 0; s < 16; s += 2) {
        if (s !== gap) closedSteps.push({ step: s, vel: s % 4 === 0 ? 0.58 : 0.46 });
      }
      for (const s of [3, 7, 11, 15]) {
        if (rng.chance(0.18)) closedSteps.push({ step: s, vel: 0.32 });
      }
      break;
    }
    case 'microsound-pulse': {
      // Sparse clocked ticks with mathematically regular gaps and occasional micro-bursts.
      const cells = [0, 2, 3, 5, 7, 8, 10, 11, 13, 15];
      for (const s of cells) {
        const probability = s % 4 === 0 ? 0.86 : 0.32;
        if (rng.chance(probability)) {
          closedSteps.push({
            step: s,
            vel: s % 4 === 0 ? 0.52 : 0.28 + rng.range(0, 0.1),
            ratchet: rng.chance(0.16) ? 2 : 1,
          });
        }
      }
      break;
    }
    case 'sparse-organic': {
      // Forest psy: small, irregular high-frequency details around the straight pulse.
      for (const s of [2, 6, 10, 14]) {
        if (rng.chance(0.82)) closedSteps.push({ step: s, vel: 0.62 });
      }
      for (let s = 1; s < 16; s += 2) {
        if (rng.chance(0.22)) closedSteps.push({ step: s, vel: 0.34 });
      }
      break;
    }
    case 'four-on-floor-tight': {
      // Tight club/pop hats: consistent offbeat 8ths with restrained quarter accents.
      for (const s of [2, 6, 10, 14]) closedSteps.push({ step: s, vel: 0.68 });
      for (const s of [0, 4, 8, 12]) {
        if (rng.chance(0.22)) closedSteps.push({ step: s, vel: 0.42 });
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
