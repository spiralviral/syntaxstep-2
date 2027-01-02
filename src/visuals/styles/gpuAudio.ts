import type { StyleRenderCtx } from './types';

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

/** Blend frame bands with continuous motion and phrase intent for GPU-backed styles. */
export function gpuAudioInputs(rc: StyleRenderCtx): {
  bass: number; mid: number; high: number; build: number; complexity: number; density: number;
} {
  const motion = rc.motion;
  const phrase = rc.choreography;
  const portrait = rc.composition?.profile.layout === 'portrait';
  return {
    bass: clamp(rc.frame.subEnergy * 0.65 + motion.bass * 0.25 + (phrase?.low ?? 0) * 0.1, 0, 1),
    mid: clamp(rc.frame.midEnergy * 0.65 + motion.mid * 0.25 + (phrase?.mid ?? 0) * 0.1, 0, 1),
    high: clamp(rc.frame.highEnergy * 0.65 + motion.high * 0.25 + (phrase?.high ?? 0) * 0.1, 0, 1),
    build: clamp(rc.beat.build + (phrase?.kind === 'build' ? phrase.intensity * 0.1 : 0), 0, 1),
    complexity: clamp(
      rc.complexity + motion.movement * 0.07
        + (phrase?.kind === 'build' ? phrase.intensity * 0.04 : 0)
        + (phrase?.kind === 'drop' ? phrase.contrast * 0.03 : 0),
      0, 1.8,
    ),
    density: clamp(
      rc.density + motion.flux * 0.06 + motion.transient * 0.04
        + (phrase?.transientDensity ?? 0) * 0.05 + (portrait ? 0.08 : 0),
      0, 1.8,
    ),
  };
}
