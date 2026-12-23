import type { SeededRNG } from '../../utils/prng';
import { ticksPerStep } from '../context';
import type { GrooveGrammar, GrooveRole, GrooveRoles, RhythmEvent } from './types';

const ALL_ROLES: GrooveRole[] = [
  'kick',
  'snare',
  'closedHat',
  'openHat',
  'ghost',
  'percussion',
  'bassPulse',
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function shapeRoleVelocity(
  event: RhythmEvent,
  role: GrooveRole,
  grammar: GrooveGrammar,
  rng: SeededRNG,
  barIndex: number,
  barsPerPhrase: number,
  barTicks: number
): RhythmEvent {
  const [bandMin, bandMax] = grammar.velocityBands[role];
  const stepTicks = ticksPerStep();
  const tickInBar = ((event.tick % barTicks) + barTicks) % barTicks;
  const stepInBar = Math.round(tickInBar / stepTicks) % 16;

  // Phrase lift: slightly brighter energy entering turnarounds (bar 4 / final bar)
  const phraseLift =
    barsPerPhrase >= 4 && (barIndex === 3 || barIndex === barsPerPhrase - 1) ? 0.03 : 0;

  let shaped = event.velocity;

  switch (role) {
    case 'kick': {
      const accent = stepInBar === 0 ? 0.06 : stepInBar % 4 === 0 ? 0.03 : -0.02;
      shaped += accent + rng.range(-0.02, 0.02);
      break;
    }
    case 'snare': {
      const backbeat = event.anchor ? 0.04 : -0.06;
      const fillLift = event.articulation === 'fill' ? -0.05 : 0;
      shaped += backbeat + fillLift + rng.range(-0.025, 0.02);
      break;
    }
    case 'closedHat': {
      const pulseContour =
        stepInBar % 4 === 2 ? 0.06 : stepInBar % 2 === 0 ? 0.01 : -0.07;
      const ratchetSoften = (event.ratchet ?? 1) > 1 ? -0.04 : 0;
      shaped += pulseContour + ratchetSoften + rng.range(-0.04, 0.04);
      break;
    }
    case 'openHat': {
      shaped += (stepInBar % 4 === 2 ? 0.04 : -0.02) + rng.range(-0.03, 0.03);
      break;
    }
    case 'ghost': {
      // Strictly protect ghost ceiling below primary kick/snare anchor floors
      const anchorFloor = Math.min(grammar.velocityBands.kick[0], grammar.velocityBands.snare[0]);
      const safeGhostMax = Math.min(bandMax, anchorFloor - 0.14);
      const val = clamp(event.velocity + rng.range(-0.03, 0.03), bandMin, Math.max(bandMin, safeGhostMax));
      return { ...event, velocity: Number(val.toFixed(3)) };
    }
    case 'percussion': {
      shaped += (stepInBar % 2 === 1 ? -0.03 : 0.03) + rng.range(-0.04, 0.04);
      break;
    }
    case 'bassPulse': {
      const artBoost =
        event.articulation === 'accent' ? 0.05 : event.articulation === 'sidechained' ? -0.05 : 0;
      shaped += artBoost + rng.range(-0.02, 0.02);
      break;
    }
  }

  const finalVel = clamp(shaped + phraseLift, bandMin, bandMax);
  return { ...event, velocity: Number(finalVel.toFixed(3)) };
}

/**
 * Stage 5B — Velocity dynamics.
 * Applies rhythmic accent hierarchies, alternating hat contour, phrase lift,
 * and enforces genre velocity bands so ghost notes never overpower anchors.
 */
export function applyVelocityDynamics(
  roles: GrooveRoles,
  grammar: GrooveGrammar,
  rng: SeededRNG,
  barIndex: number,
  barsPerPhrase: number,
  barTicks: number
): GrooveRoles {
  const next = {} as GrooveRoles;
  for (const role of ALL_ROLES) {
    next[role] = roles[role].map((ev) =>
      shapeRoleVelocity(ev, role, grammar, rng, barIndex, barsPerPhrase, barTicks)
    );
  }
  return next;
}
