import type { StyleRenderCtx } from './types';

export type LatticeAudioRole =
  | 'voronoi' | 'halftone' | 'honeycomb' | 'cairo' | 'op-art'
  | 'hilbert' | 'dragon' | 'mesh' | 'kagome' | 'moire'
  | 'dot-wave' | 'cross-field' | 'coral';

/** Each construction receives audio according to its spatial/optical mechanism. */
export function resolveLatticePhase(rc: StyleRenderCtx, role: LatticeAudioRole): number {
  const { motion, frame, geometry } = rc;
  switch (role) {
    case 'voronoi':
      return rc.phase + motion.movement * 0.26 + motion.stereo * 0.18
        + motion.low * 0.12 + (geometry?.deformation ?? 0) * 0.08;
    case 'halftone':
      return rc.phase + motion.bass * 0.24 + motion.high * 0.18
        + frame.subPulse * 0.12 + motion.centroid * 0.08;
    case 'honeycomb':
      return rc.phase + motion.low * 0.22 + motion.mid * 0.18
        + motion.flux * 0.12 + (geometry?.growth ?? 0) * 0.08;
    case 'cairo':
      return rc.phase + motion.mid * 0.30 + motion.high * 0.18
        + motion.stereo * 0.14 + (geometry?.layering ?? 0) * 0.10;
    case 'op-art':
      return rc.phase + motion.bass * 0.28 + motion.movement * 0.16
        + frame.subEnergy * 0.12 + motion.low * 0.08;
    case 'hilbert':
      return rc.phase + motion.flux * 0.26 + motion.transient * 0.18
        + motion.high * 0.12 + frame.clickPulse * 0.08;
    case 'dragon':
      return rc.phase + motion.mid * 0.20 + motion.high * 0.18
        + motion.centroid * 0.14 + frame.tonePulse * 0.08;
    case 'mesh':
      return rc.phase + motion.stereo * 0.20 + motion.movement * 0.18
        + motion.mid * 0.14 + (geometry?.deformation ?? 0) * 0.08;
    case 'kagome':
      return rc.phase + motion.low * 0.24 + motion.bass * 0.14
        + motion.air * 0.12 + (geometry?.growth ?? 0) * 0.08;
    case 'moire':
      return rc.phase + motion.high * 0.28 + motion.centroid * 0.18
        + motion.stereo * 0.12 + frame.tonePulse * 0.08;
    case 'dot-wave':
      return rc.phase + motion.transient * 0.24 + motion.low * 0.16
        + motion.mid * 0.12 + frame.subPulse * 0.08;
    case 'cross-field':
      return rc.phase + motion.high * 0.22 + motion.flux * 0.16
        + motion.stereo * 0.12 + frame.bytePulse * 0.08;
    case 'coral':
      return rc.phase + motion.low * 0.24 + motion.mid * 0.16
        + motion.flux * 0.12 + (geometry?.branching ?? 0) * 0.08;
  }
}
