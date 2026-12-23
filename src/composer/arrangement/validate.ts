import { ticksPerBar } from '../context';
import { MAX_ARRANGEMENT_BARS, lengthBoundsForMode } from './forms';
import type {
  ArrangementPlan,
  ArrangementValidationIssue,
  ArrangementValidationReport,
} from './types';

/**
 * Validates structural and musical properties of a Phase 4 ArrangementPlan.
 * Automated checks confirm timeline integrity and arc shape; human listening
 * remains the final benchmark for emotional pacing.
 */
export function validateArrangementPlan(plan: ArrangementPlan): ArrangementValidationReport {
  const errors: ArrangementValidationIssue[] = [];
  const warnings: ArrangementValidationIssue[] = [];
  const barTicks = ticksPerBar(plan.meter);

  if (plan.schemaVersion !== 1) {
    errors.push({ severity: 'error', code: 'BAD_SCHEMA', message: `Expected schemaVersion 1.` });
  }
  if (!Array.isArray(plan.sections) || plan.sections.length === 0) {
    errors.push({ severity: 'error', code: 'NO_SECTIONS', message: 'ArrangementPlan must contain at least one section.' });
    return {
      valid: false,
      errors,
      warnings,
      stats: {
        totalBars: 0,
        sectionCount: 0,
        transitionCount: 0,
        automationCount: 0,
        energyRange: 0,
        uniqueClipIds: 0,
        peakSectionCount: 0,
        secondPeakDeveloped: false,
      },
    };
  }

  // 1. Song length checks
  const [minModeBars, maxModeBars] = lengthBoundsForMode(plan.lengthMode);
  if (plan.totalBars > MAX_ARRANGEMENT_BARS) {
    errors.push({ severity: 'error', code: 'EXCEEDS_MAX_BARS', message: `totalBars (${plan.totalBars}) exceeds ${MAX_ARRANGEMENT_BARS}.` });
  }
  if (plan.totalBars < minModeBars || plan.totalBars > maxModeBars) {
    warnings.push({
      severity: 'warning',
      code: 'MODE_LENGTH_BOUNDS',
      message: `totalBars (${plan.totalBars}) outside typical ${plan.lengthMode} range [${minModeBars}, ${maxModeBars}].`,
    });
  }

  // 2. Contiguous section boundaries & clip uniqueness
  let expectedBar = 0;
  const sectionMap = new Map<string, (typeof plan.sections)[number]>();
  const uniqueClipIds = new Set<string>();
  let minEnergy = 1;
  let maxEnergy = 0;

  for (const sec of plan.sections) {
    if (sectionMap.has(sec.id)) {
      errors.push({ severity: 'error', code: 'DUPLICATE_SECTION', message: `Duplicate section ID "${sec.id}".` });
    }
    sectionMap.set(sec.id, sec);
    if (sec.startBar !== expectedBar) {
      errors.push({
        severity: 'error',
        code: 'SECTION_BOUNDARY_GAP',
        message: `Section "${sec.id}" starts at bar ${sec.startBar}, expected ${expectedBar}.`,
      });
    }
    if (sec.bars < 1) {
      errors.push({ severity: 'error', code: 'BAD_SECTION_BARS', message: `Section "${sec.id}" must be >= 1 bar.` });
    }
    if (sec.clips.length === 0) {
      errors.push({ severity: 'error', code: 'EMPTY_CLIPS', message: `Section "${sec.id}" has zero clip references.` });
    }
    for (const c of sec.clips) uniqueClipIds.add(c.clipId);
    minEnergy = Math.min(minEnergy, sec.energy);
    maxEnergy = Math.max(maxEnergy, sec.energy);
    expectedBar += sec.bars;
  }

  if (expectedBar !== plan.totalBars) {
    errors.push({
      severity: 'error',
      code: 'TOTAL_BARS_MISMATCH',
      message: `Declared totalBars (${plan.totalBars}) does not match summed section bars (${expectedBar}).`,
    });
  }

  // 3. Energy contrast check (must not be a flat constant loop)
  const energyRange = Number((maxEnergy - minEnergy).toFixed(3));
  if (plan.sections.length >= 3 && energyRange < 0.25) {
    errors.push({
      severity: 'error',
      code: 'FLAT_ENERGY_ARC',
      message: `Energy range (${energyRange}) is too flat; sections lack meaningful contrast.`,
    });
  }

  // 4. Peak / second peak development check
  const peaks = plan.sections.filter((s) => s.role === 'hook' || s.role === 'climax');
  let secondPeakDeveloped = peaks.length < 2;
  if (peaks.length >= 2) {
    const first = peaks[0];
    const second = peaks[peaks.length - 1];
    const opsDiffer = second.developmentOps.join(',') !== first.developmentOps.join(',');
    const clipsDiffer = second.clips.some((c, i) => c.clipId !== first.clips[i]?.clipId);
    secondPeakDeveloped = opsDiffer || clipsDiffer;
    if (!secondPeakDeveloped) {
      warnings.push({
        severity: 'warning',
        code: 'STATIC_SECOND_PEAK',
        message: 'Second peak repeats the first peak without variation.',
      });
    }
  }

  // 5. Transition continuity & non-overlap checks
  const totalTicks = plan.totalBars * barTicks;
  const sortedTr = [...plan.transitions].sort((a, b) => a.startTick - b.startTick);
  for (let i = 0; i < sortedTr.length; i++) {
    const tr = sortedTr[i];
    if (!sectionMap.has(tr.fromSectionId) || !sectionMap.has(tr.toSectionId)) {
      errors.push({ severity: 'error', code: 'BAD_TRANSITION_REF', message: `Transition "${tr.id}" references unknown section.` });
    }
    if (tr.startTick < 0 || tr.resolvesAtTick > totalTicks) {
      errors.push({ severity: 'error', code: 'TRANSITION_BOUNDS', message: `Transition "${tr.id}" extends outside song bounds.` });
    }
    if (i > 0 && tr.startTick < sortedTr[i - 1].resolvesAtTick) {
      errors.push({
        severity: 'error',
        code: 'TRANSITION_OVERLAP',
        message: `Transition "${tr.id}" overlaps preceding transition "${sortedTr[i - 1].id}".`,
      });
    }
  }

  // 6. Automation bounds check
  for (const auto of plan.automation) {
    if (auto.startTick < 0 || auto.startTick + auto.durationTicks > totalTicks) {
      errors.push({
        severity: 'error',
        code: 'AUTOMATION_BOUNDS',
        message: `Automation "${auto.id}" extends outside song bounds.`,
      });
    }
    if (auto.points.some((pt) => pt.value < 0 || pt.value > 1)) {
      errors.push({
        severity: 'error',
        code: 'AUTOMATION_VALUE',
        message: `Automation "${auto.id}" contains value outside [0..1].`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      totalBars: plan.totalBars,
      sectionCount: plan.sections.length,
      transitionCount: plan.transitions.length,
      automationCount: plan.automation.length,
      energyRange,
      uniqueClipIds: uniqueClipIds.size,
      peakSectionCount: peaks.length,
      secondPeakDeveloped,
    },
  };
}
