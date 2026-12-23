import type {
  ArpDirection,
  ArpWave,
  DrumKitId,
  LeadWave,
  PercMode,
  SfxMode,
  VisualMode,
} from '../types';

export interface GenreProfile {
  id: string;
  label: string;
  family: string;
  note: string;
  bpmRange: [number, number];
  swingRange: [number, number];
  stepCount: 16 | 32;
  kits: DrumKitId[];
  ratios: number[];
  percModes: PercMode[];
  leadWaves: LeadWave[];
  arpWaves: ArpWave[];
  arpDirs: ArpDirection[];
  sfxModes: SfxMode[];
  visuals: VisualMode[];
  /** Base 16-step pattern templates (automatically tiled/varied across 32 steps). */
  skeleton: {
    kick: number[];
    snare: number[];
    hat: number[];
    noise: number[];
    perc: number[];
    lead: number[];
    arp: number[];
    sfx: number[];
    grain: number[];
    byte: number[];
  };
  voice: {
    subHz: [number, number];
    subDecay: [number, number];
    subDrop: [number, number];
    subDrive: [number, number];
    hatRate: number;
    percHz: [number, number];
    leadHz: [number, number];
    leadGlide: [number, number];
    leadCut: [number, number];
    leadLevel: number;
    arpHz: [number, number];
    arpRate: 1 | 2 | 4;
    arpCut: [number, number];
    arpLevel: number;
    sfxLevel: number;
    grainLevel: number;
    byteLevel: number;
    droneLevel: number;
    bitcrush: [number, number];
    delayMix: number;
    reverbMix: number;
    mutation: number;
    hatRatchetProb: number;
  };
  titles: string[];
}
