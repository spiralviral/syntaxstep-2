import { ticksPerBar, ticksPerStep } from '../context';
import { getGrooveGrammar } from './profiles';
import type {
  GrooveBlueprint,
  GrooveGrammar,
  GrooveRole,
  GrooveValidationIssue,
  GrooveValidationReport,
} from './types';

const ALL_ROLES: GrooveRole[] = [
  'kick',
  'snare',
  'closedHat',
  'openHat',
  'ghost',
  'percussion',
  'bassPulse',
];

function barStepSignature(blueprint: GrooveBlueprint, barIndex: number, barTicks: number): string {
  const stepTicks = ticksPerStep();
  const start = barIndex * barTicks;
  const end = start + barTicks;
  const parts: string[] = [];
  for (const role of ALL_ROLES) {
    const steps = blueprint.roles[role]
      .filter((ev) => ev.tick >= start && ev.tick < end)
      .map((ev) => `${Math.round((ev.tick - start) / stepTicks)}${ev.ratchet && ev.ratchet > 1 ? `x${ev.ratchet}` : ''}`);
    parts.push(`${role}:${steps.join(',')}`);
  }
  return parts.join('|');
}

/**
 * Validates structural and rhythmic integrity of a GrooveBlueprint against its
 * genre grammar. Automated checks confirm constraints, not subjective taste.
 */
export function validateGrooveBlueprint(
  blueprint: GrooveBlueprint,
  grammarInput?: GrooveGrammar
): GrooveValidationReport {
  const grammar = grammarInput ?? getGrooveGrammar(blueprint.profileId);
  const errors: GrooveValidationIssue[] = [];
  const warnings: GrooveValidationIssue[] = [];
  const barTicks = ticksPerBar(blueprint.meter);
  const stepTicks = ticksPerStep();
  const bars = Math.max(1, blueprint.barsPerPhrase);

  let totalEvents = 0;
  let maxAbsMicroOffset = 0;
  let ghostMaxVelocity = 0;
  let accentMinVelocity = 1;

  for (const role of ALL_ROLES) {
    const seenTicks = new Set<number>();
    for (const ev of blueprint.roles[role]) {
      totalEvents++;

      if (seenTicks.has(ev.tick)) {
        errors.push({
          severity: 'error',
          code: 'DUPLICATE_TICK',
          message: `Duplicate tick ${ev.tick} in role "${role}".`,
        });
      }
      seenTicks.add(ev.tick);

      if (ev.velocity < 0.05 || ev.velocity > 1) {
        errors.push({
          severity: 'error',
          code: 'VELOCITY_RANGE',
          message: `Velocity ${ev.velocity} out of [0.05..1] in role "${role}" at tick ${ev.tick}.`,
        });
      }

      const absOffset = Math.abs(ev.microOffset);
      if (absOffset > maxAbsMicroOffset) maxAbsMicroOffset = absOffset;
      if (absOffset > blueprint.timing.maxMicroOffsetTicks) {
        errors.push({
          severity: 'error',
          code: 'MICRO_OFFSET_BOUND',
          message: `microOffset ${ev.microOffset} exceeds limit ${blueprint.timing.maxMicroOffsetTicks} in role "${role}".`,
        });
      }

      if (ev.anchor && absOffset > 2) {
        errors.push({
          severity: 'error',
          code: 'ANCHOR_DRIFT',
          message: `Protected anchor in "${role}" at tick ${ev.tick} drifted by ${ev.microOffset} ticks.`,
        });
      }

      if (role === 'ghost' && ev.velocity > ghostMaxVelocity) {
        ghostMaxVelocity = ev.velocity;
      }
      if ((role === 'kick' || role === 'snare') && ev.anchor && ev.velocity < accentMinVelocity) {
        accentMinVelocity = ev.velocity;
      }
    }
  }

  // Check genre kick & snare anchors across every bar
  for (let b = 0; b < bars; b++) {
    const start = b * barTicks;
    const end = start + barTicks;
    const kickSteps = new Set(
      blueprint.roles.kick
        .filter((ev) => ev.tick >= start && ev.tick < end)
        .map((ev) => Math.round((ev.tick - start) / stepTicks))
    );
    const snareSteps = new Set(
      blueprint.roles.snare
        .filter((ev) => ev.tick >= start && ev.tick < end)
        .map((ev) => Math.round((ev.tick - start) / stepTicks))
    );

    for (const anchorStep of grammar.kickAnchors) {
      if (!kickSteps.has(anchorStep)) {
        errors.push({
          severity: 'error',
          code: 'MISSING_KICK_ANCHOR',
          message: `Bar ${b} missing required kick anchor at step ${anchorStep} for "${grammar.profileId}".`,
        });
      }
    }
    for (const anchorStep of grammar.snareAnchors) {
      if (!snareSteps.has(anchorStep)) {
        errors.push({
          severity: 'error',
          code: 'MISSING_SNARE_ANCHOR',
          message: `Bar ${b} missing required snare anchor at step ${anchorStep} for "${grammar.profileId}".`,
        });
      }
    }
  }

  // Ghost notes must remain strictly quieter than primary kick/snare accents
  if (blueprint.roles.ghost.length > 0 && ghostMaxVelocity >= accentMinVelocity) {
    errors.push({
      severity: 'error',
      code: 'GHOST_TOO_LOUD',
      message: `Ghost max velocity (${ghostMaxVelocity.toFixed(3)}) must be below anchor min velocity (${accentMinVelocity.toFixed(3)}).`,
    });
  }

  const eventsPerBar = totalEvents / bars;
  const [minDensity, maxDensity] = grammar.densityBounds;
  if (eventsPerBar < minDensity || eventsPerBar > maxDensity) {
    errors.push({
      severity: 'error',
      code: 'DENSITY_OUT_OF_BOUNDS',
      message: `Density ${eventsPerBar.toFixed(1)} events/bar outside [${minDensity}, ${maxDensity}] for "${grammar.profileId}".`,
    });
  }

  const signatures = new Set<string>();
  for (let b = 0; b < bars; b++) {
    signatures.add(barStepSignature(blueprint, b, barTicks));
  }
  if (bars >= 2 && signatures.size < 2) {
    errors.push({
      severity: 'error',
      code: 'NO_PHRASE_VARIATION',
      message: `Expected at least 2 unique bar signatures across ${bars} bars, got ${signatures.size}.`,
    });
  }

  if (blueprint.roles.bassPulse.length === 0) {
    warnings.push({
      severity: 'warning',
      code: 'EMPTY_BASS_PULSE',
      message: 'Groove blueprint produced zero bassPulse events.',
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      bars,
      eventsPerBar: Number(eventsPerBar.toFixed(2)),
      kickPerBar: Number((blueprint.roles.kick.length / bars).toFixed(2)),
      snarePerBar: Number((blueprint.roles.snare.length / bars).toFixed(2)),
      ghostMaxVelocity: Number(ghostMaxVelocity.toFixed(3)),
      accentMinVelocity: Number(accentMinVelocity.toFixed(3)),
      maxAbsMicroOffset,
      uniqueBarSignatures: signatures.size,
    },
  };
}
