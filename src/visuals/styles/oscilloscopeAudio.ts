import type { StyleRenderCtx } from './types';

export type OscilloscopePhaseRole =
  | 'maurer-rose'
  | 'lorenz'
  | 'fourier'
  | 'z-mod'
  | 'ecg'
  | 'rossler'
  | 'butterfly'
  | 'torus-knot';

/** Phase routing follows each instrument's mathematical or signal behaviour. */
export function resolveOscilloscopePhase(rc: StyleRenderCtx, role: OscilloscopePhaseRole): number {
  const { motion, frame, geometry } = rc;
  switch (role) {
    case 'maurer-rose':
      return rc.phase + motion.mid * 0.32 + motion.high * 0.18
        + motion.centroid * 0.10 + (geometry?.layering ?? 0) * 0.08;
    case 'lorenz':
      return rc.phase + motion.low * 0.30 + motion.bass * 0.20
        + motion.movement * 0.15 + frame.subEnergy * 0.08;
    case 'fourier':
      return rc.phase + motion.mid * 0.26 + motion.high * 0.24
        + motion.air * 0.08 + frame.tonePulse * 0.10;
    case 'z-mod':
      return rc.phase + motion.stereo * 0.35 + motion.high * 0.15
        + motion.transient * 0.08 + (geometry?.deformation ?? 0) * 0.06;
    case 'ecg':
      return rc.phase + motion.transient * 0.30 + motion.bass * 0.12
        + frame.subPulse * 0.12 + (geometry?.reconfiguration ?? 0) * 0.06;
    case 'rossler':
      return rc.phase + motion.low * 0.25 + motion.mid * 0.20
        + motion.flux * 0.18 + motion.centroid * 0.10;
    case 'butterfly':
      return rc.phase + motion.high * 0.22 + motion.air * 0.18
        + motion.mid * 0.16 + frame.tonePulse * 0.08;
    case 'torus-knot':
      return rc.phase + motion.bass * 0.18 + motion.mid * 0.20
        + motion.high * 0.15 + motion.stereo * 0.12;
  }
}
