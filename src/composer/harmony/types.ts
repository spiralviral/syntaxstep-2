import type { ChordQuality, ScaleId } from '../types';

export type HarmonicBehaviour =
  | 'modal-vamp'
  | 'extended-loop'
  | 'sparse-groove'
  | 'dark-modal'
  | 'pedal-tonic';

export type ChordArticulationStyle = 'stab' | 'pad' | 'pluck' | 'sustained';

export interface ScaleDefinition {
  id: ScaleId;
  label: string;
  /** Semitone offsets above the tonic (ascending, unique within 0..11). */
  intervals: number[];
  /** Characteristic diatonic chord qualities for scale degrees 0..n-1. */
  degreeQualities: ChordQuality[];
}

export interface HarmonicChordEvent {
  id: string;
  startTick: number;
  durationTicks: number;
  /** 0-indexed scale degree of the chord root. */
  rootDegree: number;
  /** MIDI pitch class anchor of the root in octave 3/4. */
  rootMidi: number;
  quality: ChordQuality;
  /** Explicit extra intervals above root (e.g. [10, 14] for 7th and 9th). */
  extensions: number[];
  inversion: number;
  /** Symbolic roman label such as "i9", "bVImaj7", "V7". */
  symbol: string;
  /** Relative harmonic tension [0..1], where 0 = stable tonic home. */
  tension: number;
}

export interface VoicedChord {
  chordId: string;
  startTick: number;
  durationTicks: number;
  /** Sorted low-to-high MIDI pitches forming the sounding voicing. */
  pitches: number[];
  /** Chosen chord inversion (0 = root position, 1 = first inversion, etc.). */
  inversion: number;
  articulation: ChordArticulationStyle;
  /** Average voice movement in semitones from the preceding chord. */
  voiceLeadingCost: number;
  /** Number of pitch classes retained from the preceding chord. */
  commonTonesRetained: number;
}

export interface HarmonicContext {
  tonicMidi: number;
  tonicName: string;
  scale: ScaleDefinition;
  mode: ScaleId;
  tuning: '12tet';
  /** Number of chord changes per bar (e.g. 0.5 = one chord every 2 bars, 1 = per bar). */
  harmonicRhythm: number;
  /** Cycle length in bars (1, 2, 4, or 8). */
  cycleBars: 1 | 2 | 4 | 8;
  behaviour: HarmonicBehaviour;
  progression: HarmonicChordEvent[];
  voicings: VoicedChord[];
}

export interface ProgressionProfile {
  genreId: string;
  label: string;
  behaviour: HarmonicBehaviour;
  permittedScales: ScaleId[];
  /** Preferred MIDI tonic range (e.g. [50, 60] for D3..C4). */
  tonicRange: [number, number];
  /** Permitted cycle lengths in bars. */
  cycleBarsOptions: Array<1 | 2 | 4 | 8>;
  /** Permitted harmonic rhythm values (chords per bar). */
  harmonicRhythmOptions: number[];
  /** Weighted diatonic scale degree transitions [fromDegree][toDegree]. */
  degreeWeights: number[];
  /** Preferred chord qualities / extensions. */
  extensionPool: ChordQuality[];
  /** Chance to hold a static tonic pedal chord across the cycle. */
  pedalChance: number;
  /** Chord register bounds [minMidi, maxMidi]. */
  chordRegister: [number, number];
  /** Default performance style for chord playback. */
  articulation: ChordArticulationStyle;
  /** Target maximum average voice-leading movement in semitones. */
  maxAvgVoiceMove: number;
}
