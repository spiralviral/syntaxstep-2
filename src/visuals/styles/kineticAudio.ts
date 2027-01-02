import type { StyleRenderCtx } from './types';

export type KineticPhaseRole =
  | 'walker'
  | 'gear-train'
  | 'pantograph'
  | 'iris'
  | 'levitator'
  | 'zoetrope'
  | 'loom'
  | 'epitrochoid'
  | 'prism'
  | 'chronophoto';

/**
 * Each mechanism gets a phase driver matching its physical or optical role.
 * This deliberately avoids the former shared splitting/deformation/reconfiguration
 * formula, which made unrelated machines accelerate and articulate alike.
 */
export function resolveKineticPhase(rc: StyleRenderCtx, role: KineticPhaseRole): number {
  const { motion, frame, geometry } = rc;
  const g = geometry;
  switch (role) {
    case 'walker':
      return rc.phase + motion.low * 0.44 + motion.bass * 0.22
        + (g?.growth ?? 0) * 0.16 + rc.energyFlux * 0.08;
    case 'gear-train':
      return rc.phase + motion.bass * 0.36 + motion.mid * 0.20
        + (g?.reconfiguration ?? 0) * 0.16 + frame.tonePulse * 0.08;
    case 'pantograph':
      return rc.phase + motion.mid * 0.32 + motion.high * 0.18
        + motion.stereo * 0.24 + motion.transient * 0.08;
    case 'iris':
      return rc.phase + motion.bass * 0.36 + (g?.deformation ?? 0) * 0.18
        + frame.subPulse * 0.14 + motion.transient * 0.06;
    case 'levitator':
      return rc.phase + motion.high * 0.30 + motion.mid * 0.24
        + motion.centroid * 0.16 + frame.tonePulse * 0.08;
    case 'zoetrope':
      return rc.phase + motion.high * 0.28 + motion.flux * 0.20
        + frame.clickPulse * 0.14 + (g?.splitting ?? 0) * 0.10;
    case 'loom':
      return rc.phase + motion.low * 0.26 + motion.mid * 0.28
        + (g?.layering ?? 0) * 0.16 + frame.bytePulse * 0.08;
    case 'epitrochoid':
      return rc.phase + motion.mid * 0.24 + motion.high * 0.22
        + motion.centroid * 0.14 + (g?.reconfiguration ?? 0) * 0.12;
    case 'prism':
      return rc.phase + motion.high * 0.28 + motion.air * 0.22
        + motion.stereo * 0.12 + (g?.splitting ?? 0) * 0.14;
    case 'chronophoto':
      return rc.phase + motion.low * 0.30 + motion.bass * 0.20
        + motion.movement * 0.18 + rc.energyFlux * 0.12;
  }
}
