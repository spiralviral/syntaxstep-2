import type { SeededRNG } from '../../utils/prng';
import { ticksPerStep } from '../context';
import type { SeedStreams } from '../seedStreams';
import { generateBarAnchors } from './anchors';
import { generateBarGhosts } from './ghosts';
import { generateBarBassPulse } from './interlock';
import { generateBarSubdivisions } from './subdivisions';
import { applyTimingFeel } from './timing';
import type {
  GrooveGrammar,
  GrooveRole,
  GrooveRoles,
  GrooveVariation,
  GrooveVariationType,
  RhythmEvent,
} from './types';
import { applyVelocityDynamics } from './velocity';

const ALL_ROLES: GrooveRole[] = [
  'kick',
  'snare',
  'closedHat',
  'openHat',
  'ghost',
  'percussion',
  'bassPulse',
];

function emptyRoles(): GrooveRoles {
  return {
    kick: [],
    snare: [],
    closedHat: [],
    openHat: [],
    ghost: [],
    percussion: [],
    bassPulse: [],
  };
}

function stepSetFromEvents(events: RhythmEvent[], barTicks: number): Set<number> {
  const stepTicks = ticksPerStep();
  const out = new Set<number>();
  for (const ev of events) {
    const inBar = ((ev.tick % barTicks) + barTicks) % barTicks;
    out.add(Math.round(inBar / stepTicks) % 16);
  }
  return out;
}

function dedupeByTick(events: RhythmEvent[]): RhythmEvent[] {
  const byTick = new Map<number, RhythmEvent>();
  for (const ev of events) {
    const prev = byTick.get(ev.tick);
    if (!prev || ev.velocity > prev.velocity) {
      byTick.set(ev.tick, ev);
    }
  }
  return Array.from(byTick.values()).sort((a, b) => a.tick - b.tick);
}

function barLabelFor(barIndex: number, barsPerPhrase: number): {
  label: string;
  types: GrooveVariationType[];
  intensity: number;
  description: string;
} {
  if (barsPerPhrase === 2) {
    return barIndex === 0
      ? { label: 'Establish', types: ['accent'], intensity: 0.72, description: 'Core pocket anchor statement.' }
      : { label: 'Answer', types: ['displacement', 'ornament'], intensity: 0.86, description: 'Tail pickup and syncopated response.' };
  }
  if (barsPerPhrase === 4) {
    const arc = [
      { label: 'Establish', types: ['accent'] as GrooveVariationType[], intensity: 0.7, description: 'Core genre groove statement.' },
      { label: 'Answer', types: ['displacement', 'density'] as GrooveVariationType[], intensity: 0.78, description: 'Subtle offbeat answer and pocket shift.' },
      { label: 'Reinforce', types: ['accent', 'density'] as GrooveVariationType[], intensity: 0.84, description: 'Slightly richer hat/perc drive.' },
      { label: 'Fill', types: ['ornament', 'density', 'displacement'] as GrooveVariationType[], intensity: 0.96, description: 'Controlled bar-4 pickup and turnaround fill.' },
    ];
    return arc[barIndex] ?? arc[0];
  }
  const arc8 = [
    { label: 'Establish', types: ['accent'] as GrooveVariationType[], intensity: 0.7, description: 'Clean opening statement of the groove.' },
    { label: 'Answer', types: ['displacement'] as GrooveVariationType[], intensity: 0.76, description: 'Complementary syncopated tail response.' },
    { label: 'Reinforce', types: ['density', 'accent'] as GrooveVariationType[], intensity: 0.82, description: 'Reinforces core pulse with added propulsion.' },
    { label: 'Fill', types: ['ornament', 'density'] as GrooveVariationType[], intensity: 0.94, description: 'Mid-phrase rhythmic fill preserving anchors.' },
    { label: 'Refresh', types: ['displacement', 'accent'] as GrooveVariationType[], intensity: 0.75, description: 'Fresh rhythmic pickup opening the second half.' },
    { label: 'Develop', types: ['density', 'ornament'] as GrooveVariationType[], intensity: 0.88, description: 'Expands hat/ghost dialogue over steady anchors.' },
    { label: 'Reduce', types: ['density'] as GrooveVariationType[], intensity: 0.62, description: 'Pulls back ornamental layers to build tension.' },
    { label: 'Turnaround', types: ['ornament', 'density', 'displacement', 'accent'] as GrooveVariationType[], intensity: 0.98, description: 'Decisive phrase turnaround into bar 1.' },
  ];
  return arc8[barIndex] ?? arc8[0];
}

function cloneBar(roles: GrooveRoles, shiftTicks: number): GrooveRoles {
  const out = emptyRoles();
  for (const role of ALL_ROLES) {
    out[role] = roles[role].map((ev) => ({ ...ev, tick: ev.tick + shiftTicks }));
  }
  return out;
}

function appendOrReplaceEvent(events: RhythmEvent[], candidate: RhythmEvent): RhythmEvent[] {
  return dedupeByTick([...events, candidate]);
}

function applyBarVariation(
  bar: GrooveRoles,
  barIndex: number,
  barsPerPhrase: number,
  grammar: GrooveGrammar,
  fillsRng: SeededRNG,
  barTicks: number
): GrooveRoles {
  const stepTicks = ticksPerStep();
  const baseTick = barIndex * barTicks;
  const out = cloneBar(bar, 0);
  const spec = barLabelFor(barIndex, barsPerPhrase);

  // Answer / Refresh: add a modest tail pickup or displaced perc hit
  if (spec.label === 'Answer' || spec.label === 'Refresh') {
    const pickupStep = grammar.kickOptionalPool.length > 0 ? fillsRng.pick(grammar.kickOptionalPool) : 14;
    if (!grammar.snareAnchors.includes(pickupStep) && out.kick.length < grammar.kickMaxPerBar) {
      out.kick = appendOrReplaceEvent(out.kick, {
        tick: baseTick + pickupStep * stepTicks,
        velocity: grammar.velocityBands.kick[0],
        microOffset: 0,
        probability: 0.95,
        articulation: 'normal',
        durationTicks: stepTicks * 2,
      });
    }
    const percStep = 15;
    out.percussion = appendOrReplaceEvent(out.percussion, {
      tick: baseTick + percStep * stepTicks,
      velocity: grammar.velocityBands.percussion[1] * 0.92,
      microOffset: 0,
      probability: 0.9,
      articulation: 'rim',
      durationTicks: stepTicks,
    });
  }

  // Reinforce / Develop: enrich hats/ghosts while keeping anchor lane solid
  if (spec.label === 'Reinforce' || spec.label === 'Develop') {
    const extraHatStep = fillsRng.pick([3, 7, 11, 15]);
    const openSet = stepSetFromEvents(out.openHat, barTicks);
    if (!openSet.has(extraHatStep)) {
      out.closedHat = appendOrReplaceEvent(out.closedHat, {
        tick: baseTick + extraHatStep * stepTicks,
        velocity: grammar.velocityBands.closedHat[1] * 0.9,
        microOffset: 0,
        probability: 0.92,
        articulation: 'closed',
        ratchet: spec.label === 'Develop' && extraHatStep === 15 ? (['breakcore-chopped','trap-ratchet','industrial-stutter'].includes(grammar.hatStyle) ? 3 : 2) : 1,
        durationTicks: Math.round(stepTicks * 0.65),
      });
    }
    const ghostStep = fillsRng.pick(grammar.ghostPool.filter((s) => !grammar.snareAnchors.includes(s)));
    if (ghostStep !== undefined && !grammar.kickAnchors.includes(ghostStep)) {
      out.ghost = appendOrReplaceEvent(out.ghost, {
        tick: baseTick + ghostStep * stepTicks,
        velocity: grammar.velocityBands.ghost[1] * 0.92,
        microOffset: 0,
        probability: 0.88,
        articulation: 'ghost',
        durationTicks: Math.round(stepTicks * 0.55),
      });
    }
  }

  // Reduce: drop non-anchor ornaments for breathing room before turnaround
  if (spec.label === 'Reduce') {
    out.ghost = out.ghost.slice(0, Math.min(1, out.ghost.length));
    out.percussion = out.percussion.slice(0, Math.min(1, out.percussion.length));
    out.openHat = out.openHat.slice(0, 1);
    out.closedHat = out.closedHat.filter((ev) => {
      const step = Math.round(((ev.tick % barTicks) + barTicks) % barTicks / stepTicks) % 16;
      return step % 2 === 0;
    });
  }

  // Fill / Turnaround: add controlled snare/hat/perc turnaround on final beat without breaking anchors
  if (spec.label === 'Fill' || spec.label === 'Turnaround') {
    const isTurnaround = spec.label === 'Turnaround';
    const snareFillStep = isTurnaround ? 14 : 15;
    out.snare = appendOrReplaceEvent(out.snare, {
      tick: baseTick + snareFillStep * stepTicks,
      velocity: grammar.velocityBands.snare[0] * 0.92,
      microOffset: 0,
      probability: 0.95,
      articulation: 'fill',
      ratchet: isTurnaround ? 2 : 1,
      durationTicks: stepTicks,
    });
    if (isTurnaround && !grammar.kickAnchors.includes(15)) {
      out.closedHat = appendOrReplaceEvent(out.closedHat, {
        tick: baseTick + 15 * stepTicks,
        velocity: grammar.velocityBands.closedHat[1] * 0.86,
        microOffset: 0,
        probability: 1,
        articulation: 'closed',
        ratchet: ['rolling-dnb','rolling-psy','breakcore-chopped','trap-ratchet','industrial-stutter'].includes(grammar.hatStyle) ? 3 : 2,
        durationTicks: Math.round(stepTicks * 0.6),
      });
    }
    const ghostLead = 11;
    if (!grammar.snareAnchors.includes(ghostLead) && !grammar.kickAnchors.includes(ghostLead)) {
      out.ghost = appendOrReplaceEvent(out.ghost, {
        tick: baseTick + ghostLead * stepTicks,
        velocity: grammar.velocityBands.ghost[1] * 0.95,
        microOffset: 0,
        probability: 0.9,
        articulation: 'ghost',
        durationTicks: Math.round(stepTicks * 0.55),
      });
    }
  }

  return out;
}

/**
 * Stage 6 — Phrase development.
 * Generates a cohesive 2-, 4-, or 8-bar groove phrase from one core bar motif
 * using isolated deterministic streams (`groove`, `bass`, `fills`) so variation
 * feels intentional and musical rather than random re-rolling.
 */
export function developPhrase(
  grammar: GrooveGrammar,
  streams: SeedStreams,
  barTicks: number,
  barsPerPhrase: 2 | 4 | 8 = 8
): { roles: GrooveRoles; variations: GrooveVariation[] } {
  const grooveRng = streams.groove;
  const bassRng = streams.bass;
  const fillsRng = streams.fills;

  // Build the foundational bar-0 motif
  const baseAnchors = generateBarAnchors(grammar, grooveRng, 0, barTicks);
  const kickSteps0 = stepSetFromEvents(baseAnchors.kick, barTicks);
  const snareSteps0 = stepSetFromEvents(baseAnchors.snare, barTicks);
  const baseSubs = generateBarSubdivisions(grammar, grooveRng, 0, barTicks, kickSteps0, snareSteps0);
  const baseGhosts = generateBarGhosts(grammar, grooveRng, 0, barTicks, snareSteps0, kickSteps0);
  const baseBass = generateBarBassPulse(grammar, bassRng, 0, barTicks, kickSteps0, snareSteps0);

  const foundation: GrooveRoles = {
    kick: baseAnchors.kick,
    snare: baseAnchors.snare,
    closedHat: baseSubs.closedHat,
    openHat: baseSubs.openHat,
    ghost: baseGhosts,
    percussion: baseSubs.percussion,
    bassPulse: baseBass,
  };

  const combined = emptyRoles();
  const variations: GrooveVariation[] = [];

  for (let barIndex = 0; barIndex < barsPerPhrase; barIndex++) {
    const shifted = cloneBar(foundation, barIndex * barTicks);
    const varied =
      barIndex === 0
        ? shifted
        : applyBarVariation(shifted, barIndex, barsPerPhrase, grammar, fillsRng, barTicks);

    // Ensure bass respects any newly added bar variation kicks when suppressBassOnKick is enabled
    if (grammar.suppressBassOnKick && barIndex > 0) {
      const barKickSteps = stepSetFromEvents(varied.kick, barTicks);
      varied.bassPulse = varied.bassPulse.filter((ev) => {
        const step = Math.round((((ev.tick % barTicks) + barTicks) % barTicks) / ticksPerStep()) % 16;
        return !barKickSteps.has(step);
      });
      if (varied.bassPulse.length === 0) {
        varied.bassPulse = generateBarBassPulse(
          grammar,
          bassRng,
          barIndex,
          barTicks,
          barKickSteps,
          stepSetFromEvents(varied.snare, barTicks)
        );
      }
    }

    const timed = applyTimingFeel(varied, grammar.timing, grooveRng, barTicks);
    const dynamic = applyVelocityDynamics(timed, grammar, grooveRng, barIndex, barsPerPhrase, barTicks);

    for (const role of ALL_ROLES) {
      combined[role].push(...dedupeByTick(dynamic[role]));
    }

    const spec = barLabelFor(barIndex, barsPerPhrase);
    variations.push({
      barIndex,
      label: spec.label,
      types: spec.types,
      intensity: spec.intensity,
      description: spec.description,
    });
  }

  for (const role of ALL_ROLES) {
    combined[role] = dedupeByTick(combined[role]);
  }

  return { roles: combined, variations };
}
