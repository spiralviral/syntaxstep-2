import type { ChannelId } from '../types';

export type LogicalPartRole =
  | 'kick'
  | 'snare'
  | 'hats'
  | 'bass'
  | 'chords'
  | 'melody'
  | 'arp'
  | 'perc'
  | 'texture';

export interface PartRoutingEntry {
  role: LogicalPartRole;
  channel: ChannelId;
  instrument?: string;
  register: [number, number];
}

export interface RoutingConflict {
  channel: ChannelId;
  roles: LogicalPartRole[];
  instruments: string[];
  message: string;
}

/**
 * Separates logical musical roles from SYNTAXSTEP's ten physical playback
 * channels so roles (e.g. chords on Rhodes vs percussion on conga) can be
 * reassigned cleanly without hardcoding composition logic to channel IDs.
 */
export function buildDefaultPartRouting(genreId: string): PartRoutingEntry[] {
  const chordInstrument =
    genreId === 'house'
      ? 'piano'
      : genreId === 'dnb'
      ? 'pad'
      : genreId === 'psytrance'
      ? 'pluck'
      : genreId === 'ukg'
      ? 'organ'
      : 'rhodes';

  const leadInstrument =
    genreId === 'hip-hop' || genreId === 'g-funk'
      ? 'whistle'
      : genreId === 'psytrance'
      ? 'squelch'
      : genreId === 'dnb'
      ? 'supersaw'
      : 'pluck';

  return [
    { role: 'kick', channel: 'sub', register: [28, 48] },
    { role: 'snare', channel: 'click', register: [36, 60] },
    { role: 'hats', channel: 'tone', register: [60, 88] },
    { role: 'perc', channel: 'noise', register: [48, 84] },
    { role: 'bass', channel: 'byte', register: [28, 52] },
    { role: 'chords', channel: 'perc', instrument: chordInstrument, register: [48, 79] },
    { role: 'melody', channel: 'lead', instrument: leadInstrument, register: [57, 86] },
    { role: 'arp', channel: 'arp', instrument: 'bell', register: [57, 88] },
    { role: 'texture', channel: 'grain', instrument: 'pad', register: [48, 84] },
  ];
}

/** Detects incompatible logical roles sharing a channel with conflicting instruments. */
export function detectRoutingConflicts(routing: PartRoutingEntry[]): RoutingConflict[] {
  const byChannel = new Map<ChannelId, PartRoutingEntry[]>();
  for (const entry of routing) {
    const list = byChannel.get(entry.channel) ?? [];
    list.push(entry);
    byChannel.set(entry.channel, list);
  }

  const conflicts: RoutingConflict[] = [];
  for (const [channel, entries] of byChannel.entries()) {
    if (entries.length <= 1) continue;
    const instruments = Array.from(
      new Set(entries.map((e) => e.instrument).filter((x): x is string => Boolean(x)))
    );
    if (instruments.length > 1) {
      conflicts.push({
        channel,
        roles: entries.map((e) => e.role),
        instruments,
        message: `Channel "${channel}" has conflicting instruments (${instruments.join(', ')}) for roles (${entries.map((e) => e.role).join(', ')}).`,
      });
    }
  }
  return conflicts;
}
