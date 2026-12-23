import type { SeededRNG } from '../../utils/prng';
import { ticksPerStep } from '../context';
import type { GrooveRole, GrooveRoles, RhythmEvent, TimingFeel } from './types';

const ALL_ROLES: GrooveRole[] = [
  'kick',
  'snare',
  'closedHat',
  'openHat',
  'ghost',
  'percussion',
  'bassPulse',
];

function computeSwingShift(stepInBar: number, timing: TimingFeel): number {
  const { subdivision, amount } = timing;
  if (amount <= 0 || subdivision === 'straight') return 0;

  if (subdivision === 'swing8') {
    // Delay offbeat 8ths (steps 2, 6, 10, 14) toward triplet feel (max ~10 ticks at 96 PPQ)
    return stepInBar % 4 === 2 ? amount * 9.5 : 0;
  }

  if (subdivision === 'swing16') {
    // Classic MPC-style delayed odd 16ths (max ~7.5 ticks at 96 PPQ)
    return stepInBar % 2 === 1 ? amount * 7.5 : 0;
  }

  // 'shuffle': strong 16th swing paired with a light offbeat 8th lean
  if (stepInBar % 2 === 1) return amount * 8.5;
  if (stepInBar % 4 === 2) return amount * 2.2;
  return 0;
}

function clampMicroOffset(value: number, limit: number): number {
  const rounded = Math.round(value);
  return Math.max(-limit, Math.min(limit, rounded));
}

function applyToEvent(
  event: RhythmEvent,
  role: GrooveRole,
  timing: TimingFeel,
  rng: SeededRNG,
  barTicks: number
): RhythmEvent {
  const stepTicks = ticksPerStep();
  const tickInBar = ((event.tick % barTicks) + barTicks) % barTicks;
  const stepInBar = Math.round(tickInBar / stepTicks) % 16;

  const feel = timing.laneFeel[role] ?? 0;
  const bias = timing.laneBiasTicks[role] ?? 0;
  const maxOffset = Math.max(0, timing.maxMicroOffsetTicks);

  // Protected anchors stay locked close to the grid so the genre pocket never smears
  if (event.anchor) {
    const anchorLimit = Math.min(2, maxOffset);
    const anchoredOffset =
      role === 'kick' && stepInBar % 4 === 0
        ? 0
        : clampMicroOffset(bias * Math.max(0.25, feel), anchorLimit);
    return { ...event, microOffset: anchoredOffset };
  }

  const swingTicks = computeSwingShift(stepInBar, timing) * feel;
  const jitter = timing.amount > 0 ? rng.range(-0.9, 0.9) * Math.max(0.35, feel) : 0;
  const totalOffset = swingTicks + bias + jitter;
  return {
    ...event,
    microOffset: clampMicroOffset(totalOffset, maxOffset),
  };
}

/**
 * Stage 5A — Pocket and microtiming.
 * Applies role-specific swing, ahead/behind-the-beat bias, and subtle humanization
 * while locking protected kick/snare anchors within safe bounds.
 */
export function applyTimingFeel(
  roles: GrooveRoles,
  timing: TimingFeel,
  rng: SeededRNG,
  barTicks: number
): GrooveRoles {
  const next = {} as GrooveRoles;
  for (const role of ALL_ROLES) {
    next[role] = roles[role].map((ev) => applyToEvent(ev, role, timing, rng, barTicks));
  }
  return next;
}
