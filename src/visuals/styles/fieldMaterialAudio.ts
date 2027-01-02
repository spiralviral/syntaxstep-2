import type { StyleRenderCtx } from './types';

export type FieldMaterialRole =
  | 'neural' | 'boids' | 'lightning' | 'tectonic' | 'dunes'
  | 'filaments' | 'pulsar' | 'ferrofluid' | 'rain';

/** Audio controls follow the simulated force, material or event process. */
export function resolveFieldMaterialPhase(rc: StyleRenderCtx, role: FieldMaterialRole): number {
  const { motion, frame, geometry } = rc;
  switch (role) {
    case 'neural':
      return rc.phase + motion.transient * 0.30 + motion.mid * 0.18
        + motion.flux * 0.16 + (geometry?.branching ?? 0) * 0.10;
    case 'boids':
      return rc.phase + motion.stereo * 0.24 + motion.low * 0.18
        + motion.movement * 0.18 + frame.phaseCorrelation * 0.08;
    case 'lightning':
      return rc.phase + motion.flux * 0.34 + motion.transient * 0.22
        + motion.high * 0.10 + frame.clickPulse * 0.08;
    case 'tectonic':
      return rc.phase + motion.bass * 0.28 + motion.low * 0.18
        + motion.movement * 0.12 + (geometry?.deformation ?? 0) * 0.08;
    case 'dunes':
      return rc.phase + motion.low * 0.28 + motion.bass * 0.12
        + motion.air * 0.10 + frame.subEnergy * 0.08;
    case 'filaments':
      return rc.phase + motion.high * 0.28 + motion.air * 0.20
        + motion.centroid * 0.12 + frame.tonePulse * 0.08;
    case 'pulsar':
      return rc.phase + motion.transient * 0.26 + motion.bass * 0.18
        + motion.flux * 0.14 + frame.subPulse * 0.08;
    case 'ferrofluid':
      return rc.phase + motion.bass * 0.26 + motion.high * 0.16
        + motion.centroid * 0.12 + (geometry?.deformation ?? 0) * 0.10;
    case 'rain':
      return rc.phase + motion.low * 0.22 + motion.high * 0.18
        + motion.stereo * 0.12 + motion.movement * 0.10;
  }
}
