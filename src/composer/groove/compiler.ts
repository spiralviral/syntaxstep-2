import { ALL_CHANNELS, STEP_COUNT_MAX, createEmptySteps } from '../../data/constants';
import type { ChannelId, StepCell } from '../../types';
import { ticksPerBar, ticksPerStep } from '../context';
import type { Articulation, CompositionPart, NoteEvent } from '../types';
import type { GrooveArticulation, GrooveBlueprint, RhythmEvent } from './types';

function mapArticulation(art: GrooveArticulation): Articulation {
  switch (art) {
    case 'accent':
      return 'accent';
    case 'ghost':
      return 'ghost';
    case 'slide':
      return 'slide';
    case 'flam':
      return 'flam';
    case 'open':
      return 'open';
    case 'closed':
    case 'rim':
    case 'sidechained':
      return 'staccato';
    default:
      return 'normal';
  }
}

function applyLaneEvents(
  lane: StepCell[],
  offsetLane: number[],
  events: RhythmEvent[],
  windowStartTick: number,
  windowEndTick: number,
  stepTicks: number,
  stepCount: 16 | 32,
  ratioIndexOverride?: number
): void {
  for (const ev of events) {
    if (ev.tick < windowStartTick || ev.tick >= windowEndTick) continue;
    const step = Math.floor((ev.tick - windowStartTick) / stepTicks);
    if (step < 0 || step >= stepCount) continue;

    const cell = lane[step];
    const wasActive = cell.active;
    const clampedVel = Math.max(0.05, Math.min(1, ev.velocity));

    if (!wasActive || clampedVel >= cell.velocity) {
      cell.velocity = clampedVel;
      cell.ratchet = ev.ratchet ?? 1;
      if (ratioIndexOverride !== undefined) {
        cell.ratioIndex = ratioIndexOverride;
      }
      offsetLane[step] = ev.microOffset;
    }
    cell.active = true;
  }
}

/**
 * Compiles a GrooveBlueprint phrase window into the existing editable
 * 10-channel SYNTAXSTEP StepCell[] grid, plus parallel micro-offset data
 * (in 96-PPQ ticks) per channel without mutating engine playback code.
 */
export function compileGrooveToPatterns(
  blueprint: GrooveBlueprint,
  opts?: { startBar?: number; stepCount?: 16 | 32 }
): {
  patterns: Record<ChannelId, StepCell[]>;
  microOffsets: Partial<Record<ChannelId, number[]>>;
} {
  const stepCount: 16 | 32 = opts?.stepCount === 32 ? 32 : 16;
  const startBar = Math.max(0, opts?.startBar ?? 0);
  const barTicks = ticksPerBar(blueprint.meter);
  const stepTicks = ticksPerStep();
  const windowBars = stepCount / 16;
  const windowStartTick = startBar * barTicks;
  const windowEndTick = windowStartTick + windowBars * barTicks;

  const patterns = Object.fromEntries(
    ALL_CHANNELS.map((ch) => [ch, createEmptySteps(STEP_COUNT_MAX)])
  ) as Record<ChannelId, StepCell[]>;

  const offsetMap: Partial<Record<ChannelId, number[]>> = {
    sub: new Array<number>(stepCount).fill(0),
    click: new Array<number>(stepCount).fill(0),
    tone: new Array<number>(stepCount).fill(0),
    noise: new Array<number>(stepCount).fill(0),
    byte: new Array<number>(stepCount).fill(0),
    perc: new Array<number>(stepCount).fill(0),
  };

  applyLaneEvents(patterns.sub, offsetMap.sub!, blueprint.roles.kick, windowStartTick, windowEndTick, stepTicks, stepCount, 0);
  applyLaneEvents(patterns.click, offsetMap.click!, blueprint.roles.snare, windowStartTick, windowEndTick, stepTicks, stepCount, 0);
  applyLaneEvents(patterns.tone, offsetMap.tone!, blueprint.roles.closedHat, windowStartTick, windowEndTick, stepTicks, stepCount, 0);
  applyLaneEvents(patterns.tone, offsetMap.tone!, blueprint.roles.openHat, windowStartTick, windowEndTick, stepTicks, stepCount, 5);
  applyLaneEvents(patterns.noise, offsetMap.noise!, blueprint.roles.ghost, windowStartTick, windowEndTick, stepTicks, stepCount, 0);
  applyLaneEvents(patterns.byte, offsetMap.byte!, blueprint.roles.bassPulse, windowStartTick, windowEndTick, stepTicks, stepCount, 0);
  applyLaneEvents(patterns.perc, offsetMap.perc!, blueprint.roles.percussion, windowStartTick, windowEndTick, stepTicks, stepCount, 2);

  return { patterns, microOffsets: offsetMap };
}

function toNoteEvents(
  events: RhythmEvent[],
  pitchMidi: number,
  channel: ChannelId,
  defaultDurationTicks: number
): NoteEvent[] {
  return events.map((ev) => ({
    startTick: ev.tick,
    durationTicks: Math.max(1, ev.durationTicks ?? defaultDurationTicks),
    pitchMidi,
    velocity: Math.max(0.05, Math.min(1, ev.velocity)),
    articulation: mapArticulation(ev.articulation),
    channel,
    ...(ev.ratchet && ev.ratchet > 1 ? { ratchet: ev.ratchet } : {}),
  }));
}

/**
 * Compiles a GrooveBlueprint into Phase 1 CompositionPart[] records using
 * canonical 96-PPQ NoteEvents ready to embed inside a CompositionPlan.
 */
export function compileGrooveToParts(blueprint: GrooveBlueprint): CompositionPart[] {
  const stepTicks = ticksPerStep();
  const drumEvents: NoteEvent[] = [
    ...toNoteEvents(blueprint.roles.kick, 36, 'sub', stepTicks * 2),
    ...toNoteEvents(blueprint.roles.snare, 38, 'click', stepTicks),
    ...toNoteEvents(blueprint.roles.closedHat, 42, 'tone', Math.round(stepTicks * 0.7)),
    ...toNoteEvents(blueprint.roles.openHat, 46, 'tone', stepTicks * 2),
    ...toNoteEvents(blueprint.roles.ghost, 40, 'noise', Math.round(stepTicks * 0.55)),
  ].sort((a, b) => a.startTick - b.startTick);

  const bassEvents = toNoteEvents(blueprint.roles.bassPulse, 36, 'byte', stepTicks).sort(
    (a, b) => a.startTick - b.startTick
  );
  const percEvents = toNoteEvents(blueprint.roles.percussion, 56, 'perc', stepTicks).sort(
    (a, b) => a.startTick - b.startTick
  );

  return [
    {
      id: 'drums',
      role: 'drums',
      name: 'Drum Groove',
      channel: 'sub',
      register: [36, 76],
      clips: [
        {
          id: 'drums-groove',
          partId: 'drums',
          name: `${blueprint.profileId} drums`,
          lengthBars: blueprint.barsPerPhrase,
          events: drumEvents,
        },
      ],
    },
    {
      id: 'bass',
      role: 'bass',
      name: 'Bass Pulse',
      channel: 'byte',
      register: [28, 52],
      clips: [
        {
          id: 'bass-groove',
          partId: 'bass',
          name: `${blueprint.profileId} bass pulse`,
          lengthBars: blueprint.barsPerPhrase,
          events: bassEvents,
        },
      ],
    },
    {
      id: 'perc',
      role: 'perc',
      name: 'Auxiliary Percussion',
      channel: 'perc',
      register: [48, 84],
      clips: [
        {
          id: 'perc-groove',
          partId: 'perc',
          name: `${blueprint.profileId} perc`,
          lengthBars: blueprint.barsPerPhrase,
          events: percEvents,
        },
      ],
    },
  ];
}
