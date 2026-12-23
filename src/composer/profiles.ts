import { GENRE_PROFILES } from '../data/genrePresets';
import type { GenreProfile } from '../data/genreTypes';
import type { CompositionProfile, ScaleId } from './types';

/**
 * Hand-specified musical grammars for the five Phase 2 benchmark genres:
 * Hip-Hop, UKG, House, DnB, and Psytrance.
 */
export const BENCHMARK_PROFILES: Record<string, CompositionProfile> = {
  'hip-hop': {
    genreId: 'hip-hop',
    label: 'Hip-Hop',
    family: 'Street & Bass',
    bpmRange: [86, 96],
    swingRange: [28, 48],
    defaultKit: '404',
    preferredKits: ['404', '808', '707'],
    preferredScales: ['minor', 'dorian', 'minor-pentatonic', 'blues'],
    rhythm: {
      backbeat: 'two-and-four',
      syncopation: 0.55,
      subdivision: 16,
      hatFeel: 'swung',
      ghostNoteDensity: 0.35,
    },
    bass: {
      style: 'sub',
      rootEmphasis: 0.78,
      passingNotes: 0.25,
      syncopation: 0.5,
      register: [31, 50],
    },
    harmony: {
      chordsPerBar: 0.5,
      movement: 'two-chord-vamp',
      modalCharacter: 'minor',
      extensions: ['min7', 'min9', 'maj7'],
      voiceLead: true,
    },
    melody: {
      motifBars: 2,
      contour: 'call-response',
      repetition: 0.72,
      register: [57, 79],
      density: 0.38,
    },
    arrangement: {
      sectionLengths: { Intro: 2, Verse: 8, Hook: 4, Bridge: 4, 'Hook 2': 4, Outro: 4 },
      energyCurve: [0.3, 0.7, 0.95, 0.5, 1.0, 0.35],
      preferredTransitions: ['cut', 'fill', 'filter-sweep', 'silence'],
    },
    orchestration: {
      essentialRoles: ['drums', 'bass'],
      optionalRoles: ['chords', 'lead', 'perc', 'texture'],
      maxSimultaneousParts: 6,
    },
    production: { space: 0.25, dynamics: 0.75, drive: 0.35, stereoWidth: 0.55 },
  },

  ukg: {
    genreId: 'ukg',
    label: 'UKG',
    family: 'UK Bass',
    bpmRange: [130, 136],
    swingRange: [34, 52],
    defaultKit: '909',
    preferredKits: ['909', '707', '808'],
    preferredScales: ['dorian', 'minor', 'minor-pentatonic'],
    rhythm: {
      backbeat: 'syncopated',
      syncopation: 0.82,
      subdivision: 16,
      hatFeel: 'swung',
      ghostNoteDensity: 0.58,
    },
    bass: {
      style: 'organ',
      rootEmphasis: 0.6,
      passingNotes: 0.42,
      syncopation: 0.78,
      register: [33, 55],
    },
    harmony: {
      chordsPerBar: 1,
      movement: 'modal-loop',
      modalCharacter: 'dorian',
      extensions: ['min7', 'min9', 'sus4'],
      voiceLead: true,
    },
    melody: {
      motifBars: 2,
      contour: 'call-response',
      repetition: 0.68,
      register: [60, 81],
      density: 0.42,
    },
    arrangement: {
      sectionLengths: { Intro: 4, Build: 4, Drop: 8, Break: 4, 'Drop 2': 8, Outro: 4 },
      energyCurve: [0.35, 0.65, 1.0, 0.45, 1.0, 0.3],
      preferredTransitions: ['fill', 'riser', 'filter-sweep', 'cut'],
    },
    orchestration: {
      essentialRoles: ['drums', 'bass'],
      optionalRoles: ['chords', 'perc', 'lead', 'texture', 'fx'],
      maxSimultaneousParts: 6,
    },
    production: { space: 0.32, dynamics: 0.72, drive: 0.3, stereoWidth: 0.75 },
  },

  house: {
    genreId: 'house',
    label: 'House',
    family: 'Club & Rave',
    bpmRange: [120, 126],
    swingRange: [12, 26],
    defaultKit: '909',
    preferredKits: ['909', '707', '808'],
    preferredScales: ['dorian', 'minor', 'mixolydian', 'major'],
    rhythm: {
      backbeat: 'four-on-floor',
      syncopation: 0.42,
      subdivision: 16,
      hatFeel: 'swung',
      ghostNoteDensity: 0.35,
    },
    bass: {
      style: 'organ',
      rootEmphasis: 0.68,
      passingNotes: 0.32,
      syncopation: 0.6,
      register: [33, 52],
    },
    harmony: {
      chordsPerBar: 0.5,
      movement: 'modal-loop',
      modalCharacter: 'dorian',
      extensions: ['min7', 'maj7', 'min9', 'sus2'],
      voiceLead: true,
    },
    melody: {
      motifBars: 4,
      contour: 'arch',
      repetition: 0.74,
      register: [58, 79],
      density: 0.34,
    },
    arrangement: {
      sectionLengths: { Intro: 8, Build: 4, Drop: 8, Break: 4, 'Drop 2': 8, Outro: 4 },
      energyCurve: [0.3, 0.65, 0.95, 0.5, 1.0, 0.3],
      preferredTransitions: ['filter-sweep', 'riser', 'snare-roll', 'drop'],
    },
    orchestration: {
      essentialRoles: ['drums', 'bass'],
      optionalRoles: ['chords', 'perc', 'lead', 'texture', 'fx'],
      maxSimultaneousParts: 6,
    },
    production: { space: 0.38, dynamics: 0.68, drive: 0.28, stereoWidth: 0.78 },
  },

  dnb: {
    genreId: 'dnb',
    label: 'DnB',
    family: 'Bass & Breaks',
    bpmRange: [170, 176],
    swingRange: [0, 8],
    defaultKit: 'break',
    preferredKits: ['break', '909', 'hard'],
    preferredScales: ['minor', 'phrygian', 'harmonic-minor'],
    rhythm: {
      backbeat: 'broken',
      syncopation: 0.85,
      subdivision: 32,
      hatFeel: 'rolling',
      ghostNoteDensity: 0.72,
    },
    bass: {
      style: 'reese',
      rootEmphasis: 0.72,
      passingNotes: 0.28,
      syncopation: 0.64,
      register: [29, 48],
    },
    harmony: {
      chordsPerBar: 0.25,
      movement: 'two-chord-vamp',
      modalCharacter: 'minor',
      extensions: ['min7', 'sus2', 'power'],
      voiceLead: true,
    },
    melody: {
      motifBars: 4,
      contour: 'descending',
      repetition: 0.62,
      register: [60, 84],
      density: 0.28,
    },
    arrangement: {
      sectionLengths: { Intro: 8, Build: 4, Drop: 8, Switch: 8, 'Drop 2': 8, Outro: 4 },
      energyCurve: [0.35, 0.7, 1.0, 0.6, 1.0, 0.25],
      preferredTransitions: ['snare-roll', 'riser', 'drop', 'silence'],
    },
    orchestration: {
      essentialRoles: ['drums', 'bass'],
      optionalRoles: ['texture', 'arp', 'perc', 'lead', 'fx'],
      maxSimultaneousParts: 6,
    },
    production: { space: 0.42, dynamics: 0.82, drive: 0.55, stereoWidth: 0.85 },
  },

  psytrance: {
    genreId: 'psytrance',
    label: 'Psytrance',
    family: 'Club & Rave',
    bpmRange: [138, 145],
    swingRange: [0, 0],
    defaultKit: '909',
    preferredKits: ['909', 'hard'],
    preferredScales: ['phrygian', 'harmonic-minor', 'locrian'],
    rhythm: {
      backbeat: 'four-on-floor',
      syncopation: 0.22,
      subdivision: 16,
      hatFeel: 'rolling',
      ghostNoteDensity: 0.18,
    },
    bass: {
      style: 'roll',
      rootEmphasis: 0.9,
      passingNotes: 0.14,
      syncopation: 0.4,
      register: [31, 46],
    },
    harmony: {
      chordsPerBar: 0.125,
      movement: 'static-pedal',
      modalCharacter: 'phrygian',
      extensions: ['power', 'sus2'],
      voiceLead: false,
    },
    melody: {
      motifBars: 2,
      contour: 'leaping',
      repetition: 0.66,
      register: [58, 88],
      density: 0.48,
    },
    arrangement: {
      sectionLengths: { Intro: 8, Build: 8, Drop: 8, Break: 4, 'Drop 2': 8, Outro: 4 },
      energyCurve: [0.4, 0.72, 1.0, 0.42, 1.0, 0.3],
      preferredTransitions: ['riser', 'filter-sweep', 'cut', 'drop'],
    },
    orchestration: {
      essentialRoles: ['drums', 'bass'],
      optionalRoles: ['arp', 'fx', 'perc', 'texture', 'lead'],
      maxSimultaneousParts: 6,
    },
    production: { space: 0.45, dynamics: 0.78, drive: 0.48, stereoWidth: 0.92 },
  },
};

function inferScaleFromLegacy(ratios: number[]): ScaleId {
  if (ratios.some((r) => Math.abs(r - 1.059) < 0.015)) return 'phrygian';
  if (ratios.some((r) => Math.abs(r - 1.682) < 0.015)) return 'dorian';
  if (ratios.some((r) => Math.abs(r - 1.26) < 0.015)) return 'major';
  return 'minor';
}

function deriveFromLegacy(profile: GenreProfile): CompositionProfile {
  const modal = inferScaleFromLegacy(profile.ratios);
  const isFourOnFloor = profile.skeleton.kick.length === 4 && profile.skeleton.kick[0] === 0 && profile.skeleton.kick[1] === 4;
  return {
    genreId: profile.id,
    label: profile.label,
    family: profile.family,
    bpmRange: [...profile.bpmRange],
    swingRange: [...profile.swingRange],
    defaultKit: profile.kits[0] ?? '909',
    preferredKits: [...profile.kits],
    preferredScales: [modal, 'minor'],
    rhythm: {
      backbeat: isFourOnFloor ? 'four-on-floor' : profile.bpmRange[0] >= 155 ? 'broken' : 'two-and-four',
      syncopation: isFourOnFloor ? 0.35 : 0.6,
      subdivision: profile.bpmRange[0] >= 155 ? 32 : 16,
      hatFeel: profile.swingRange[1] >= 25 ? 'swung' : profile.bpmRange[0] >= 140 ? 'rolling' : 'straight',
      ghostNoteDensity: profile.voice.hatRatchetProb,
    },
    bass: {
      style: isFourOnFloor ? 'sub' : '808',
      rootEmphasis: 0.72,
      passingNotes: 0.25,
      syncopation: 0.45,
      register: [31, 52],
    },
    harmony: {
      chordsPerBar: 0.5,
      movement: isFourOnFloor ? 'modal-loop' : 'two-chord-vamp',
      modalCharacter: modal,
      extensions: ['min7', 'sus2'],
      voiceLead: true,
    },
    melody: {
      motifBars: 2,
      contour: 'arch',
      repetition: 0.65,
      register: [58, 84],
      density: 0.35,
    },
    arrangement: {
      sectionLengths: { Intro: 4, Build: 4, Drop: 8, Break: 4, 'Drop 2': 8, Outro: 4 },
      energyCurve: [0.3, 0.65, 1.0, 0.45, 1.0, 0.3],
      preferredTransitions: ['fill', 'riser', 'filter-sweep', 'cut'],
    },
    orchestration: {
      essentialRoles: ['drums', 'bass'],
      optionalRoles: ['chords', 'lead', 'arp', 'perc', 'texture', 'fx'],
      maxSimultaneousParts: 6,
    },
    production: {
      space: Math.min(1, profile.voice.delayMix + profile.voice.reverbMix),
      dynamics: 0.7,
      drive: profile.voice.subDrive[1],
      stereoWidth: 0.7,
    },
  };
}

const DERIVED_CACHE = new Map<string, CompositionProfile>();

/**
 * Returns the musical grammar profile for any of the 28 genres.
 * Benchmark genres use hand-authored grammars; remaining genres derive cleanly
 * from their existing `GenreProfile` metadata until upgraded in later phases.
 */
export function getCompositionProfile(genreId: string): CompositionProfile {
  const benchmark = BENCHMARK_PROFILES[genreId];
  if (benchmark) return benchmark;

  const cached = DERIVED_CACHE.get(genreId);
  if (cached) return cached;

  const legacy = GENRE_PROFILES.find((g) => g.id === genreId);
  const resolved = legacy ? deriveFromLegacy(legacy) : BENCHMARK_PROFILES['hip-hop'];
  DERIVED_CACHE.set(genreId, resolved);
  return resolved;
}

export function listCompositionGenreIds(): string[] {
  return GENRE_PROFILES.map((g) => g.id);
}
