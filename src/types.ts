import type { VisualMode } from './visuals/visualModes';
export type { VisualMode };

export type ChannelId =
  | 'sub'
  | 'click'
  | 'tone'
  | 'noise'
  | 'grain'
  | 'byte'
  | 'perc'
  | 'lead'
  | 'arp'
  | 'sfx';

export type DrumKitId = 'synth' | '707' | '808' | '909' | '404' | 'break' | 'hard';

export type PercMode = 'tom' | 'cowbell' | 'conga' | 'stab';
export type LeadWave = 'sine' | 'triangle' | 'sawtooth';
export type ArpWave = 'sawtooth' | 'square' | 'triangle';
export type ArpDirection = 'up' | 'down' | 'updown' | 'random';
export type SfxMode = 'laser' | 'riser' | 'down' | 'siren' | 'subdrop';

export type AppView = 'stage' | 'shorts' | 'discover' | 'editor' | 'sequencer' | 'synthesis' | 'compare' | 'references';

export type ResolutionTier = '1080p' | '2k' | '4k';

export type AspectRatioId = '16:9' | '9:16' | '4:3' | '1:1';

export type ExportFps = 60 | 30;

export interface ExportSettings {
  resolution: ResolutionTier;
  aspectRatio: AspectRatioId;
  fps: ExportFps;
  durationSec: number; // 0 = manual stop
  showFrameOverlay: boolean;
}

export interface StepCell {
  active: boolean;
  /** Velocity / amplitude multiplier from 0.2 to 1.0 */
  velocity: number;
  /** Sub-step ratchet/stutter count (1 = single hit, 2..4 = rapid micro-burst) */
  ratchet: 1 | 2 | 3 | 4;
  /** Pitch ratio index into intervalRatios */
  ratioIndex: number;
}

export interface BaseVoiceParams {
  level: number;
  muted: boolean;
  solo: boolean;
  probability: number;
  /** Named instrument from audio/instruments for perc, lead, arp and texture lanes */
  instrument?: string;
}

export interface SubParams extends BaseVoiceParams {
  freqHz: number;
  pitchDropHz: number;
  decayMs: number;
  drive: number;
}

export interface ClickParams extends BaseVoiceParams {
  freqHz: number;
  q: number;
  decayMs: number;
  fold: number;
}

export interface ToneParams extends BaseVoiceParams {
  baseFreqHz: number;
  gateMs: number;
  fmIndex: number;
  panSpread: number;
}

export interface NoiseParams extends BaseVoiceParams {
  color: 'white' | 'pink';
  filterFreqHz: number;
  filterQ: number;
  decayMs: number;
  fold: number;
}

export interface GrainParams extends BaseVoiceParams {
  baseFreqHz: number;
  grainMs: number;
  density: number;
  spread: number;
}

export interface ByteParams extends BaseVoiceParams {
  formula: 0 | 1 | 2 | 3;
  /** When set, this lane plays a bass line instead of bytebeat */
  bass?: import('./audio/bass').BassSpec;
  clockHz: number;
  durationMs: number;
  bits: number;
}

export interface DroneParams {
  enabled: boolean;
  freqHz: number;
  detuneHz: number;
  dustRate: number;
  level: number;
}

export interface MasterFxParams {
  bitcrushBits: number; // 4..16 (16 = bypass)
  delayMix: number; // 0..0.65
  delayMs: number; // 15..260
  delayFeedback: number; // 0..0.72
  reverbMix: number; // 0..0.6
  turingMutation: number; // 0..35 (%) live step mutation probability
}

export interface PercParams extends BaseVoiceParams {
  mode: PercMode;
  freqHz: number;
  decayMs: number;
  drive: number;
}

export interface LeadParams extends BaseVoiceParams {
  wave: LeadWave;
  baseFreqHz: number;
  glideMs: number;
  gateMs: number;
  vibratoHz: number;
  vibratoDepth: number;
  cutoffHz: number;
}

export interface ArpParams extends BaseVoiceParams {
  wave: ArpWave;
  baseFreqHz: number;
  direction: ArpDirection;
  rate: 1 | 2 | 4;
  gateMs: number;
  cutoffHz: number;
  octaves: 1 | 2;
}

export interface SfxParams extends BaseVoiceParams {
  mode: SfxMode;
  startFreqHz: number;
  endFreqHz: number;
  durationMs: number;
  q: number;
}

export interface SynthParams {
  sub: SubParams;
  click: ClickParams;
  tone: ToneParams;
  noise: NoiseParams;
  grain: GrainParams;
  byte: ByteParams;
  perc: PercParams;
  lead: LeadParams;
  arp: ArpParams;
  sfx: SfxParams;
  drone: DroneParams;
  fx: MasterFxParams;
}

export type AudioControlTarget = 'complexity' | 'barcodeDensity' | 'glow' | 'vectorScale';

export interface AudioControlRoute {
  id: string;
  enabled: boolean;
  minHz: number;
  maxHz: number;
  target: AudioControlTarget;
  amount: number;
  smoothing: number;
}

export interface VisualParams {
  mode: VisualMode;
  inverted: boolean;
  exclusionFlash: boolean;
  barcodeDensity: number;
  vectorScale: number;
  persistence: number;
  complexity: number; // 0..1 visual density / multi-layering
  glow: number; // 0..1 phosphor bloom
  automataRule: 30 | 90 | 110 | 184;
  pointerMod: boolean;
  /** Optional per-preset spectrum-band routing; absent on legacy projects. */
  audioControlRoutes?: AudioControlRoute[];
}

export interface HarmonicChordPlan {
  bar: number;
  rootRatioIndex: number;
  chordToneRatioIndices: [number, number, number];
}

export interface HarmonicPlan {
  version: 1;
  rootFrequencyHz: number;
  progression: HarmonicChordPlan[];
}

export interface StudioPatch {
  id: string;
  name: string;
  subtitle: string;
  sourceLabel: string;
  genre?: string;
  kit?: DrumKitId;
  seed: string;
  /** Generator implementation used to create this patch; absent on legacy projects. */
  generatorVersion?: number;
  /** Seeded chord progression generated for this patch; absent on legacy projects. */
  harmony?: HarmonicPlan;
  bpm: number;
  swing: number;
  stepCount: 16 | 32;
  /** Song sections; undefined uses the genre's shape, [] loops the pattern */
  arrangement?: import('./audio/arrangement').Section[];
  channelFx?: Partial<Record<ChannelId, Partial<import('./audio/fxBus').ChannelFx>>>;
  /** Optional versioned canonical composition plan (schemaVersion: 1, 96 PPQ). */
  compositionPlan?: import('./composer/types').CompositionPlan;
  masterVolume: number;
  intervalRatios: number[];
  patterns: Record<ChannelId, StepCell[]>;
  synth: SynthParams;
  visual: VisualParams;
  exportConfig: ExportSettings;
  isCustom?: boolean;
}

export interface StudyReference {
  id: string;
  index: string;
  title: string;
  author: string;
  category: string;
  url: string;
  linkedPresetId: string;
  linkedVisualMode: VisualMode;
  appliedFeature: string;
}

export interface AudioFrameData {
  leftTime: Float32Array<ArrayBuffer>;
  rightTime: Float32Array<ArrayBuffer>;
  spectrum: Uint8Array<ArrayBuffer>;
  /** Frequency spacing between adjacent FFT bins, in Hz. */
  spectrumBinHz?: number;
  peakLevel: number;
  rmsLevel: number;
  subEnergy: number;
  midEnergy: number;
  highEnergy: number;
  spectralCentroid: number; // 0..1 normalized brightness
  spectralFlatness: number; // 0..1 tonality vs noise
  zeroCrossingRate: number; // 0..1 glitch / transient rate
  phaseCorrelation: number; // -1..+1 stereo phase coherence
  clickPulse: number;
  tonePulse: number;
  noisePulse: number;
  subPulse: number;
  grainPulse: number;
  bytePulse: number;
  lastRatio: number;
}

export type AudioSourceMode = 'composition' | 'synth' | 'track' | 'hybrid';

export interface TempoPoint {
  timeSec: number;
  bpm: number;
}

export type BeatsPerBar = 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type TrackTempoMode = 'pending' | 'flat' | 'dynamic';

export interface TrackAnalysis {
  fileName: string;
  durationSec: number;
  sampleRate: number;
  channels: number;
  bpm: number;
  bpmConfidence: number; // 0..100
  tempoMap: TempoPoint[];
  beatOffsetSec: number;
  beats: number[];
  downbeats: number[];
  onsets: number[];
  drops: number[];
  key: string;
  scale: 'major' | 'minor';
  keyConfidence: number; // 0..100
  rmsDb: number;
  peakDb: number;
  crestFactorDb: number;
  spectralCentroidAvg: number; // Hz approx
  waveformPeaks: Float32Array;
  lowTimeline: Float32Array;
  midTimeline: Float32Array;
  highTimeline: Float32Array;
  hopSec: number;
  frameLow: Float32Array;
  frameMid: Float32Array;
  frameHigh: Float32Array;
  frameFlux: Float32Array;
}

export interface TrackReactiveSettings {
  gain: number; // 0..1.5
  sensitivity: number; // 0.4..2.2
  loopEnabled: boolean;
  bpmMultiplier: 0.5 | 1 | 2;
  /** Pending requires review of a detected variable-tempo map before it is applied. */
  tempoMode?: TrackTempoMode;
  /** User-selected constant tempo; defaults to the track's detected opening BPM. */
  flatBpm?: number;
  /** True only after the user explicitly applies a flat clock to non-rhythmic audio. */
  manualFlatTempo?: boolean;
  /** Undefined keeps automatic 2/4/8-beat mapping for the selected multiplier. */
  beatsPerBar?: BeatsPerBar;
}

export type MusicalPhraseKind =
  | 'intro'
  | 'build'
  | 'drop'
  | 'peak'
  | 'breakdown'
  | 'release'
  | 'steady'
  | 'outro';

/** Ephemeral phrase context captured with TrackBeatState for deterministic render replay. */
export interface MusicalChoreographyFrame {
  phraseIndex: number;
  phrasePhase: number;
  kind: MusicalPhraseKind;
  intensity: number;
  low: number;
  mid: number;
  high: number;
  flux: number;
  tension: number;
  contrast: number;
  transientDensity: number;
  boundary: number;
}

export interface TrackBeatState {
  currentTime: number;
  durationSec: number;
  beatIndex: number;
  barNumber: number;
  beatInBar: number;
  beatsPerBar: number;
  beatPhase: number;
  isDownbeat: boolean;
  isDropActive: boolean;
  /** 0..1 buildup across the eight complete bars before the next aligned drop. */
  build: number;
  effectiveBpm: number;
  /** Derived from existing TrackAnalysis; not persisted in .schemata. */
  choreography?: MusicalChoreographyFrame;
}

