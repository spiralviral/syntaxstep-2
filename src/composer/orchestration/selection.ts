import { createSeedStreams } from '../seedStreams';
import { getGenreSoundProfile, type GenreSoundProfile } from './profiles';
import { DEFAULT_INSTRUMENT_ROLES, type InstrumentRole } from './roles';

export interface OrchestrationAssignment {
  genreId: string;
  seed: string;
  profile: GenreSoundProfile;
  roles: Array<{
    role: InstrumentRole;
    instrumentId: string;
    bus: 'drums' | 'low-end' | 'harmonic' | 'texture';
    pan: number;
  }>;
}

function busForPart(partId: string): 'drums' | 'low-end' | 'harmonic' | 'texture' {
  if (partId === 'kick' || partId === 'snare' || partId === 'hats' || partId === 'perc') return 'drums';
  if (partId === 'bass' || partId === 'sub') return 'low-end';
  if (partId === 'texture' || partId === 'pad') return 'texture';
  return 'harmonic';
}

function defaultPanForRole(partId: string, stereoRole: InstrumentRole['stereoRole'], widthScale: number): number {
  if (stereoRole === 'mono' || partId === 'kick' || partId === 'bass' || partId === 'snare') return 0;
  const raw =
    partId === 'hats' ? -0.14
    : partId === 'perc' ? 0.24
    : partId === 'chords' ? -0.1
    : partId === 'arp' ? 0.26
    : partId === 'lead' ? 0.04
    : -0.22;
  return Number(Math.max(-0.75, Math.min(0.75, raw * widthScale)).toFixed(2));
}

/**
 * Deterministically assigns instruments, mix buses, and spatial positions
 * using the isolated `sound` seed stream so timbre choices never perturb
 * rhythm, harmony, melody, or arrangement decisions.
 */
export function selectOrchestration(genreId: string, seed: string): OrchestrationAssignment {
  const streams = createSeedStreams(seed);
  const rng = streams.sound;
  const profile = getGenreSoundProfile(genreId);
  const prefs = profile.preferredInstruments;

  const roles = DEFAULT_INSTRUMENT_ROLES.map((role) => {
    const pool =
      role.partId === 'kick' ? prefs.kick
      : role.partId === 'snare' ? prefs.snare
      : role.partId === 'hats' ? prefs.hat
      : role.partId === 'bass' ? prefs.bass
      : role.partId === 'chords' ? prefs.chord
      : role.partId === 'lead' ? prefs.lead
      : role.partId === 'arp' ? prefs.arp
      : role.partId === 'texture' ? prefs.texture
      : ['rim', 'shaker', 'cowbell'];

    return {
      role,
      instrumentId: rng.pick(pool),
      bus: busForPart(role.partId),
      pan: defaultPanForRole(role.partId, role.stereoRole, profile.stereoWidthScale),
    };
  });

  return {
    genreId,
    seed: streams.masterSeed,
    profile,
    roles,
  };
}
