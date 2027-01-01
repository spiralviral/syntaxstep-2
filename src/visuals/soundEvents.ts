import type { AudioFrameData } from '../types';
import type { AudioMotion } from './audioMotion';

export interface SoundRoleSignals {
  kick: number; snare: number; bass: number; pluck: number; glitch: number; feedback: number;
}
const clamp01 = (value: number): number =>
  Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

/** Convert synthesis-lane envelopes and spectral movement into named visual drives. */
export function deriveSoundRoleSignals(frame: AudioFrameData, motion: AudioMotion): SoundRoleSignals {
  return {
    kick: clamp01(Math.max(frame.subPulse, frame.subEnergy * 0.38)),
    snare: clamp01(Math.max(frame.clickPulse, frame.noisePulse * 0.12)),
    bass: clamp01(motion.bass * 0.72 + frame.subEnergy * 0.28),
    pluck: clamp01(frame.tonePulse * 0.68 + frame.grainPulse * 0.32),
    glitch: clamp01(frame.bytePulse * 0.52 + frame.noisePulse * 0.14
      + frame.zeroCrossingRate * 0.12 + motion.flux * 0.22),
    feedback: clamp01(frame.grainPulse * 0.16 + frame.noisePulse * 0.16
      + motion.movement * 0.38 + motion.flux * 0.30),
  };
}
