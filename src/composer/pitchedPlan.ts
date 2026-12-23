import type { ChannelId } from '../types';
import { generateHarmonyArp } from './arp/patterns';
import { generateBassline } from './bass/lines';
import { createMusicalContext, ticksPerBar } from './context';
import { compileGrooveToParts, generateGrooveBlueprint } from './groove';
import type { GrooveBlueprint } from './groove/types';
import { createHarmonicContext } from './harmony/context';
import { getHarmonicProfile } from './harmony/progression';
import type { HarmonicContext } from './harmony/types';
import { generateMelodicPhrase } from './melody/phrases';
import type { RichMusicalMotif } from './melody/motifs';
import { getCompositionProfile } from './profiles';
import { buildDefaultPartRouting, type PartRoutingEntry } from './routing';
import { createSeedStreams } from './seedStreams';
import {
  COMPOSER_ID,
  COMPOSER_VERSION,
  COMPOSITION_SCHEMA_VERSION,
  PPQ,
  type CompositionPlan,
  type CompositionPart,
  type MeterSpec,
  type NoteEvent,
} from './types';

export interface ScheduledPitchedEvent {
  startTick: number;
  durationTicks: number;
  pitchesMidi: number[];
  velocity: number;
  channel: ChannelId;
  instrument?: string;
}

export interface PitchedCompositionBundle {
  plan: CompositionPlan;
  groove: GrooveBlueprint;
  harmony: HarmonicContext;
  motif: RichMusicalMotif;
  bassNotes: NoteEvent[];
  chordNotes: NoteEvent[];
  melodyNotes: NoteEvent[];
  arpNotes: NoteEvent[];
  routing: PartRoutingEntry[];
  /** Explicit polyphonic playback events preserving full chord voicings and durations. */
  playbackEvents: ScheduledPitchedEvent[];
}

function buildChordEventsFromVoicings(
  harmony: HarmonicContext,
  totalBars: number,
  barTicks: number
): { notes: NoteEvent[]; grouped: ScheduledPitchedEvent[] } {
  const cycleTicks = harmony.cycleBars * barTicks;
  const totalTicks = totalBars * barTicks;
  const notes: NoteEvent[] = [];
  const grouped: ScheduledPitchedEvent[] = [];

  for (let offset = 0; offset < totalTicks; offset += cycleTicks) {
    for (const voiced of harmony.voicings) {
      const startTick = offset + voiced.startTick;
      if (startTick >= totalTicks) continue;
      const rawDur =
        voiced.articulation === 'stab'
          ? Math.min(voiced.durationTicks, Math.round(barTicks * 0.25))
          : voiced.articulation === 'pluck'
          ? Math.min(voiced.durationTicks, Math.round(barTicks * 0.2))
          : voiced.durationTicks;
      const durationTicks = Math.max(12, Math.min(rawDur, totalTicks - startTick));
      const velocity = voiced.articulation === 'pad' ? 0.56 : 0.7;

      grouped.push({
        startTick,
        durationTicks,
        pitchesMidi: [...voiced.pitches],
        velocity,
        channel: 'perc',
      });

      for (const pitchMidi of voiced.pitches) {
        notes.push({
          startTick,
          durationTicks,
          pitchMidi,
          velocity,
          articulation: voiced.articulation === 'stab' || voiced.articulation === 'pluck' ? 'staccato' : 'legato',
          channel: 'perc',
        });
      }
    }
  }
  return { notes, grouped };
}

/**
 * Generates a cohesive Phase 1+2+3 composition bundle sharing one seed stream set,
 * one GrooveBlueprint, and one HarmonicContext across drums, chords, bass, lead, and arp.
 */
export function generatePitchedComposition(
  genreId: string,
  seed: string,
  opts?: { totalBars?: 4 | 8; meter?: MeterSpec; bpm?: number }
): PitchedCompositionBundle {
  const totalBars: 4 | 8 = opts?.totalBars ?? 8;
  const meter: MeterSpec = opts?.meter ?? { beatsPerBar: 4, beatUnit: 4 };
  const barTicks = ticksPerBar(meter);

  const compProfile = getCompositionProfile(genreId);
  const harmProfile = getHarmonicProfile(genreId);
  const ctx = createMusicalContext(compProfile, seed, {
    meter,
    bpmLocked: opts?.bpm !== undefined,
    lockedBpm: opts?.bpm,
  });
  const streams = createSeedStreams(seed);

  const groove = generateGrooveBlueprint(genreId, seed, { barsPerPhrase: totalBars, meter });
  const harmony = createHarmonicContext(genreId, seed, {
    meter,
    cycleBars: Math.min(totalBars, harmProfile.cycleBarsOptions[0] ?? 4) as 1 | 2 | 4 | 8,
  });

  // Align musical context key with the shared HarmonicContext single source of truth
  ctx.key = { tonicMidi: harmony.tonicMidi, scale: harmony.mode };

  const routing = buildDefaultPartRouting(genreId);
  const bassNotes = generateBassline(genreId, harmony, groove, streams.bass, {
    meter,
    totalBars,
    register: compProfile.bass.register,
  });
  const { notes: chordNotes, grouped: chordGrouped } = buildChordEventsFromVoicings(harmony, totalBars, barTicks);
  const { motif, notes: melodyNotes } = generateMelodicPhrase(genreId, harmony, streams.melody, {
    totalBars,
    meter,
  });
  const arpNotes = generateHarmonyArp(genreId, harmony, streams.fork('melody', 'arp'), {
    totalBars,
    meter,
    register: [57, 84],
    stepSubdivision: ['psytrance','darkpsy','psycore','forest-psy','breakcore','juke','braindance','neurofunk','hyperpop','acid-electro','acid-house'].includes(genreId) ? 4 : 2,
  });

  const drumParts = compileGrooveToParts(groove).filter((p) => p.role !== 'bass');
  const chordInst = routing.find((r) => r.role === 'chords')?.instrument;
  const leadInst = routing.find((r) => r.role === 'melody')?.instrument;
  const arpInst = routing.find((r) => r.role === 'arp')?.instrument;

  const pitchedParts: CompositionPart[] = [
    {
      id: 'bass',
      role: 'bass',
      name: 'Bassline',
      channel: 'byte',
      register: [...compProfile.bass.register],
      clips: [{ id: 'bass-main', partId: 'bass', name: `${genreId} bass`, lengthBars: totalBars, events: bassNotes }],
    },
    {
      id: 'chords',
      role: 'chords',
      name: 'Harmony',
      channel: 'perc',
      instrument: chordInst,
      register: [...harmProfile.chordRegister],
      clips: [{ id: 'chords-main', partId: 'chords', name: `${genreId} chords`, lengthBars: totalBars, events: chordNotes }],
    },
    {
      id: 'lead',
      role: 'lead',
      name: 'Lead Motif',
      channel: 'lead',
      instrument: leadInst,
      register: [...compProfile.melody.register],
      clips: [{ id: 'lead-main', partId: 'lead', name: `${genreId} melody`, lengthBars: totalBars, motifId: motif.id, events: melodyNotes }],
    },
    {
      id: 'arp',
      role: 'arp',
      name: 'Harmony Arp',
      channel: 'arp',
      instrument: arpInst,
      register: [57, 84],
      clips: [{ id: 'arp-main', partId: 'arp', name: `${genreId} arp`, lengthBars: totalBars, events: arpNotes }],
    },
  ];

  const allParts = [...drumParts, ...pitchedParts];
  const clipRefs = Object.fromEntries(allParts.map((p) => [p.id, p.clips[0].id]));

  const plan: CompositionPlan = {
    schemaVersion: COMPOSITION_SCHEMA_VERSION,
    ppq: PPQ,
    generator: {
      id: COMPOSER_ID,
      version: COMPOSER_VERSION,
      seed: streams.masterSeed,
      genreId,
    },
    context: {
      bpm: ctx.bpm,
      swing: ctx.swing,
      kit: ctx.kit,
      meter,
      key: { tonicMidi: harmony.tonicMidi, scale: harmony.mode },
    },
    harmony: harmony.progression.map((ch, i) => ({
      id: ch.id,
      startTick: ch.startTick,
      durationTicks: ch.durationTicks,
      symbol: ch.symbol,
      rootMidi: ch.rootMidi,
      quality: ch.quality,
      inversion: ch.inversion,
      voicing: harmony.voicings[i]?.pitches ?? [],
    })),
    motifs: [
      {
        id: motif.id,
        role: 'lead',
        phraseBars: motif.bars,
        events: motif.notes,
      },
    ],
    parts: allParts,
    sections: [
      {
        id: 'sec-main',
        name: 'Main',
        startBar: 0,
        lengthBars: totalBars,
        energy: 0.9,
        activePartIds: allParts.map((p) => p.id),
        clipRefs,
      },
    ],
  };

  const playbackEvents: ScheduledPitchedEvent[] = [
    ...chordGrouped.map((ev) => ({ ...ev, instrument: chordInst })),
    ...bassNotes.map((n) => ({
      startTick: n.startTick,
      durationTicks: n.durationTicks,
      pitchesMidi: [n.pitchMidi],
      velocity: n.velocity,
      channel: 'byte' as ChannelId,
    })),
    ...melodyNotes.map((n) => ({
      startTick: n.startTick,
      durationTicks: n.durationTicks,
      pitchesMidi: [n.pitchMidi],
      velocity: n.velocity,
      channel: 'lead' as ChannelId,
      instrument: leadInst,
    })),
    ...arpNotes.map((n) => ({
      startTick: n.startTick,
      durationTicks: n.durationTicks,
      pitchesMidi: [n.pitchMidi],
      velocity: n.velocity,
      channel: 'arp' as ChannelId,
      instrument: arpInst,
    })),
  ].sort((a, b) => a.startTick - b.startTick);

  return {
    plan,
    groove,
    harmony,
    motif,
    bassNotes,
    chordNotes,
    melodyNotes,
    arpNotes,
    routing,
    playbackEvents,
  };
}
