import type { StyleRenderCtx } from './types';

export type ArcProcessRole =
  | 'growth' | 'venation' | 'frost' | 'maze' | 'circuit'
  | 'reaction' | 'attractor' | 'fracture' | 'packing' | 'ribbons';

export interface ArcProcessDrive {
  advance: number;
  branch: number;
  field: number;
  event: number;
  morphology: number;
  signal: number;
}

/** Different growth systems are controlled by different physical/acoustic causes. */
export function resolveArcProcessDrive(rc: StyleRenderCtx, role: ArcProcessRole): ArcProcessDrive {
  const { motion, frame, geometry, beat } = rc;
  switch (role) {
    case 'growth':
      return { advance: motion.low * .42 + motion.bass * .3 + (geometry?.growth ?? 0) * .28,
        branch: motion.bass * .4 + motion.low * .3 + (geometry?.branching ?? 0) * .3,
        field: motion.movement * .55 + motion.mid * .25, event: frame.subPulse,
        morphology: motion.low * .6 + motion.bass * .4, signal: motion.low };
    case 'venation':
      return { advance: motion.mid * .38 + motion.stereo * .34 + motion.movement * .28,
        branch: motion.mid * .45 + motion.high * .2 + (geometry?.branching ?? 0) * .35,
        field: motion.stereo * .6 + motion.movement * .4, event: frame.tonePulse,
        morphology: motion.stereo * .65 + motion.mid * .35, signal: motion.mid };
    case 'frost':
      return { advance: motion.high * .4 + motion.air * .35 + motion.transient * .25,
        branch: motion.high * .55 + motion.air * .25 + motion.transient * .2,
        field: motion.air * .65 + motion.high * .35, event: frame.clickPulse,
        morphology: motion.high * .7 + motion.air * .3, signal: motion.high };
    case 'maze':
      return { advance: motion.transient * .42 + motion.mid * .28 + beat.build * .3,
        branch: motion.mid * .45 + motion.transient * .35 + beat.build * .2,
        field: motion.movement * .45 + motion.mid * .35, event: beat.newBeat ? 1 : 0,
        morphology: motion.transient * .6 + motion.mid * .4, signal: motion.transient };
    case 'circuit':
      return { advance: motion.flux * .4 + motion.high * .35 + motion.stereo * .25,
        branch: motion.flux * .5 + motion.high * .3 + motion.stereo * .2,
        field: motion.stereo * .6 + motion.flux * .4, event: frame.bytePulse,
        morphology: motion.flux * .7 + motion.high * .3, signal: motion.flux };
    case 'reaction':
      return { advance: motion.low * .3 + motion.mid * .38 + motion.centroid * .32,
        branch: motion.mid * .45 + motion.centroid * .35 + motion.low * .2,
        field: motion.centroid * .65 + motion.mid * .35, event: frame.tonePulse,
        morphology: motion.mid * .55 + motion.centroid * .45, signal: motion.centroid };
    case 'attractor':
      return { advance: motion.bass * .35 + motion.high * .3 + motion.stereo * .35,
        branch: motion.high * .35 + motion.stereo * .4 + motion.transient * .25,
        field: motion.stereo * .6 + motion.high * .4, event: frame.subPulse,
        morphology: motion.stereo * .55 + motion.bass * .45, signal: motion.bass };
    case 'fracture':
      return { advance: motion.bass * .42 + motion.low * .33 + motion.transient * .25,
        branch: motion.transient * .5 + motion.bass * .3 + motion.low * .2,
        field: motion.low * .55 + motion.bass * .45, event: frame.subPulse,
        morphology: motion.bass * .65 + motion.transient * .35, signal: motion.bass };
    case 'packing':
      return { advance: motion.high * .34 + motion.centroid * .36 + motion.flux * .3,
        branch: motion.centroid * .5 + motion.high * .25 + motion.flux * .25,
        field: motion.centroid * .65 + motion.flux * .35, event: frame.clickPulse,
        morphology: motion.centroid * .6 + motion.high * .4, signal: motion.centroid };
    case 'ribbons':
      return { advance: motion.movement * .42 + motion.stereo * .34 + motion.mid * .24,
        branch: motion.stereo * .45 + motion.movement * .35 + motion.mid * .2,
        field: motion.movement * .55 + motion.stereo * .45, event: frame.tonePulse,
        morphology: motion.stereo * .55 + motion.movement * .45, signal: motion.movement };
  }
}
