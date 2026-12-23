import { getCompositionProfile } from '../profiles';

export interface GenreSoundProfile {
  genreId: string;
  label: string;
  preferredInstruments: {
    kick: string[];
    snare: string[];
    hat: string[];
    bass: string[];
    chord: string[];
    lead: string[];
    arp: string[];
    texture: string[];
  };
  sidechain: {
    enabled: boolean;
    depthDb: number;
    attackSec: number;
    releaseSec: number;
  };
  reverbSendScale: number;
  stereoWidthScale: number;
  targetLoudnessDbfs: number;
}

export const BENCHMARK_SOUND_PROFILES: Record<string, GenreSoundProfile> = {
  'hip-hop': {
    genreId: 'hip-hop',
    label: 'Hip-Hop',
    preferredInstruments: {
      kick: ['kick-808-warm', 'kick-tight'],
      snare: ['snare-layered'],
      hat: ['hat-crisp'],
      bass: ['sub-clean', 'kick-808-warm'],
      chord: ['rhodes', 'organ'],
      lead: ['whistle', 'brass'],
      arp: ['bell', 'pluck'],
      texture: ['crackle', 'texture-grain-air'],
    },
    sidechain: { enabled: true, depthDb: -4.5, attackSec: 0.008, releaseSec: 0.14 },
    reverbSendScale: 0.7,
    stereoWidthScale: 0.75,
    targetLoudnessDbfs: -13.5,
  },
  ukg: {
    genreId: 'ukg',
    label: 'UK Garage',
    preferredInstruments: {
      kick: ['kick-tight'],
      snare: ['snare-layered'],
      hat: ['hat-crisp'],
      bass: ['sub-clean', 'organ'],
      chord: ['organ', 'rhodes', 'piano'],
      lead: ['pluck', 'vox'],
      arp: ['pluck', 'bell'],
      texture: ['texture-grain-air'],
    },
    sidechain: { enabled: true, depthDb: -6.5, attackSec: 0.004, releaseSec: 0.11 },
    reverbSendScale: 0.8,
    stereoWidthScale: 0.9,
    targetLoudnessDbfs: -12.0,
  },
  house: {
    genreId: 'house',
    label: 'House',
    preferredInstruments: {
      kick: ['kick-tight'],
      snare: ['snare-layered'],
      hat: ['hat-crisp'],
      bass: ['sub-clean', 'organ'],
      chord: ['piano', 'rhodes', 'organ'],
      lead: ['pluck', 'brass'],
      arp: ['bell', 'pluck'],
      texture: ['pad', 'texture-grain-air'],
    },
    sidechain: { enabled: true, depthDb: -8.0, attackSec: 0.003, releaseSec: 0.16 },
    reverbSendScale: 0.9,
    stereoWidthScale: 0.95,
    targetLoudnessDbfs: -11.5,
  },
  dnb: {
    genreId: 'dnb',
    label: 'Drum & Bass',
    preferredInstruments: {
      kick: ['kick-tight'],
      snare: ['snare-layered'],
      hat: ['hat-crisp'],
      bass: ['bass-reese-layered', 'sub-clean'],
      chord: ['pad', 'brass'],
      lead: ['supersaw', 'hoover', 'dist'],
      arp: ['pluck', 'chip'],
      texture: ['texture-grain-air', 'pad'],
    },
    sidechain: { enabled: true, depthDb: -7.5, attackSec: 0.003, releaseSec: 0.09 },
    reverbSendScale: 0.75,
    stereoWidthScale: 1.0,
    targetLoudnessDbfs: -10.5,
  },
  psytrance: {
    genreId: 'psytrance',
    label: 'Psytrance',
    preferredInstruments: {
      kick: ['kick-tight'],
      snare: ['snare-layered'],
      hat: ['hat-crisp'],
      bass: ['bass-rolling-psy'],
      chord: ['pluck', 'pad'],
      lead: ['squelch', 'zap'],
      arp: ['squelch', 'bell', 'pluck'],
      texture: ['texture-grain-air', 'zap'],
    },
    sidechain: { enabled: true, depthDb: -9.5, attackSec: 0.002, releaseSec: 0.07 },
    reverbSendScale: 0.85,
    stereoWidthScale: 1.05,
    targetLoudnessDbfs: -10.5,
  },
};

export function getGenreSoundProfile(genreId: string): GenreSoundProfile {
  const direct = BENCHMARK_SOUND_PROFILES[genreId];
  if (direct) return direct;

  const comp = getCompositionProfile(genreId);
  const base =
    comp.rhythm.backbeat === 'four-on-floor'
      ? comp.bpmRange[0] >= 136
        ? BENCHMARK_SOUND_PROFILES.psytrance
        : BENCHMARK_SOUND_PROFILES.house
      : comp.rhythm.backbeat === 'broken' || comp.bpmRange[0] >= 155
      ? BENCHMARK_SOUND_PROFILES.dnb
      : comp.rhythm.backbeat === 'syncopated'
      ? BENCHMARK_SOUND_PROFILES.ukg
      : BENCHMARK_SOUND_PROFILES['hip-hop'];

  return { ...base, genreId, label: comp.label };
}
