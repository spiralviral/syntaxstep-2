import type { MeterSpec } from '../types';

export type GrooveRole =
  | 'kick'
  | 'snare'
  | 'closedHat'
  | 'openHat'
  | 'ghost'
  | 'percussion'
  | 'bassPulse';

export type SwingSubdivision = 'straight' | 'swing8' | 'swing16' | 'shuffle';

export type GrooveVariationType = 'density' | 'displacement' | 'accent' | 'ornament';

export type GrooveArticulation =
  | 'accent'
  | 'normal'
  | 'soft'
  | 'ghost'
  | 'open'
  | 'closed'
  | 'rim'
  | 'fill'
  | 'slide'
  | 'sidechained'
  | 'flam';

export interface RhythmEvent {
  /** Absolute tick position on the 96-PPQ timeline (384 ticks/bar in 4/4). */
  tick: number;
  /** Normalized amplitude [0.05..1.0]. */
  velocity: number;
  /** Fine timing offset in ticks relative to quantized grid position (clamped to safe bounds). */
  microOffset: number;
  /** Trigger probability [0..1]. */
  probability: number;
  /** Role articulation / feel label. */
  articulation: GrooveArticulation;
  /** Optional sub-step ratchet count (1..4) when compiled to the step grid. */
  ratchet?: 1 | 2 | 3 | 4;
  /** True when the event is a protected genre-defining anchor. */
  anchor?: boolean;
  /** Optional note length in ticks (used primarily for bassPulse and open hats). */
  durationTicks?: number;
}

export interface TimingFeel {
  subdivision: SwingSubdivision;
  /** Global groove swing intensity [0..1]. */
  amount: number;
  /** Multiplier per GrooveRole controlling how strongly swing/push applies. */
  laneFeel: Record<GrooveRole, number>;
  /** Typical role microtiming bias in ticks (negative = ahead, positive = laid back). */
  laneBiasTicks: Record<GrooveRole, number>;
  /** Hard clamp on absolute microOffset in ticks. */
  maxMicroOffsetTicks: number;
}

export interface GrooveVariation {
  barIndex: number;
  label: string;
  types: GrooveVariationType[];
  intensity: number;
  description: string;
}

export interface GrooveRoles {
  kick: RhythmEvent[];
  snare: RhythmEvent[];
  closedHat: RhythmEvent[];
  openHat: RhythmEvent[];
  ghost: RhythmEvent[];
  percussion: RhythmEvent[];
  bassPulse: RhythmEvent[];
}

export interface GrooveBlueprint {
  schemaVersion: 1;
  profileId: string;
  seed: string;
  barsPerPhrase: number;
  meter: MeterSpec;
  roles: GrooveRoles;
  timing: TimingFeel;
  variations: GrooveVariation[];
}

export interface GrooveGrammar {
  profileId: string;
  label: string;
  bpmRange: [number, number];
  /** Hard anchor step indices (0..15) per bar that define the genre. */
  kickAnchors: number[];
  kickOptionalPool: number[];
  kickMinPerBar: number;
  kickMaxPerBar: number;
  snareAnchors: number[];
  snareOptionalPool: number[];
  hatStyle: 'swung-8' | 'shuffled-16' | 'offbeat-house' | 'rolling-dnb' | 'rolling-psy' | 'footwork-grid' | 'breakcore-chopped' | 'electro-syncopated' | 'trap-ratchet' | 'straight-pop' | 'industrial-stutter' | 'acid-electro' | 'lofi-house' | 'sparse-organic' | 'four-on-floor-tight' | 'microsound-pulse';
  openHatPool: number[];
  openHatMaxPerBar: number;
  ghostPool: number[];
  ghostDensity: number;
  percPool: number[];
  percMaxPerBar: number;
  bassMode: 'syncopated-gaps' | 'ukg-skip' | 'offbeat-house' | 'reese-space' | 'rolling-16th' | 'footwork-bounce' | 'trap-808-slide' | 'breakcore-chop' | 'electro-sequence' | 'synthpop-rooted' | 'industrial-pulse' | 'wobble-sustain' | 'acid-16th' | 'lofi-root-fifth' | 'funk-glide' | 'vaporwave-sustain' | 'phonk-cowbell' | 'microsound-pulse';
  suppressBassOnKick: boolean;
  timing: TimingFeel;
  /** Velocity ranges [min, max] by role. */
  velocityBands: Record<GrooveRole, [number, number]>;
  /** Acceptable total events/bar range across all roles for automated sanity checks. */
  densityBounds: [minEventsPerBar: number, maxEventsPerBar: number];
}

export interface GrooveValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface GrooveValidationReport {
  valid: boolean;
  errors: GrooveValidationIssue[];
  warnings: GrooveValidationIssue[];
  stats: {
    bars: number;
    eventsPerBar: number;
    kickPerBar: number;
    snarePerBar: number;
    ghostMaxVelocity: number;
    accentMinVelocity: number;
    maxAbsMicroOffset: number;
    uniqueBarSignatures: number;
  };
}
