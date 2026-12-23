import { isPitchInScale, ticksPerBar } from './context';
import type {
  CompositionPlan,
  NoteEvent,
  ValidationIssue,
  ValidationReport,
} from './types';
import { COMPOSITION_SCHEMA_VERSION, PPQ } from './types';

const MAX_NOTES_PER_BAR_PER_CLIP = 64;

function isFiniteIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function validateEvents(
  events: NoteEvent[],
  maxTick: number,
  path: string,
  errors: ValidationIssue[]
): void {
  const seen = new Set<string>();
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const p = `${path}[${i}]`;
    if (!isFiniteIn(ev.startTick, 0, maxTick - 1)) {
      errors.push({ severity: 'error', code: 'EVENT_START_RANGE', path: p, message: `startTick ${ev.startTick} out of range [0, ${maxTick - 1}].` });
    }
    if (!isFiniteIn(ev.durationTicks, 1, maxTick)) {
      errors.push({ severity: 'error', code: 'EVENT_DURATION_RANGE', path: p, message: `durationTicks ${ev.durationTicks} must be between 1 and ${maxTick}.` });
    }
    if (!isFiniteIn(ev.pitchMidi, 0, 127)) {
      errors.push({ severity: 'error', code: 'EVENT_PITCH_RANGE', path: p, message: `pitchMidi ${ev.pitchMidi} must be 0..127.` });
    }
    if (!isFiniteIn(ev.velocity, 0, 1)) {
      errors.push({ severity: 'error', code: 'EVENT_VELOCITY_RANGE', path: p, message: `velocity ${ev.velocity} must be 0..1.` });
    }
    if (ev.ratchet !== undefined && ![1, 2, 3, 4].includes(ev.ratchet)) {
      errors.push({ severity: 'error', code: 'EVENT_RATCHET', path: p, message: `ratchet ${ev.ratchet} must be 1..4.` });
    }
    const key = `${ev.channel ?? ''}:${ev.startTick}:${Math.round(ev.pitchMidi)}`;
    if (seen.has(key)) {
      errors.push({ severity: 'error', code: 'EVENT_DUPLICATE', path: p, message: `Duplicate event at tick ${ev.startTick} pitch ${ev.pitchMidi}.` });
    }
    seen.add(key);
  }
}

/**
 * Validates both structural invariants (throws-equivalent errors) and musical
 * quality warnings (register overlap, extreme density, out-of-scale notes,
 * missing fundamental parts).
 */
export function validateCompositionPlan(plan: unknown): ValidationReport {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) {
    errors.push({ severity: 'error', code: 'INVALID_PLAN', path: 'compositionPlan', message: 'CompositionPlan must be an object.' });
    return { valid: false, errors, warnings };
  }

  const p = plan as CompositionPlan;
  if (p.schemaVersion !== COMPOSITION_SCHEMA_VERSION) {
    errors.push({ severity: 'error', code: 'BAD_SCHEMA_VERSION', path: 'schemaVersion', message: `Expected schemaVersion ${COMPOSITION_SCHEMA_VERSION}.` });
  }
  if (p.ppq !== PPQ) {
    errors.push({ severity: 'error', code: 'BAD_PPQ', path: 'ppq', message: `Expected ppq ${PPQ}.` });
  }
  if (!p.generator || !p.generator.id || !p.generator.version || !p.generator.seed || !p.generator.genreId) {
    errors.push({ severity: 'error', code: 'MISSING_GENERATOR', path: 'generator', message: 'generator id, version, seed, and genreId are required.' });
  }
  if (!p.context || !isFiniteIn(p.context.bpm, 40, 240) || !isFiniteIn(p.context.swing, 0, 100)) {
    errors.push({ severity: 'error', code: 'BAD_CONTEXT', path: 'context', message: 'context requires valid bpm (40..240) and swing (0..100).' });
  }
  if (!p.context?.meter || !isFiniteIn(p.context.meter.beatsPerBar, 2, 12) || ![2, 4, 8, 16].includes(p.context.meter.beatUnit)) {
    errors.push({ severity: 'error', code: 'BAD_METER', path: 'context.meter', message: 'Invalid meter specification.' });
    return { valid: false, errors, warnings };
  }
  if (!p.context?.key || !isFiniteIn(p.context.key.tonicMidi, 0, 127) || !p.context.key.scale) {
    errors.push({ severity: 'error', code: 'BAD_KEY', path: 'context.key', message: 'Invalid key specification.' });
    return { valid: false, errors, warnings };
  }

  const barTicks = ticksPerBar(p.context.meter);

  if (!Array.isArray(p.parts) || p.parts.length === 0) {
    errors.push({ severity: 'error', code: 'NO_PARTS', path: 'parts', message: 'CompositionPlan must contain at least one part.' });
  }
  if (!Array.isArray(p.sections) || p.sections.length === 0) {
    errors.push({ severity: 'error', code: 'NO_SECTIONS', path: 'sections', message: 'CompositionPlan must contain at least one section.' });
  }
  if (errors.length > 0) return { valid: false, errors, warnings };

  const motifIds = new Set((p.motifs ?? []).map((m) => m.id));
  const partMap = new Map<string, (typeof p.parts)[number]>();
  const clipMap = new Map<string, { partId: string; lengthBars: number; events: NoteEvent[] }>();

  for (const part of p.parts) {
    if (partMap.has(part.id)) {
      errors.push({ severity: 'error', code: 'DUPLICATE_PART', path: `parts.${part.id}`, message: `Duplicate part ID "${part.id}".` });
    }
    partMap.set(part.id, part);
    if (part.register[0] > part.register[1]) {
      errors.push({ severity: 'error', code: 'BAD_REGISTER', path: `parts.${part.id}.register`, message: `Invalid register [${part.register[0]}, ${part.register[1]}].` });
    }
    for (const clip of part.clips) {
      if (clipMap.has(clip.id)) {
        errors.push({ severity: 'error', code: 'DUPLICATE_CLIP', path: `parts.${part.id}.clips.${clip.id}`, message: `Duplicate clip ID "${clip.id}".` });
      }
      if (clip.partId !== part.id) {
        errors.push({ severity: 'error', code: 'CLIP_PART_MISMATCH', path: `parts.${part.id}.clips.${clip.id}`, message: `Clip partId "${clip.partId}" does not match parent "${part.id}".` });
      }
      if (!isFiniteIn(clip.lengthBars, 1, 64)) {
        errors.push({ severity: 'error', code: 'CLIP_LENGTH', path: `parts.${part.id}.clips.${clip.id}`, message: `Clip lengthBars must be 1..64.` });
        continue;
      }
      if (clip.motifId && !motifIds.has(clip.motifId)) {
        warnings.push({ severity: 'warning', code: 'MISSING_MOTIF_REF', path: `parts.${part.id}.clips.${clip.id}.motifId`, message: `Motif "${clip.motifId}" not found in plan.motifs.` });
      }
      const maxTick = clip.lengthBars * barTicks;
      validateEvents(clip.events, maxTick, `parts.${part.id}.clips.${clip.id}.events`, errors);

      const density = clip.events.length / clip.lengthBars;
      if (density > MAX_NOTES_PER_BAR_PER_CLIP) {
        warnings.push({ severity: 'warning', code: 'EXTREME_DENSITY', path: `parts.${part.id}.clips.${clip.id}`, message: `Clip has ${density.toFixed(1)} notes/bar (limit ${MAX_NOTES_PER_BAR_PER_CLIP}).` });
      }
      if (part.role === 'bass' || part.role === 'lead' || part.role === 'arp') {
        const outOfScale = clip.events.filter((ev) => !isPitchInScale(ev.pitchMidi, p.context.key)).length;
        if (outOfScale > 0) {
          warnings.push({ severity: 'warning', code: 'OUT_OF_SCALE_NOTES', path: `parts.${part.id}.clips.${clip.id}`, message: `${outOfScale} note(s) fall outside ${p.context.key.scale}.` });
        }
      }
      clipMap.set(clip.id, { partId: part.id, lengthBars: clip.lengthBars, events: clip.events });
    }
  }

  // Check essential fundamental parts
  const rolesPresent = new Set(p.parts.map((part) => part.role));
  if (!rolesPresent.has('drums')) {
    warnings.push({ severity: 'warning', code: 'MISSING_DRUMS', path: 'parts', message: 'Plan has no drums part.' });
  }
  if (!rolesPresent.has('bass')) {
    warnings.push({ severity: 'warning', code: 'MISSING_BASS', path: 'parts', message: 'Plan has no bass part.' });
  }

  // Check register overlap between bass and lead
  const bassPart = p.parts.find((part) => part.role === 'bass');
  const leadPart = p.parts.find((part) => part.role === 'lead');
  if (bassPart && leadPart && bassPart.register[1] > leadPart.register[0]) {
    warnings.push({
      severity: 'warning',
      code: 'REGISTER_OVERLAP',
      path: 'parts',
      message: `Bass upper register (${bassPart.register[1]}) overlaps lead lower register (${leadPart.register[0]}).`,
    });
  }

  // Check section timeline continuity & non-empty clips
  let expectedBar = 0;
  for (let i = 0; i < p.sections.length; i++) {
    const sec = p.sections[i];
    const sp = `sections[${i}]`;
    if (!isFiniteIn(sec.startBar, 0, 512) || !isFiniteIn(sec.lengthBars, 1, 64)) {
      errors.push({ severity: 'error', code: 'BAD_SECTION_BOUNDS', path: sp, message: `Invalid startBar/lengthBars on section "${sec.name}".` });
      continue;
    }
    if (sec.startBar !== expectedBar) {
      errors.push({ severity: 'error', code: 'TIMELINE_GAP_OR_OVERLAP', path: sp, message: `Section "${sec.name}" starts at bar ${sec.startBar}, expected ${expectedBar}.` });
    }
    expectedBar = sec.startBar + sec.lengthBars;

    if (sec.activePartIds.length === 0) {
      warnings.push({ severity: 'warning', code: 'EMPTY_SECTION', path: sp, message: `Section "${sec.name}" has no active parts.` });
    }
    for (const partId of sec.activePartIds) {
      if (!partMap.has(partId)) {
        errors.push({ severity: 'error', code: 'MISSING_PART_REF', path: `${sp}.activePartIds`, message: `Unknown part "${partId}".` });
      }
      const clipId = sec.clipRefs[partId];
      if (!clipId || !clipMap.has(clipId)) {
        errors.push({ severity: 'error', code: 'MISSING_CLIP_REF', path: `${sp}.clipRefs.${partId}`, message: `Missing or unknown clip "${String(clipId)}" for part "${partId}".` });
      } else if (clipMap.get(clipId)!.partId !== partId) {
        errors.push({ severity: 'error', code: 'WRONG_PART_CLIP', path: `${sp}.clipRefs.${partId}`, message: `Clip "${clipId}" does not belong to part "${partId}".` });
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}
