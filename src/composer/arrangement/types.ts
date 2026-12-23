import type { ChannelId } from '../../types';
import type { MeterSpec, NoteEvent } from '../types';

export type SectionRole =
  | 'introduction'
  | 'establishment'
  | 'verse'
  | 'lift'
  | 'hook'
  | 'breakdown'
  | 'variation'
  | 'climax'
  | 'outro';

export type CompositionLengthMode = 'short' | 'standard' | 'extended';

export type ArrangementPlaybackMode = 'one-shot' | 'loop' | 'preview';

export type DevelopmentOp =
  | 'subtraction'
  | 'addition'
  | 'rhythmic-variation'
  | 'harmonic-development'
  | 'motif-transformation'
  | 'register-movement'
  | 'instrumentation-change'
  | 'density-change'
  | 'repetition'
  | 'reinterpretation';

export type TransitionKind =
  | 'drum-fill'
  | 'pickup'
  | 'rhythmic-dropout'
  | 'silence'
  | 'riser'
  | 'downlifter'
  | 'reverse-accent'
  | 'harmonic-transition'
  | 'motif-pickup'
  | 'instrument-handoff';

export interface EnergyProfile {
  rhythmicDensity: number;
  harmonicActivity: number;
  melodicActivity: number;
  instrumentationDensity: number;
  lowFrequencyIntensity: number;
  transientIntensity: number;
  tension: number;
}

export interface PartClipReference {
  partId: string;
  role: string;
  channel: ChannelId;
  clipId: string;
  active: boolean;
  instrument?: string;
  developmentOps: DevelopmentOp[];
  octaveShift?: number;
  densityScale?: number;
}

export interface MotifInstruction {
  motifId: string;
  action: 'introduce' | 'repeat' | 'develop' | 'fragment' | 'resolve' | 'omit';
  transposeSemitones?: number;
  variationLabel?: string;
}

export interface SongSectionNode {
  id: string;
  name: string;
  role: SectionRole;
  startBar: number;
  bars: number;
  /** Scalar summary energy [0..1] derived from `energyProfile`. */
  energy: number;
  energyProfile: EnergyProfile;
  clips: PartClipReference[];
  harmonicSegmentId?: string;
  developmentOps: DevelopmentOp[];
  motifInstructions: MotifInstruction[];
}

export interface TransitionEvent {
  id: string;
  kind: TransitionKind;
  fromSectionId: string;
  toSectionId: string;
  /** Absolute tick position of the transition start (usually inside the final bar/beats of `fromSection`). */
  startTick: number;
  durationTicks: number;
  targetChannel: ChannelId;
  intensity: number;
  resolvesAtTick: number;
}

export interface AutomationPoint {
  tickOffset: number;
  value: number;
  curve: 'linear' | 'ease' | 'step';
}

export interface ArrangementAutomation {
  id: string;
  target: {
    partId: string;
    parameter: string;
  };
  owner: 'generated' | 'user';
  startTick: number;
  durationTicks: number;
  points: AutomationPoint[];
}

export interface ArrangementPlan {
  schemaVersion: 1;
  genreId: string;
  seed: string;
  lengthMode: CompositionLengthMode;
  totalBars: number;
  meter: MeterSpec;
  sections: SongSectionNode[];
  transitions: TransitionEvent[];
  automation: ArrangementAutomation[];
  playback: {
    mode: ArrangementPlaybackMode;
  };
}

export interface CompiledTimelineEvent {
  id: string;
  kind: 'note' | 'chord' | 'transition';
  sectionId: string;
  partId: string;
  channel: ChannelId;
  instrument?: string;
  startTick: number;
  durationTicks: number;
  pitchesMidi: number[];
  velocity: number;
  articulation?: NoteEvent['articulation'];
  transitionKind?: TransitionKind;
}

export interface CompiledArrangementTimeline {
  schemaVersion: 1;
  genreId: string;
  bpm: number;
  meter: MeterSpec;
  barTicks: number;
  totalBars: number;
  totalTicks: number;
  totalDurationSec: number;
  playbackMode: ArrangementPlaybackMode;
  sections: SongSectionNode[];
  events: CompiledTimelineEvent[];
  automation: ArrangementAutomation[];
}

export interface ArrangementValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface ArrangementValidationReport {
  valid: boolean;
  errors: ArrangementValidationIssue[];
  warnings: ArrangementValidationIssue[];
  stats: {
    totalBars: number;
    sectionCount: number;
    transitionCount: number;
    automationCount: number;
    energyRange: number;
    uniqueClipIds: number;
    peakSectionCount: number;
    secondPeakDeveloped: boolean;
  };
}
