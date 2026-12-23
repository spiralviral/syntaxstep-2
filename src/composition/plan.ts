import type { ChannelId, HarmonicPlan, StepCell, StudioPatch } from '../types';
import { ALL_CHANNELS, createEmptySteps } from '../data/constants';
import { getArrangement } from '../audio/arrangement';

export const COMPOSITION_PLAN_FORMAT = 'SYNTAXSTEP_COMPOSITION_PLAN' as const;
export const COMPOSITION_PLAN_VERSION = 1 as const;
export const COMPOSITION_PPQ = 96;
export const TICKS_PER_STEP = COMPOSITION_PPQ / 4;
export const STEPS_PER_BAR = 16;
export const TICKS_PER_BAR = TICKS_PER_STEP * STEPS_PER_BAR;

export interface CompositionNote {
  id: string;
  channel: ChannelId;
  startTick: number;
  durationTicks: number;
  durationMs: number;
  velocity: number;
  ratchet: StepCell['ratchet'];
  pitch: { kind: 'ratio'; ratioIndex: number; ratio: number };
}

export interface CompositionPart {
  channel: ChannelId;
  instrument: string | null;
  muted: boolean;
  solo: boolean;
  probability: number;
  events: CompositionNote[];
}

export interface CompositionSection {
  id: string;
  name: string;
  startBar: number;
  bars: number;
  mutedChannels: ChannelId[];
  clipIds: string[];
}

export interface CompositionClipEvent extends CompositionNote {
  sourceEventId: string;
  sourceBar: number;
  sectionBar: number;
  fill: boolean;
}

export interface CompositionClip {
  id: string;
  sectionId: string;
  channel: ChannelId;
  startTick: number;
  durationTicks: number;
  events: CompositionClipEvent[];
}

export interface CompositionPlan {
  format: typeof COMPOSITION_PLAN_FORMAT;
  version: typeof COMPOSITION_PLAN_VERSION;
  generatorVersion: number | null;
  seed: string;
  genre: string;
  bpm: number;
  meter: { numerator: 4; denominator: 4 };
  ppq: typeof COMPOSITION_PPQ;
  stepCount: 16 | 32;
  cycleBars: 1 | 2;
  cycleTicks: number;
  songBars: number;
  songTicks: number;
  intervalRatios: number[];
  parts: Record<ChannelId, CompositionPart>;
  harmony: HarmonicPlan | null;
  sections: CompositionSection[];
  clips: CompositionClip[];
  /** null preserves the legacy meaning: use the genre's default arrangement. */
  arrangementOverride: Array<{ name: string; bars: number; off: ChannelId[] }> | null;
}

function durationFor(patch: StudioPatch, channel: ChannelId): number {
  const synth = patch.synth;
  switch (channel) {
    case 'sub': return synth.sub.decayMs;
    case 'click': return synth.click.decayMs;
    case 'tone': return synth.tone.gateMs;
    case 'noise': return synth.noise.decayMs;
    case 'grain': return synth.grain.grainMs;
    case 'byte': return synth.byte.bass ? synth.byte.bass.gate * (60_000 / patch.bpm / 4) : synth.byte.durationMs;
    case 'perc': return synth.perc.decayMs;
    case 'lead': return synth.lead.gateMs;
    case 'arp': return synth.arp.gateMs;
    case 'sfx': return synth.sfx.durationMs;
  }
}

function durationTicks(durationMs: number, bpm: number): number {
  const millisecondsPerTick = 60_000 / bpm / COMPOSITION_PPQ;
  return Math.max(1, Math.round(durationMs / millisecondsPerTick));
}

function createPart(patch: StudioPatch, channel: ChannelId): CompositionPart {
  const voice = patch.synth[channel];
  const durationMs = durationFor(patch, channel);
  const events: CompositionNote[] = [];

  for (let step = 0; step < patch.stepCount; step++) {
    const cell = patch.patterns[channel][step];
    if (!cell?.active) continue;
    const ratioIndex = cell.ratioIndex % patch.intervalRatios.length;
    events.push({
      id: `${channel}:${step}`,
      channel,
      startTick: step * TICKS_PER_STEP,
      durationTicks: durationTicks(durationMs, patch.bpm),
      durationMs,
      velocity: cell.velocity,
      ratchet: cell.ratchet,
      pitch: {
        kind: 'ratio',
        ratioIndex,
        ratio: patch.intervalRatios[ratioIndex] ?? 1,
      },
    });
  }

  return {
    channel,
    instrument: voice.instrument ?? null,
    muted: voice.muted,
    solo: voice.solo,
    probability: voice.probability,
    events,
  };
}


type ArrangementMood = 'intro' | 'outro' | 'build' | 'break' | 'verse' | 'full';

function arrangementMood(name: string): ArrangementMood {
  const value = name.toLowerCase();
  if (/intro|open/.test(value)) return 'intro';
  if (/outro|fade/.test(value)) return 'outro';
  if (/build|lift|switch/.test(value)) return 'build';
  if (/break|bridge/.test(value)) return 'break';
  if (/verse/.test(value)) return 'verse';
  return 'full';
}

function includeArrangementEvent(mood: ArrangementMood, channel: ChannelId, step: number): boolean {
  if (mood === 'intro' || mood === 'outro') {
    if (['lead', 'arp', 'sfx', 'grain', 'noise'].includes(channel)) return false;
    if ((channel === 'tone' || channel === 'perc') && step % 2 === 1) return false;
  }
  if (mood === 'verse') {
    if (channel === 'sfx') return false;
    if (channel === 'tone' && step % 4 === 3) return false;
  }
  if (mood === 'break' && channel === 'sfx' && step % 2 === 1) return false;
  return true;
}

function arrangementVelocity(mood: ArrangementMood, sectionBar: number, sectionBars: number): number {
  const progress = (sectionBar + 1) / Math.max(1, sectionBars);
  if (mood === 'intro') return 0.58 + progress * 0.3;
  if (mood === 'outro') return 0.92 - progress * 0.28;
  if (mood === 'build') return 0.6 + progress * 0.4;
  if (mood === 'break') return 0.76;
  if (mood === 'verse') return 0.88;
  return 1;
}

function createArrangementClips(
  parts: Record<ChannelId, CompositionPart>,
  sections: CompositionSection[],
  cycleBars: 1 | 2
): { sections: CompositionSection[]; clips: CompositionClip[] } {
  const clips: CompositionClip[] = [];
  const plannedSections = sections.map((section) => {
    const mood = arrangementMood(section.name);
    const clipIds: string[] = [];

    for (const channel of ALL_CHANNELS) {
      if (section.mutedChannels.includes(channel)) continue;
      const events: CompositionClipEvent[] = [];
      const sourceEvents = parts[channel].events;

      for (let sectionBar = 0; sectionBar < section.bars; sectionBar++) {
        const sourceBar = sectionBar % cycleBars;
        const velocityScale = arrangementVelocity(mood, sectionBar, section.bars);
        const fillBar = (mood === 'build' || mood === 'full') &&
          ((sectionBar + 1) % 4 === 0 || sectionBar === section.bars - 1);

        for (const event of sourceEvents) {
          if (Math.floor(event.startTick / TICKS_PER_BAR) !== sourceBar) continue;
          const localTick = event.startTick % TICKS_PER_BAR;
          const localStep = Math.floor(localTick / TICKS_PER_STEP);
          if (!includeArrangementEvent(mood, channel, localStep)) continue;

          const fill = fillBar &&
            (channel === 'click' || channel === 'perc') &&
            localStep >= 12;
          const ratchet: StepCell['ratchet'] = fill
            ? (localStep >= 14 ? 3 : 2)
            : event.ratchet;

          events.push({
            ...event,
            id: `${section.id}:bar${sectionBar}:${event.id}`,
            sourceEventId: event.id,
            sourceBar,
            sectionBar,
            fill,
            startTick: (section.startBar + sectionBar) * TICKS_PER_BAR + localTick,
            velocity: Math.max(0.1, Math.min(1, event.velocity * velocityScale)),
            ratchet,
          });
        }
      }

      if (events.length === 0) continue;
      events.sort((left, right) => left.startTick - right.startTick);
      const id = `${section.id}:${channel}`;
      clipIds.push(id);
      clips.push({
        id,
        sectionId: section.id,
        channel,
        startTick: section.startBar * TICKS_PER_BAR,
        durationTicks: section.bars * TICKS_PER_BAR,
        events,
      });
    }

    return { ...section, clipIds };
  });

  return { sections: plannedSections, clips };
}

export function createCompositionPlan(patch: StudioPatch): CompositionPlan {
  let startBar = 0;
  const sections = getArrangement(patch).map((section, index) => {
    const planned = {
      id: `section:${index + 1}`,
      name: section.name,
      startBar,
      bars: section.bars,
      mutedChannels: [...section.off],
      clipIds: [],
    };
    startBar += section.bars;
    return planned;
  });

  const parts = Object.fromEntries(
    ALL_CHANNELS.map((channel) => [channel, createPart(patch, channel)])
  ) as Record<ChannelId, CompositionPart>;
  const arrangement = createArrangementClips(parts, sections, patch.stepCount === 32 ? 2 : 1);
  const songBars = sections.reduce((total, section) => total + section.bars, 0);

  return {
    format: COMPOSITION_PLAN_FORMAT,
    version: COMPOSITION_PLAN_VERSION,
    generatorVersion: patch.generatorVersion ?? null,
    seed: patch.seed,
    genre: patch.genre ?? 'unknown',
    bpm: patch.bpm,
    meter: { numerator: 4, denominator: 4 },
    ppq: COMPOSITION_PPQ,
    stepCount: patch.stepCount,
    cycleBars: patch.stepCount === 32 ? 2 : 1,
    cycleTicks: patch.stepCount * TICKS_PER_STEP,
    songBars,
    songTicks: songBars * TICKS_PER_BAR,
    intervalRatios: [...patch.intervalRatios],
    parts,
    harmony: patch.harmony ? {
      ...patch.harmony,
      progression: patch.harmony.progression.map((chord) => ({
        ...chord,
        chordToneRatioIndices: [...chord.chordToneRatioIndices] as [number, number, number],
      })),
    } : null,
    sections: arrangement.sections,
    clips: arrangement.clips,
    arrangementOverride: patch.arrangement === undefined
      ? null
      : patch.arrangement.map((section) => ({ ...section, off: [...section.off] })),
  };
}

function assertPlan(plan: CompositionPlan): void {
  if (plan.format !== COMPOSITION_PLAN_FORMAT || plan.version !== COMPOSITION_PLAN_VERSION) {
    throw new Error('Unsupported composition plan format or version.');
  }
  if (plan.ppq !== COMPOSITION_PPQ || plan.meter.numerator !== 4 || plan.meter.denominator !== 4) {
    throw new Error('This compiler currently supports 96 PPQ in 4/4 only.');
  }
  if (plan.stepCount !== 16 && plan.stepCount !== 32) {
    throw new Error('Composition plan step count must be 16 or 32.');
  }
  if (!Number.isFinite(plan.bpm) || plan.bpm < 40 || plan.bpm > 240) {
    throw new Error('Composition plan BPM is outside the supported range.');
  }
  if (plan.cycleBars !== plan.stepCount / STEPS_PER_BAR) {
    throw new Error('Composition cycle bar count does not match its step count.');
  }
  if (plan.cycleTicks !== plan.stepCount * TICKS_PER_STEP) {
    throw new Error('Composition cycle tick length does not match its step count.');
  }
  if (!plan.intervalRatios.length || plan.intervalRatios.some((ratio) => !Number.isFinite(ratio) || ratio <= 0)) {
    throw new Error('Composition plan requires positive, finite pitch ratios.');
  }
  let expectedStartBar = 0;
  for (const section of plan.sections) {
    if (!Number.isInteger(section.bars) || section.bars < 1 || section.startBar !== expectedStartBar) {
      throw new Error(`Invalid section position or length for ${section.id}.`);
    }
    expectedStartBar += section.bars;
  }
  const expectedSongBars = plan.sections.reduce((total, section) => total + section.bars, 0);
  if (
    plan.songBars !== expectedSongBars ||
    plan.songTicks !== plan.songBars * TICKS_PER_BAR
  ) {
    throw new Error('Composition song timeline length does not match its sections.');
  }
  const clipById = new Map<string, CompositionClip>();
  for (const clip of plan.clips) {
    if (clipById.has(clip.id)) throw new Error(`Duplicate arrangement clip ${clip.id}.`);
    clipById.set(clip.id, clip);
    const section = plan.sections.find((item) => item.id === clip.sectionId);
    if (
      !section ||
      !section.clipIds.includes(clip.id) ||
      section.mutedChannels.includes(clip.channel) ||
      clip.startTick !== section.startBar * TICKS_PER_BAR ||
      clip.durationTicks !== section.bars * TICKS_PER_BAR ||
      clip.events.length === 0
    ) {
      throw new Error(`Invalid arrangement clip ${clip.id}.`);
    }
    for (const event of clip.events) {
      if (
        event.channel !== clip.channel ||
        event.startTick < clip.startTick ||
        event.startTick >= clip.startTick + clip.durationTicks ||
        !Number.isInteger(event.sourceBar) ||
        event.sourceBar < 0 ||
        event.sourceBar >= plan.cycleBars ||
        !Number.isInteger(event.sectionBar) ||
        event.sectionBar < 0 ||
        event.sectionBar >= section.bars ||
        typeof event.fill !== 'boolean' ||
        !event.sourceEventId
      ) {
        throw new Error(`Invalid event in arrangement clip ${clip.id}.`);
      }
    }
  }
  for (const section of plan.sections) {
    if (
      new Set(section.clipIds).size !== section.clipIds.length ||
      section.clipIds.some((id) => clipById.get(id)?.sectionId !== section.id)
    ) {
      throw new Error(`Invalid clip references in section ${section.id}.`);
    }
  }
  if (plan.harmony !== null) {
    if (
      plan.harmony.version !== 1 ||
      !Number.isFinite(plan.harmony.rootFrequencyHz) ||
      plan.harmony.rootFrequencyHz <= 0 ||
      plan.harmony.progression.length !== plan.cycleBars
    ) {
      throw new Error('Invalid harmony plan metadata.');
    }
    for (const [index, chord] of plan.harmony.progression.entries()) {
      const tones = chord.chordToneRatioIndices;
      if (
        chord.bar !== index ||
        !Number.isInteger(chord.rootRatioIndex) ||
        chord.rootRatioIndex < 0 ||
        chord.rootRatioIndex >= plan.intervalRatios.length ||
        tones.length !== 3 ||
        new Set(tones).size !== 3 ||
        !tones.includes(chord.rootRatioIndex) ||
        tones.some((tone) => !Number.isInteger(tone) || tone < 0 || tone >= plan.intervalRatios.length)
      ) {
        throw new Error(`Invalid harmony chord at bar ${index}.`);
      }
    }
  }
  if (plan.arrangementOverride !== null) {
    for (const section of plan.arrangementOverride) {
      if (!Number.isInteger(section.bars) || section.bars < 1) {
        throw new Error(`Invalid arrangement override section ${section.name}.`);
      }
    }
  }
  for (const channel of ALL_CHANNELS) {
    const part = plan.parts[channel];
    if (!part || part.channel !== channel) throw new Error(`Composition plan is missing part ${channel}.`);
    if (!Number.isFinite(part.probability) || part.probability < 0 || part.probability > 100) {
      throw new Error(`Invalid probability on composition part ${channel}.`);
    }
    const seenTicks = new Set<number>();
    for (const event of part.events) {
      if (event.channel !== channel) throw new Error(`Mismatched channel on event ${event.id}.`);
      if (!Number.isInteger(event.startTick) || event.startTick < 0 || event.startTick >= plan.cycleTicks || event.startTick % TICKS_PER_STEP !== 0) {
        throw new Error(`Invalid start tick in ${channel} event ${event.id}.`);
      }
      if (seenTicks.has(event.startTick)) throw new Error(`Duplicate event at tick ${event.startTick} in ${channel}.`);
      seenTicks.add(event.startTick);
      if (!Number.isInteger(event.durationTicks) || event.durationTicks < 1 || !Number.isFinite(event.durationMs) || event.durationMs <= 0) {
        throw new Error(`Invalid duration in ${channel} event ${event.id}.`);
      }
      if (!Number.isFinite(event.velocity) || event.velocity < 0 || event.velocity > 1) {
        throw new Error(`Invalid velocity in ${channel} event ${event.id}.`);
      }
      if (![1, 2, 3, 4].includes(event.ratchet)) {
        throw new Error(`Invalid ratchet in ${channel} event ${event.id}.`);
      }
      if (!Number.isInteger(event.pitch.ratioIndex) || event.pitch.ratioIndex < 0 || event.pitch.ratioIndex >= plan.intervalRatios.length) {
        throw new Error(`Invalid ratio index in ${channel} event ${event.id}.`);
      }
      if (event.pitch.kind !== 'ratio' || event.pitch.ratio !== plan.intervalRatios[event.pitch.ratioIndex]) {
        throw new Error(`Pitch ratio does not match scale index in ${channel} event ${event.id}.`);
      }
    }
  }
}

export function compileCompositionPlan(plan: CompositionPlan, template: StudioPatch): StudioPatch {
  assertPlan(plan);
  const patterns = Object.fromEntries(
    ALL_CHANNELS.map((channel) => {
      const empty = createEmptySteps();
      const source = template.patterns[channel] ?? [];
      for (let step = plan.stepCount; step < empty.length; step++) {
        if (source[step]) empty[step] = { ...source[step] };
      }
      return [channel, empty];
    })
  ) as Record<ChannelId, StepCell[]>;

  for (const channel of ALL_CHANNELS) {
    for (const event of plan.parts[channel].events) {
      const step = event.startTick / TICKS_PER_STEP;
      patterns[channel][step] = {
        active: true,
        velocity: event.velocity,
        ratchet: event.ratchet,
        ratioIndex: event.pitch.ratioIndex,
      };
    }
  }

  return {
    ...template,
    seed: plan.seed,
    generatorVersion: plan.generatorVersion ?? undefined,
    genre: plan.genre === 'unknown' ? template.genre : plan.genre,
    bpm: plan.bpm,
    stepCount: plan.stepCount,
    intervalRatios: [...plan.intervalRatios],
    patterns,
    harmony: plan.harmony ? {
      ...plan.harmony,
      progression: plan.harmony.progression.map((chord) => ({
        ...chord,
        chordToneRatioIndices: [...chord.chordToneRatioIndices] as [number, number, number],
      })),
    } : undefined,
    arrangement: plan.arrangementOverride === null
      ? undefined
      : plan.arrangementOverride.map((section) => ({ ...section, off: [...section.off] })),
  };
}
