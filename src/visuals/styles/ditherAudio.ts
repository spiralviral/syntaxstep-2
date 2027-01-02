import type { StyleRenderCtx } from './types';

export type DitherAudioRole =
  | 'atkinson' | 'torus' | 'bayer' | 'blue-noise' | 'hilbert'
  | 'fm-vortex' | 'rosette' | 'burin' | 'mezzotint' | 'morph-mask';

/** Signal routing follows each print process rather than a shared FFT brightness recipe. */
export function resolveDitherPhase(rc: StyleRenderCtx, role: DitherAudioRole): number {
  const { motion, frame, geometry } = rc;
  switch (role) {
    case 'atkinson':
      return rc.phase + motion.transient * 0.24 + motion.mid * 0.18
        + motion.low * 0.12 + frame.clickPulse * 0.1;
    case 'torus':
      return rc.phase + motion.bass * 0.24 + motion.stereo * 0.18
        + motion.movement * 0.12 + frame.subPulse * 0.08;
    case 'bayer':
      return rc.phase + motion.high * 0.26 + motion.centroid * 0.18
        + motion.mid * 0.12 + frame.tonePulse * 0.08;
    case 'blue-noise':
      return rc.phase + motion.air * 0.24 + motion.flux * 0.18
        + motion.stereo * 0.12 + frame.noisePulse * 0.08;
    case 'hilbert':
      return rc.phase + motion.flux * 0.24 + motion.high * 0.18
        + motion.transient * 0.12 + frame.bytePulse * 0.08;
    case 'fm-vortex':
      return rc.phase + motion.high * 0.22 + motion.bass * 0.16
        + motion.centroid * 0.14 + frame.subEnergy * 0.1;
    case 'rosette':
      return rc.phase + motion.mid * 0.22 + motion.high * 0.18
        + motion.centroid * 0.14 + frame.tonePulse * 0.08;
    case 'burin':
      return rc.phase + motion.mid * 0.24 + motion.low * 0.16
        + motion.movement * 0.12 + (geometry?.layering ?? 0) * 0.08;
    case 'mezzotint':
      return rc.phase + motion.flux * 0.22 + motion.bass * 0.16
        + motion.centroid * 0.12 + frame.noisePulse * 0.08;
    case 'morph-mask':
      return rc.phase + motion.high * 0.24 + motion.stereo * 0.16
        + motion.mid * 0.12 + frame.tonePulse * 0.1;
  }
}
