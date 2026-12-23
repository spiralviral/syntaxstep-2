import type { ChannelId, StudioPatch } from '../types';
import type { SeededRNG } from '../utils/prng';
import type { ExtendedVoiceContext } from './extendedVoices';
import type { VoiceContext } from './voices';

export interface VoiceContextInputs {
  ctx: BaseAudioContext;
  dest: AudioNode;
  limiter: AudioNode;
  patch: StudioPatch;
  rng: SeededRNG;
  impulseBuffer: AudioBuffer | null;
  whiteBuffer: AudioBuffer | null;
  pinkBuffer: AudioBuffer | null;
  modActive: boolean;
  modX: number;
  modY: number;
  nextTonePan: () => number;
  getBytebeatBuffer: (formula: number, clockHz: number, bits: number) => AudioBuffer | null;
  onPulse: VoiceContext['onPulse'];
}

export interface ExtendedVoiceContextInputs {
  ctx: BaseAudioContext;
  dest: AudioNode;
  patch: StudioPatch;
  rng: SeededRNG;
  whiteBuffer: AudioBuffer | null;
  pinkBuffer: AudioBuffer | null;
  modActive: boolean;
  modX: number;
  modY: number;
  lastLeadFreq: number;
  setLastLeadFreq: (frequency: number) => void;
  getPreviousBassFrequency: () => number;
  setPreviousBassFrequency: (frequency: number) => void;
  arpStepCounter: number;
  nextArpStep: () => number;
  onPulse: ExtendedVoiceContext['onPulse'];
}

/** Creates or refreshes the cached base-voice context without replacing its stable callbacks. */
export function refreshVoiceContext(
  cached: VoiceContext | null,
  input: VoiceContextInputs
): VoiceContext {
  if (!cached) return { ...input };

  cached.dest = input.dest;
  cached.patch = input.patch;
  cached.rng = input.rng;
  cached.impulseBuffer = input.impulseBuffer;
  cached.whiteBuffer = input.whiteBuffer;
  cached.pinkBuffer = input.pinkBuffer;
  cached.modActive = input.modActive;
  cached.modX = input.modX;
  cached.modY = input.modY;
  return cached;
}

/** Creates or refreshes the cached extended-voice context and its mutable musical state. */
export function refreshExtendedVoiceContext(
  cached: ExtendedVoiceContext | null,
  input: ExtendedVoiceContextInputs
): ExtendedVoiceContext {
  if (!cached) return { ...input };

  cached.dest = input.dest;
  cached.patch = input.patch;
  cached.rng = input.rng;
  cached.whiteBuffer = input.whiteBuffer;
  cached.pinkBuffer = input.pinkBuffer;
  cached.modActive = input.modActive;
  cached.modX = input.modX;
  cached.modY = input.modY;
  cached.lastLeadFreq = input.lastLeadFreq;
  cached.arpStepCounter = input.arpStepCounter;
  return cached;
}
