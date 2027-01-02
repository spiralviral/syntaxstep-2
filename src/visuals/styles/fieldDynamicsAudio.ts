import type { StyleRenderCtx } from './types';

export type FieldDynamicsRole =
  | 'gravity' | 'corona' | 'isobars' | 'vortex' | 'wavefront'
  | 'wind-tunnel' | 'star-stream' | 'double-pendulum' | 'pendulum-wave';

/** Distinct drivers for gravity, plasma, weather, fluid, wave and linkage systems. */
export function resolveFieldDynamicsPhase(rc: StyleRenderCtx, role: FieldDynamicsRole): number {
  const { motion, frame, geometry } = rc;
  switch (role) {
    case 'gravity':
      return rc.phase + motion.bass * 0.34 + motion.low * 0.16
        + motion.movement * 0.12 + (geometry?.growth ?? 0) * 0.08;
    case 'corona':
      return rc.phase + motion.high * 0.26 + motion.air * 0.30
        + motion.centroid * 0.12 + frame.tonePulse * 0.08;
    case 'isobars':
      return rc.phase + motion.low * 0.30 + motion.mid * 0.12
        + motion.movement * 0.18 + (geometry?.deformation ?? 0) * 0.06;
    case 'vortex':
      return rc.phase + motion.low * 0.28 + motion.mid * 0.18
        + motion.stereo * 0.12 + (geometry?.deformation ?? 0) * 0.08;
    case 'wavefront':
      return rc.phase + motion.transient * 0.34 + motion.bass * 0.16
        + frame.subPulse * 0.12 + frame.clickPulse * 0.08;
    case 'wind-tunnel':
      return rc.phase + motion.mid * 0.24 + motion.high * 0.18
        + motion.air * 0.12 + motion.centroid * 0.10;
    case 'star-stream':
      return rc.phase + motion.high * 0.26 + motion.air * 0.20
        + motion.flux * 0.16 + frame.subEnergy * 0.08;
    case 'double-pendulum':
      return rc.phase + motion.flux * 0.26 + motion.transient * 0.18
        + motion.centroid * 0.12 + (geometry?.reconfiguration ?? 0) * 0.08;
    case 'pendulum-wave':
      return rc.phase + motion.low * 0.22 + motion.mid * 0.16
        + motion.movement * 0.14 + frame.subEnergy * 0.08;
  }
}
