import type { Section as ArrangementSection } from '../audio/arrangement';
import { ALL_CHANNELS, STEP_COUNT_MAX, createEmptySteps } from '../data/constants';
import type { ChannelId, StepCell, StudioPatch } from '../types';
import { SCALE_INTERVALS, ticksPerStep } from './context';
import type { CompositionPlan, NoteEvent } from './types';

function collectRatioPalette(plan: CompositionPlan): number[] {
  const scale = SCALE_INTERVALS[plan.context.key.scale] ?? SCALE_INTERVALS.minor;
  return scale.slice(0, 7).map((st) => Number(Math.pow(2, st / 12).toFixed(4))).concat([2]);
}

function closestRatioIndex(pitchMidi: number, tonicMidi: number, ratios: number[]): number {
  const semitones = ((Math.round(pitchMidi) - tonicMidi) % 12 + 12) % 12;
  const targetRatio = Math.pow(2, semitones / 12);
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < ratios.length; i++) {
    const dist = Math.abs(ratios[i] - targetRatio);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function applyEventsToLane(
  lane: StepCell[],
  events: NoteEvent[],
  tonicMidi: number,
  ratios: number[],
  stepCount: 16 | 32
): void {
  const stepTicks = ticksPerStep();
  for (const ev of events) {
    const step = Math.floor(ev.startTick / stepTicks) % stepCount;
    if (step < 0 || step >= stepCount) continue;
    const cell = lane[step];
    const wasActive = cell.active;
    const clampedVel = Math.max(0.2, Math.min(1, ev.velocity));
    cell.active = true;
    cell.velocity = wasActive ? Math.max(cell.velocity, clampedVel) : clampedVel;
    cell.ratchet = ev.ratchet ?? 1;
    cell.ratioIndex = closestRatioIndex(ev.pitchMidi, tonicMidi, ratios);
  }
}

/**
 * Compiles one section's active clips from a CompositionPlan into the existing
 * 10-channel, 32-step StudioPatch grid so the current sequencer can inspect and
 * edit any section directly without duplicating playback state.
 */
export function compileSectionToPatterns(
  plan: CompositionPlan,
  sectionId: string,
  stepCount: 16 | 32 = 32
): { patterns: Record<ChannelId, StepCell[]>; intervalRatios: number[] } {
  const section = plan.sections.find((s) => s.id === sectionId) ?? plan.sections[0];
  const intervalRatios = collectRatioPalette(plan);
  const patterns = Object.fromEntries(
    ALL_CHANNELS.map((ch) => [ch, createEmptySteps(STEP_COUNT_MAX)])
  ) as Record<ChannelId, StepCell[]>;

  if (!section) return { patterns, intervalRatios };

  for (const partId of section.activePartIds) {
    const part = plan.parts.find((pt) => pt.id === partId);
    const clipId = section.clipRefs[partId];
    const clip = part?.clips.find((c) => c.id === clipId);
    if (!part || !clip) continue;

    for (const ev of clip.events) {
      const targetChannel: ChannelId = ev.channel ?? part.channel;
      if (!patterns[targetChannel]) continue;
      applyEventsToLane(patterns[targetChannel], [ev], plan.context.key.tonicMidi, intervalRatios, stepCount);
    }
  }

  return { patterns, intervalRatios };
}

/** Compiles CompositionPlan sections into legacy ArrangementPanel sections. */
export function compileArrangement(plan: CompositionPlan): ArrangementSection[] {
  return plan.sections.map((section) => {
    const activeChannels = new Set<ChannelId>();
    for (const partId of section.activePartIds) {
      const part = plan.parts.find((pt) => pt.id === partId);
      if (!part) continue;
      activeChannels.add(part.channel);
      const clipId = section.clipRefs[partId];
      const clip = part.clips.find((c) => c.id === clipId);
      if (clip) {
        for (const ev of clip.events) {
          if (ev.channel) activeChannels.add(ev.channel);
        }
      }
    }
    const off = ALL_CHANNELS.filter((ch) => !activeChannels.has(ch));
    return { name: section.name, bars: section.lengthBars, off };
  });
}

/**
 * Projects a CompositionPlan onto a StudioPatch while preserving the canonical
 * `compositionPlan` object and all user synthesis/visual/export settings.
 */
export function compilePlanToStudioPatch(
  plan: CompositionPlan,
  basePatch: StudioPatch,
  focusedSectionId?: string
): StudioPatch {
  const stepCount: 16 | 32 = basePatch.stepCount === 16 ? 16 : 32;
  const { patterns, intervalRatios } = compileSectionToPatterns(
    plan,
    focusedSectionId ?? plan.sections[0]?.id ?? '',
    stepCount
  );

  return {
    ...basePatch,
    genre: plan.generator.genreId,
    kit: plan.context.kit,
    seed: plan.generator.seed,
    bpm: plan.context.bpm,
    swing: plan.context.swing,
    intervalRatios,
    patterns,
    arrangement: compileArrangement(plan),
    compositionPlan: plan,
  };
}
