import type { CompositionProfile, PartRole, ScaleId, TransitionType } from './types';
import type { GrooveGrammar, GrooveRole } from './groove/types';
import type { ProgressionProfile } from './harmony/types';
import type { GenreSoundProfile } from './orchestration/profiles';
import type { FormSlot } from './arrangement/forms';
import type { SectionRole } from './arrangement/types';
import type { DrumKitId } from '../types';

export type IdentitySpec = {
  id: string;
  label: string;
  family: string;
  bpm: [number, number];
  swing: [number, number];
  kit: DrumKitId;
  kits: DrumKitId[];
  scales: ScaleId[];
  rhythm: {
    backbeat: CompositionProfile['rhythm']['backbeat'];
    syncopation: number;
    subdivision: 8 | 16 | 32;
    hatFeel: CompositionProfile['rhythm']['hatFeel'];
    ghost: number;
  };
  bass: {
    style: CompositionProfile['bass']['style'];
    root: number;
    passing: number;
    sync: number;
    register: [number, number];
  };
  harmony: {
    behaviour: ProgressionProfile['behaviour'];
    tonic: [number, number];
    cycles: Array<1 | 2 | 4 | 8>;
    rates: number[];
    weights: number[];
    extensions: ProgressionProfile['extensionPool'];
    pedal: number;
    register: [number, number];
    articulation: ProgressionProfile['articulation'];
  };
  melody: {
    bars: 1 | 2 | 4;
    contour: CompositionProfile['melody']['contour'];
    repetition: number;
    register: [number, number];
    density: number;
  };
  groove: {
    kick: number[];
    kickExtra: number[];
    kickCount: [number, number];
    snare: number[];
    snareExtra: number[];
    hat: GrooveGrammar['hatStyle'];
    open: number[];
    openMax: number;
    ghost: number[];
    ghostDensity: number;
    perc: number[];
    percMax: number;
    bass: GrooveGrammar['bassMode'];
    suppressBass: boolean;
    timing: { subdivision: GrooveGrammar['timing']['subdivision']; amount: number; max: number; snareBias?: number; hatBias?: number; ghostBias?: number };
    density: [number, number];
    velocity: [number, number];
  };
  sound: {
    kick: string[];
    snare: string[];
    hat: string[];
    bass: string[];
    chord: string[];
    lead: string[];
    arp: string[];
    texture: string[];
    sidechain: [boolean, number, number, number];
    reverb: number;
    width: number;
    loudness: number;
  };
  sections: Array<[SectionRole, string, number]>;
  transitions: TransitionType[];
  energy: number[];
  parts: { essential: PartRole[]; optional: PartRole[]; max: number };
  production: [number, number, number, number];
};
