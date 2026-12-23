import type { ChannelId, DrumKitId } from '../types';

export const COMPOSER_ID = 'syntaxstep-composer' as const;
export const COMPOSER_VERSION = '1.0.0' as const;
export const COMPOSITION_SCHEMA_VERSION = 1 as const;
/** Standard MIDI resolution: 96 pulses per quarter note (24 ticks per 16th step). */
export const PPQ = 96 as const;

export type ScaleId =
  | 'minor'
  | 'major'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'locrian'
  | 'harmonic-minor'
  | 'minor-pentatonic'
  | 'blues';

export type PartRole =
  | 'drums'
  | 'bass'
  | 'chords'
  | 'lead'
  | 'arp'
  | 'perc'
  | 'texture'
  | 'fx';

export type Articulation =
  | 'normal'
  | 'staccato'
  | 'legato'
  | 'accent'
  | 'ghost'
  | 'slide'
  | 'flam'
  | 'open';

export type TransitionType =
  | 'cut'
  | 'fill'
  | 'riser'
  | 'drop'
  | 'filter-sweep'
  | 'snare-roll'
  | 'silence';

export type ChordQuality =
  | 'maj'
  | 'min'
  | 'dim'
  | 'aug'
  | 'sus2'
  | 'sus4'
  | 'maj7'
  | 'min7'
  | 'dom7'
  | 'min9'
  | 'maj9'
  | 'power';

export interface MeterSpec {
  beatsPerBar: number;
  beatUnit: number;
}

export interface KeySpec {
  /** Root MIDI pitch class anchor (e.g. 60 = C4, 57 = A3). */
  tonicMidi: number;
  scale: ScaleId;
}

export interface NoteEvent {
  startTick: number;
  durationTicks: number;
  pitchMidi: number;
  velocity: number;
  articulation?: Articulation;
  /** Optional target lane override for multi-lane parts (e.g. kick/snare/hat inside drums). */
  channel?: ChannelId;
  /** Optional sub-step ratchet count (1..4) when compiled to the step grid. */
  ratchet?: 1 | 2 | 3 | 4;
}

export interface ChordEvent {
  id: string;
  startTick: number;
  durationTicks: number;
  /** Roman numeral or symbolic chord label (e.g. 'i7', 'bVI', 'iv9'). */
  symbol: string;
  rootMidi: number;
  quality: ChordQuality;
  inversion: number;
  /** Explicit MIDI note numbers forming the sounding voicing. */
  voicing: number[];
}

export interface MotifDevelopmentRule {
  transposeSemitones?: number;
  rhythmicShiftTicks?: number;
  invert?: boolean;
  retrograde?: boolean;
  velocityScale?: number;
}

export interface MusicalMotif {
  id: string;
  role: PartRole;
  phraseBars: number;
  events: NoteEvent[];
  developmentRules?: MotifDevelopmentRule[];
}

export interface CompositionClip {
  id: string;
  partId: string;
  name: string;
  lengthBars: number;
  motifId?: string;
  development?: MotifDevelopmentRule;
  events: NoteEvent[];
}

export interface CompositionPart {
  id: string;
  role: PartRole;
  name: string;
  channel: ChannelId;
  register: [minMidi: number, maxMidi: number];
  instrument?: string;
  clips: CompositionClip[];
}

export interface SectionTransition {
  type: TransitionType;
  lengthBars: number;
  intensity: number;
}

export interface SongSection {
  id: string;
  name: string;
  startBar: number;
  lengthBars: number;
  energy: number;
  /** Part IDs active in this section. */
  activePartIds: string[];
  /** Maps partId -> clipId played during this section. */
  clipRefs: Record<string, string>;
  transitionOut?: SectionTransition;
}

export interface CompositionConstraints {
  genreLocked?: boolean;
  bpmLocked?: boolean;
  kitLocked?: boolean;
  lockedBpm?: number;
  lockedKit?: DrumKitId;
  meter?: MeterSpec;
  targetBars?: number;
}

export interface CompositionPlan {
  schemaVersion: typeof COMPOSITION_SCHEMA_VERSION;
  ppq: typeof PPQ;
  generator: {
    id: typeof COMPOSER_ID;
    version: string;
    seed: string;
    genreId: string;
  };
  context: {
    bpm: number;
    swing: number;
    kit: DrumKitId;
    meter: MeterSpec;
    key: KeySpec;
  };
  harmony: ChordEvent[];
  motifs: MusicalMotif[];
  parts: CompositionPart[];
  sections: SongSection[];
}

export interface MusicalContext {
  seed: string;
  genreId: string;
  bpm: number;
  swing: number;
  kit: DrumKitId;
  meter: MeterSpec;
  key: KeySpec;
  ppq: typeof PPQ;
  ticksPerBeat: number;
  ticksPerBar: number;
  ticksPerStep: number;
}

export interface CompositionProfile {
  genreId: string;
  label: string;
  family: string;
  bpmRange: [number, number];
  swingRange: [number, number];
  defaultKit: DrumKitId;
  preferredKits: DrumKitId[];
  preferredScales: ScaleId[];
  rhythm: {
    backbeat: 'four-on-floor' | 'two-and-four' | 'halftime' | 'syncopated' | 'broken';
    syncopation: number;
    subdivision: 8 | 16 | 32;
    hatFeel: 'straight' | 'swung' | 'rolling' | 'triplet-grid' | 'sparse';
    ghostNoteDensity: number;
  };
  bass: {
    style: 'sub' | '808' | 'reese' | 'acid' | 'roll' | 'wobble' | 'organ';
    rootEmphasis: number;
    passingNotes: number;
    syncopation: number;
    register: [number, number];
  };
  harmony: {
    chordsPerBar: number;
    movement: 'static-pedal' | 'two-chord-vamp' | 'modal-loop' | 'progression';
    modalCharacter: ScaleId;
    extensions: ChordQuality[];
    voiceLead: boolean;
  };
  melody: {
    motifBars: 1 | 2 | 4;
    contour: 'stepwise' | 'leaping' | 'arch' | 'descending' | 'call-response';
    repetition: number;
    register: [number, number];
    density: number;
  };
  arrangement: {
    sectionLengths: Record<string, number>;
    energyCurve: number[];
    preferredTransitions: TransitionType[];
  };
  orchestration: {
    essentialRoles: PartRole[];
    optionalRoles: PartRole[];
    maxSimultaneousParts: number;
  };
  production: {
    space: number;
    dynamics: number;
    drive: number;
    stereoWidth: number;
  };
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  path: string;
  message: string;
}

export interface ValidationReport {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}
