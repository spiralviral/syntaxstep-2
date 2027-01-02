import type { StyleRenderCtx } from './types';

export type SyntaxAudioRole =
  | 'lsystem' | 'ast' | 'railroad' | 'braid' | 'turing'
  | 'markov' | 'langton' | 'petri' | 'cellular' | 'sorting';

/** Each formal system listens through a different computational control surface. */
export function resolveSyntaxPhase(rc: StyleRenderCtx, role: SyntaxAudioRole): number {
  const { motion, frame, geometry } = rc;
  switch (role) {
    case 'lsystem':
      return rc.phase + motion.low * 0.22 + motion.mid * 0.16
        + motion.movement * 0.12 + (geometry?.branching ?? 0) * 0.1;
    case 'ast':
      return rc.phase + motion.transient * 0.22 + motion.mid * 0.16
        + motion.stereo * 0.12 + (geometry?.reconfiguration ?? 0) * 0.08;
    case 'railroad':
      return rc.phase + motion.high * 0.22 + motion.flux * 0.16
        + motion.air * 0.12 + frame.bytePulse * 0.08;
    case 'braid':
      return rc.phase + motion.stereo * 0.2 + motion.high * 0.16
        + motion.transient * 0.12 + frame.clickPulse * 0.1;
    case 'turing':
      return rc.phase + motion.flux * 0.22 + motion.low * 0.16
        + motion.mid * 0.12 + frame.bytePulse * 0.1;
    case 'markov':
      return rc.phase + motion.mid * 0.22 + motion.centroid * 0.16
        + motion.flux * 0.12 + frame.tonePulse * 0.08;
    case 'langton':
      return rc.phase + motion.low * 0.2 + motion.bass * 0.16
        + motion.transient * 0.12 + frame.subPulse * 0.1;
    case 'petri':
      return rc.phase + motion.transient * 0.22 + motion.bass * 0.14
        + motion.movement * 0.12 + frame.clickPulse * 0.1;
    case 'cellular':
      return rc.phase + motion.high * 0.18 + motion.mid * 0.16
        + motion.flux * 0.14 + frame.bytePulse * 0.1;
    case 'sorting':
      return rc.phase + motion.flux * 0.22 + motion.high * 0.16
        + motion.movement * 0.12 + frame.clickPulse * 0.08;
  }
}
