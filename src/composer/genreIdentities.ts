import type { CompositionProfile, PartRole, ScaleId, TransitionType } from './types';
import type { GrooveGrammar, GrooveRole } from './groove/types';
import type { ProgressionProfile } from './harmony/types';
import type { GenreSoundProfile } from './orchestration/profiles';
import type { FormSlot } from './arrangement/forms';
import type { SectionRole } from './arrangement/types';
import type { DrumKitId } from '../types';

import { IDENTITY_SPECS } from './genreIdentityCatalog';
import type { IdentitySpec } from './genreIdentityTypes';

const S: Record<string, IdentitySpec> = IDENTITY_SPECS;

export function getGenreIdentitySpec(genreId: string): IdentitySpec | undefined {
  return S[genreId];
}

export function buildIdentityCompositionProfile(spec: IdentitySpec): CompositionProfile {
  const sectionLengths = Object.fromEntries(spec.sections.map(([, name, bars]) => [name, bars]));
  return {
    genreId: spec.id,
    label: spec.label,
    family: spec.family,
    bpmRange: [...spec.bpm],
    swingRange: [...spec.swing],
    defaultKit: spec.kit,
    preferredKits: [...spec.kits],
    preferredScales: [...spec.scales],
    rhythm: {
      backbeat: spec.rhythm.backbeat,
      syncopation: spec.rhythm.syncopation,
      subdivision: spec.rhythm.subdivision,
      hatFeel: spec.rhythm.hatFeel,
      ghostNoteDensity: spec.rhythm.ghost,
    },
    bass: {
      style: spec.bass.style,
      rootEmphasis: spec.bass.root,
      passingNotes: spec.bass.passing,
      syncopation: spec.bass.sync,
      register: [...spec.bass.register],
    },
    harmony: {
      chordsPerBar: spec.harmony.rates[0],
      movement: spec.harmony.behaviour === 'pedal-tonic' ? 'static-pedal' :
        spec.harmony.behaviour === 'extended-loop' ? 'modal-loop' :
        spec.harmony.behaviour === 'sparse-groove' ? 'two-chord-vamp' :
        spec.harmony.behaviour === 'modal-vamp' ? 'two-chord-vamp' : 'progression',
      modalCharacter: spec.scales[0],
      extensions: [...spec.harmony.extensions],
      voiceLead: spec.harmony.behaviour !== 'pedal-tonic',
    },
    melody: {
      motifBars: spec.melody.bars,
      contour: spec.melody.contour,
      repetition: spec.melody.repetition,
      register: [...spec.melody.register],
      density: spec.melody.density,
    },
    arrangement: {
      sectionLengths,
      energyCurve: [...spec.energy],
      preferredTransitions: [...spec.transitions],
    },
    orchestration: {
      essentialRoles: [...spec.parts.essential],
      optionalRoles: [...spec.parts.optional],
      maxSimultaneousParts: spec.parts.max,
    },
    production: {
      space: spec.production[0],
      dynamics: spec.production[1],
      drive: spec.production[2],
      stereoWidth: spec.production[3],
    },
  };
}

export function buildIdentityGrooveGrammar(spec: IdentitySpec): GrooveGrammar {
  const [lowAccent, lowHat] = spec.groove.velocity;
  const timing = spec.groove.timing;
  const laneFeel: Record<GrooveRole, number> = {
    kick: 0.08,
    snare: 0.18,
    closedHat: timing.amount > 0 ? 0.95 : 0.2,
    openHat: timing.amount > 0 ? 0.75 : 0.15,
    ghost: timing.amount > 0 ? 0.9 : 0.25,
    percussion: timing.amount > 0 ? 0.7 : 0.2,
    bassPulse: timing.amount > 0 ? 0.42 : 0.1,
  };
  const laneBiasTicks: Record<GrooveRole, number> = {
    kick: 0,
    snare: timing.snareBias ?? (timing.amount > 0 ? 1 : 0),
    closedHat: timing.hatBias ?? (timing.amount > 0 ? 2 : 0),
    openHat: timing.hatBias ?? (timing.amount > 0 ? 1 : 0),
    ghost: timing.ghostBias ?? (timing.amount > 0 ? 3 : 0),
    percussion: timing.hatBias ?? (timing.amount > 0 ? 1 : 0),
    bassPulse: timing.snareBias ?? 0,
  };
  const upper = Math.min(1, lowHat + 0.28);
  return {
    profileId: spec.id,
    label: spec.label,
    bpmRange: [...spec.bpm],
    kickAnchors: [...spec.groove.kick],
    kickOptionalPool: [...spec.groove.kickExtra],
    kickMinPerBar: spec.groove.kickCount[0],
    kickMaxPerBar: spec.groove.kickCount[1],
    snareAnchors: [...spec.groove.snare],
    snareOptionalPool: [...spec.groove.snareExtra],
    hatStyle: spec.groove.hat,
    openHatPool: [...spec.groove.open],
    openHatMaxPerBar: spec.groove.openMax,
    ghostPool: [...spec.groove.ghost],
    ghostDensity: spec.groove.ghostDensity,
    percPool: [...spec.groove.perc],
    percMaxPerBar: spec.groove.percMax,
    bassMode: spec.groove.bass,
    suppressBassOnKick: spec.groove.suppressBass,
    timing: {
      subdivision: timing.subdivision,
      amount: timing.amount,
      laneFeel,
      laneBiasTicks,
      maxMicroOffsetTicks: timing.max,
    },
    velocityBands: {
      kick: [Math.max(0.55, lowAccent), Math.min(1, lowAccent + 0.14)],
      snare: [Math.max(0.5, lowAccent - 0.08), Math.min(1, lowAccent + 0.1)],
      closedHat: [Math.max(0.25, lowHat - 0.12), upper],
      openHat: [Math.max(0.35, lowHat + 0.04), Math.min(1, upper + 0.1)],
      ghost: [0.2, 0.42],
      percussion: [Math.max(0.28, lowHat - 0.04), Math.min(1, upper + 0.02)],
      bassPulse: [Math.max(0.55, lowAccent - 0.08), Math.min(1, lowAccent + 0.08)],
    },
    densityBounds: [...spec.groove.density],
  };
}

export function buildIdentityHarmonicProfile(spec: IdentitySpec): ProgressionProfile {
  return {
    genreId: spec.id,
    label: spec.label,
    behaviour: spec.harmony.behaviour,
    permittedScales: [...spec.scales],
    tonicRange: [...spec.harmony.tonic],
    cycleBarsOptions: [...spec.harmony.cycles],
    harmonicRhythmOptions: [...spec.harmony.rates],
    degreeWeights: [...spec.harmony.weights],
    extensionPool: [...spec.harmony.extensions],
    pedalChance: spec.harmony.pedal,
    chordRegister: [...spec.harmony.register],
    articulation: spec.harmony.articulation,
    maxAvgVoiceMove: spec.harmony.behaviour === 'pedal-tonic' ? 6.5 : 5.2,
  };
}

export function buildIdentitySoundProfile(spec: IdentitySpec): GenreSoundProfile {
  return {
    genreId: spec.id,
    label: spec.label,
    preferredInstruments: {
      kick: [...spec.sound.kick],
      snare: [...spec.sound.snare],
      hat: [...spec.sound.hat],
      bass: [...spec.sound.bass],
      chord: [...spec.sound.chord],
      lead: [...spec.sound.lead],
      arp: [...spec.sound.arp],
      texture: [...spec.sound.texture],
    },
    sidechain: {
      enabled: spec.sound.sidechain[0],
      depthDb: spec.sound.sidechain[1],
      attackSec: spec.sound.sidechain[2],
      releaseSec: spec.sound.sidechain[3],
    },
    reverbSendScale: spec.sound.reverb,
    stereoWidthScale: spec.sound.width,
    targetLoudnessDbfs: spec.sound.loudness,
  };
}

function roleForSection(name: string, role: SectionRole): SectionRole {
  const lower = name.toLowerCase();
  if (lower.includes('intro') || lower.includes('open') || lower.includes('count')) return 'introduction';
  if (lower.includes('verse')) return 'verse';
  if (lower.includes('hook') || lower.includes('chorus') || lower.includes('peak') || lower.includes('drop')) return 'hook';
  if (lower.includes('break') || lower.includes('pause') || lower.includes('void') || lower.includes('cut')) return 'breakdown';
  if (lower.includes('build') || lower.includes('rebuild') || lower.includes('pressure') || lower.includes('lift')) return 'lift';
  if (lower.includes('outro') || lower.includes('fade') || lower.includes('shutdown') || lower.includes('power off')) return 'outro';
  if (lower.includes('final') || lower.includes('return') || lower.includes('2') || lower.includes('full')) return 'climax';
  return role;
}

export function buildIdentityArrangementForm(spec: IdentitySpec): FormSlot[] {
  return spec.sections.map(([role, name, bars]) => ({
    role: roleForSection(name, role),
    name,
    bars,
  }));
}

export function listExplicitGenreIdentityIds(): string[] {
  return Object.keys(S);
}
