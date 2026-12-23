import type { Section as LegacySection } from '../../audio/arrangement';
import { ALL_CHANNELS } from '../../data/constants';
import { ticksPerBar } from '../context';
import type { PitchedCompositionBundle } from '../pitchedPlan';
import { PPQ, type MeterSpec } from '../types';
import { transformClipEvents } from './development';
import { buildSongSections } from './structure';
import { buildDefaultPartRouting } from '../routing';
import { createSeedStreams } from '../seedStreams';
import type {
  ArrangementPlan,
  CompiledArrangementTimeline,
  CompiledTimelineEvent,
  SectionRole,
} from './types';

function inferRoleFromName(name: string): SectionRole {
  const low = name.toLowerCase();
  if (low.includes('intro') || low.includes('open')) return 'introduction';
  if (low.includes('build') || low.includes('lift') || low.includes('tension')) return 'lift';
  if (low.includes('break') || low.includes('bridge') || low.includes('cut') || low.includes('switch')) return 'breakdown';
  if (low.includes('drop 2') || low.includes('hook 2') || low.includes('final') || low.includes('peak 2')) return 'climax';
  if (low.includes('drop') || low.includes('hook') || low.includes('peak')) return 'hook';
  if (low.includes('verse') || low.includes('theme')) return 'verse';
  if (low.includes('outro') || low.includes('fade')) return 'outro';
  return 'establishment';
}

/**
 * Compiles a complete ArrangementPlan plus Phase 2+3 musical material into a
 * single ordered, deterministic event timeline ready for real-time playback,
 * seeking, previewing, and offline export.
 */
export function compileArrangementTimeline(
  plan: ArrangementPlan,
  bundle: PitchedCompositionBundle
): CompiledArrangementTimeline {
  const barTicks = ticksPerBar(plan.meter);
  const bpm = bundle.plan.context.bpm;
  const ticksPerSec = (PPQ * bpm) / 60;
  const totalTicks = plan.totalBars * barTicks;
  const totalDurationSec = Number((totalTicks / ticksPerSec).toFixed(3));
  const baseBars = bundle.groove.barsPerPhrase;

  const events: CompiledTimelineEvent[] = [];
  let seq = 0;

  // Map logical part IDs to their base NoteEvents and registers
  const partEventsMap: Record<string, { notes: typeof bundle.bassNotes; register: [number, number] }> = {
    drums: {
      notes: bundle.plan.parts.find((p) => p.id === 'drums')?.clips[0]?.events ?? [],
      register: [24, 96],
    },
    perc: {
      notes: bundle.plan.parts.find((p) => p.id === 'perc')?.clips[0]?.events ?? [],
      register: [36, 96],
    },
    bass: {
      notes: bundle.bassNotes,
      register: bundle.plan.parts.find((p) => p.id === 'bass')?.register ?? [28, 52],
    },
    chords: {
      notes: bundle.chordNotes,
      register: bundle.plan.parts.find((p) => p.id === 'chords')?.register ?? [48, 76],
    },
    lead: {
      notes: bundle.melodyNotes,
      register: bundle.plan.parts.find((p) => p.id === 'lead')?.register ?? [57, 84],
    },
    arp: {
      notes: bundle.arpNotes,
      register: bundle.plan.parts.find((p) => p.id === 'arp')?.register ?? [57, 84],
    },
  };

  for (const sec of plan.sections) {
    const sectionStartTick = sec.startBar * barTicks;

    for (const clipRef of sec.clips) {
      if (!clipRef.active) continue;
      const source = partEventsMap[clipRef.partId];
      if (!source || source.notes.length === 0) continue;

      const transformed = transformClipEvents(
        source.notes,
        baseBars,
        sec.bars,
        barTicks,
        clipRef.developmentOps,
        source.register,
        {
          octaveShift: clipRef.octaveShift ?? 0,
          densityScale: clipRef.densityScale ?? 1,
          seedOffset: sec.startBar,
        }
      );

      // Group chord pitches occurring at the exact same tick into polyphonic events
      if (clipRef.partId === 'chords') {
        const byTick = new Map<number, typeof transformed>();
        for (const n of transformed) {
          const list = byTick.get(n.startTick) ?? [];
          list.push(n);
          byTick.set(n.startTick, list);
        }
        for (const [localTick, group] of byTick.entries()) {
          events.push({
            id: `ev-${++seq}`,
            kind: 'chord',
            sectionId: sec.id,
            partId: clipRef.partId,
            channel: clipRef.channel,
            instrument: clipRef.instrument,
            startTick: sectionStartTick + localTick,
            durationTicks: group[0].durationTicks,
            pitchesMidi: group.map((n) => n.pitchMidi),
            velocity: group[0].velocity,
            articulation: group[0].articulation,
          });
        }
      } else {
        for (const n of transformed) {
          events.push({
            id: `ev-${++seq}`,
            kind: 'note',
            sectionId: sec.id,
            partId: clipRef.partId,
            channel: n.channel ?? clipRef.channel,
            instrument: clipRef.instrument,
            startTick: sectionStartTick + n.startTick,
            durationTicks: n.durationTicks,
            pitchesMidi: [n.pitchMidi],
            velocity: n.velocity,
            articulation: n.articulation,
          });
        }
      }
    }
  }

  // Embed explicit precomputed transition events
  for (const tr of plan.transitions) {
    events.push({
      id: `ev-tr-${tr.id}`,
      kind: 'transition',
      sectionId: tr.fromSectionId,
      partId: 'transitions',
      channel: tr.targetChannel,
      startTick: tr.startTick,
      durationTicks: tr.durationTicks,
      pitchesMidi: [],
      velocity: tr.intensity,
      transitionKind: tr.kind,
    });
  }

  events.sort((a, b) => a.startTick - b.startTick || a.kind.localeCompare(b.kind));

  return {
    schemaVersion: 1,
    genreId: plan.genreId,
    bpm,
    meter: plan.meter,
    barTicks,
    totalBars: plan.totalBars,
    totalTicks,
    totalDurationSec,
    playbackMode: plan.playback.mode,
    sections: plan.sections,
    events,
    automation: plan.automation,
  };
}

/** Migrates legacy `Section[]` (mute-list only) into an `ArrangementPlan` preserving `off` exclusions. */
export function legacySectionsToArrangementPlan(
  sections: LegacySection[],
  genreId = 'house',
  meter: MeterSpec = { beatsPerBar: 4, beatUnit: 4 }
): ArrangementPlan {
  const streams = createSeedStreams(`legacy-${genreId}`);
  const routing = buildDefaultPartRouting(genreId);
  const form = sections.map((sec) => ({
    role: inferRoleFromName(sec.name),
    name: sec.name,
    bars: Math.max(1, Math.round(sec.bars)),
  }));
  const nodes = buildSongSections(form, routing, 'motif-lead-a', streams.arrangement);

  // Preserve exact legacy channel mute exclusions on every migrated section
  for (let i = 0; i < nodes.length; i++) {
    const offSet = new Set(sections[i]?.off ?? []);
    for (const clip of nodes[i].clips) {
      if (offSet.has(clip.channel)) clip.active = false;
    }
  }

  return {
    schemaVersion: 1,
    genreId,
    seed: streams.masterSeed,
    lengthMode: 'standard',
    totalBars: nodes.reduce((sum, s) => sum + s.bars, 0),
    meter,
    sections: nodes,
    transitions: [],
    automation: [],
    playback: { mode: 'loop' },
  };
}

/** Projects an ArrangementPlan into legacy `Section[]` for existing ArrangementPanel display. */
export function arrangementPlanToLegacySections(plan: ArrangementPlan): LegacySection[] {
  return plan.sections.map((sec) => {
    const activeChannels = new Set(sec.clips.filter((c) => c.active).map((c) => c.channel));
    const off = ALL_CHANNELS.filter((ch) => !activeChannels.has(ch));
    return { name: sec.name, bars: sec.bars, off };
  });
}
