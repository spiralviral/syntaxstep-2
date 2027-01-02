import type { StyleRenderCtx } from './types';

export type FieldFlowRole = 'vector-field' | 'moire' | 'dipole' | 'strings' | 'contour' | 'orrery';

/** Audio drivers are specific to the field's physical interpretation. */
export function resolveFieldFlowPhase(rc: StyleRenderCtx, role: FieldFlowRole): number {
  const { motion, frame, geometry } = rc;
  switch (role) {
    case 'vector-field':
      return rc.phase + motion.low * 0.28 + motion.mid * 0.22
        + motion.stereo * 0.16 + motion.movement * 0.14;
    case 'moire':
      return rc.phase + motion.high * 0.30 + motion.mid * 0.16
        + motion.centroid * 0.12 + (geometry?.splitting ?? 0) * 0.08;
    case 'dipole':
      return rc.phase + motion.bass * 0.34 + motion.low * 0.18
        + frame.subEnergy * 0.16 + (geometry?.deformation ?? 0) * 0.08;
    case 'strings':
      return rc.phase + motion.transient * 0.28 + motion.mid * 0.20
        + motion.high * 0.12 + frame.tonePulse * 0.10;
    case 'contour':
      return rc.phase + motion.low * 0.26 + motion.bass * 0.14
        + motion.movement * 0.18 + (geometry?.growth ?? 0) * 0.08;
    case 'orrery':
      return rc.phase + motion.mid * 0.24 + motion.high * 0.14
        + motion.centroid * 0.18 + motion.stereo * 0.12;
  }
}
