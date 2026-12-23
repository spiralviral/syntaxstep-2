import type { ChannelId, StepCell, StudioPatch } from '../types';
import type { GenreProfile } from './genreTypes';
import type { GenreSeedStreams } from './seedStreams';

type GrooveStyle = 'four-floor' | 'broken' | 'hip-hop' | 'psychedelic' | 'heavy' | 'experimental';

interface GrooveRule {
  style: GrooveStyle;
  syncopatedKickChance: number;
  ghostSnareChance: number;
  hatFillChance: number;
  percFillChance: number;
}

function rulesFor(profile: GenreProfile): GrooveRule {
  const family = profile.family.toLowerCase();
  if (family.includes('four-on-the-floor')) {
    return { style: 'four-floor', syncopatedKickChance: 0.015, ghostSnareChance: 0.1, hatFillChance: 0.12, percFillChance: 0.1 };
  }
  if (family.includes('hip-hop')) {
    return { style: 'hip-hop', syncopatedKickChance: 0.16, ghostSnareChance: 0.36, hatFillChance: 0.16, percFillChance: 0.14 };
  }
  if (family.includes('uk') || family.includes('break')) {
    return { style: 'broken', syncopatedKickChance: 0.22, ghostSnareChance: 0.32, hatFillChance: 0.2, percFillChance: 0.16 };
  }
  if (family.includes('psychedelic')) {
    return { style: 'psychedelic', syncopatedKickChance: 0.08, ghostSnareChance: 0.12, hatFillChance: 0.18, percFillChance: 0.18 };
  }
  if (family.includes('heavy')) {
    return { style: 'heavy', syncopatedKickChance: 0.14, ghostSnareChance: 0.22, hatFillChance: 0.16, percFillChance: 0.16 };
  }
  return { style: 'experimental', syncopatedKickChance: 0.18, ghostSnareChance: 0.24, hatFillChance: 0.18, percFillChance: 0.14 };
}

function clampVelocity(value: number): number {
  return Math.max(0.18, Math.min(1, value));
}

function isStrongBeat(step: number): boolean {
  const beat = step % 16;
  return beat === 0 || beat === 4 || beat === 8 || beat === 12;
}

function accentFor(channel: ChannelId, step: number, style: GrooveStyle): number {
  const beat = step % 16;
  if (channel === 'sub') {
    if (beat === 0 || beat === 8) return 1.08;
    if (beat === 4 || beat === 12) return style === 'four-floor' ? 1.04 : 0.98;
    return 0.92;
  }
  if (channel === 'click') {
    if (beat === 4 || beat === 12) return 1.08;
    return 0.76;
  }
  if (channel === 'tone') return beat % 4 === 2 ? 1.06 : 0.88;
  if (channel === 'byte') return isStrongBeat(step) ? 1.04 : 0.92;
  if (channel === 'perc') return beat % 4 === 2 ? 1.02 : 0.9;
  if (channel === 'lead' || channel === 'arp') return beat % 8 === 0 ? 1.04 : 0.94;
  return 0.96;
}

function copyLane(lane: StepCell[]): StepCell[] {
  return lane.map((cell) => ({ ...cell }));
}

function addGhost(
  lane: StepCell[],
  step: number,
  rng: ReturnType<GenreSeedStreams['groove'][ChannelId]['fork']>,
  chance: number,
  velocity: [number, number]
): void {
  if (!lane[step] || lane[step].active || !rng.chance(chance)) return;
  lane[step] = {
    active: true,
    velocity: clampVelocity(rng.range(velocity[0], velocity[1])),
    ratchet: 1,
    ratioIndex: 0,
  };
}

/**
 * Refines the hand-authored genre pattern into a seed-specific two-bar phrase.
 * Strong kick/snare anchors are retained; variation is limited to ghost notes,
 * sparse syncopation, fills and velocity accents rather than arbitrary hits.
 */
export function applyGrooveGrammar(
  patch: StudioPatch,
  profile: GenreProfile,
  streams: GenreSeedStreams
): StudioPatch {
  const rule = rulesFor(profile);
  const patterns = { ...patch.patterns };

  const kick = copyLane(patterns.sub);
  const kickRng = streams.groove.sub.fork('phrase-variation-v1');
  // Footwork can start from an intentionally dense base pattern; keep its
  // two-bar kick lane inside the same 12-hit ceiling used by the seed audit.
  const kickEventLimit = profile.id === 'juke' || profile.id === 'breakcore' ? 12 : Number.POSITIVE_INFINITY;
  for (const step of [6, 14, 22, 30]) {
    if (kick.filter((cell) => cell.active).length >= kickEventLimit) break;
    addGhost(kick, step, kickRng, rule.syncopatedKickChance, [0.48, 0.72]);
  }
  patterns.sub = kick;

  const snare = copyLane(patterns.click);
  const snareRng = streams.groove.click.fork('phrase-variation-v1');
  const hasBackbeat = snare.some((cell, step) => cell.active && (step % 16 === 4 || step % 16 === 12));
  if (hasBackbeat) {
    for (const step of [14, 30]) addGhost(snare, step, snareRng, rule.ghostSnareChance, [0.22, 0.4]);
  }
  patterns.click = snare;

  const hats = copyLane(patterns.tone);
  const hatRng = streams.groove.tone.fork('phrase-variation-v1');
  const hatCount = hats.filter((cell) => cell.active).length;
  if (hatCount > 0 && hatCount < 22) {
    // Keep deliberately rapid patterns editable, but never exceed 24 distinct
    // hat events in the two-bar seed phrase used by the quality audit.
    for (const step of [3, 7, 11, 15, 19, 23, 27, 31]) {
      if (hats.filter((cell) => cell.active).length >= 24) break;
      addGhost(hats, step, hatRng, rule.hatFillChance, [0.3, 0.52]);
    }
  }
  patterns.tone = hats;

  const percussion = copyLane(patterns.perc);
  const percRng = streams.groove.perc.fork('phrase-variation-v1');
  const percCount = percussion.filter((cell) => cell.active).length;
  if (percCount > 0 && percCount < 16) {
    for (const step of [7, 15, 23, 31]) {
      addGhost(percussion, step, percRng, rule.percFillChance, [0.28, 0.5]);
    }
  }
  patterns.perc = percussion;

  for (const channel of ['noise', 'grain', 'byte', 'lead', 'arp', 'sfx'] as const) {
    const lane = copyLane(patterns[channel]);
    const rng = streams.groove[channel].fork('velocity-performance-v1');
    for (let step = 0; step < lane.length; step++) {
      const cell = lane[step];
      if (!cell.active) continue;
      const humanization = rng.range(0.94, 1.06);
      cell.velocity = clampVelocity(cell.velocity * accentFor(channel, step, rule.style) * humanization);
    }
    patterns[channel] = lane;
  }

  for (const channel of ['sub', 'click', 'tone', 'perc'] as const) {
    const lane = patterns[channel];
    const rng = streams.groove[channel].fork('drum-performance-v1');
    for (let step = 0; step < lane.length; step++) {
      if (!lane[step].active) continue;
      const accent = accentFor(channel, step, rule.style);
      lane[step] = {
        ...lane[step],
        velocity: clampVelocity(lane[step].velocity * accent * rng.range(0.96, 1.04)),
      };
    }
  }

  return { ...patch, patterns };
}
