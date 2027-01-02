import type { StyleRenderCtx } from './types';

export type MaterialProcessRole =
  | 'drip' | 'crackle' | 'shibori' | 'scratch' | 'stitch' | 'cut-grid'
  | 'scrawl' | 'string-loom' | 'plumage' | 'louvre' | 'growth-rings'
  | 'tall-grass' | 'quarry' | 'velvet';

export interface MaterialDrive {
  growth: number;
  kick: number;
  snare: number;
  hat: number;
  pulseSpeed: number;
  pulseWidth: number;
  eventThreshold: number;
}

/** Process forces are deliberately distinct: viscosity, fracture, weave and wind do not share an EQ recipe. */
export function resolveMaterialDrive(rc: StyleRenderCtx, role: MaterialProcessRole): MaterialDrive {
  const { motion, frame, geometry } = rc;
  switch (role) {
    case 'drip':
      return { growth: motion.bass * 0.42 + motion.low * 0.34 + motion.movement * 0.16,
        kick: 0.35 + frame.subPulse * 0.65, snare: motion.low * 0.7, hat: motion.high * 0.2,
        pulseSpeed: motion.bass * 0.7, pulseWidth: motion.low * 0.65, eventThreshold: 0.72 };
    case 'crackle':
      return { growth: motion.flux * 0.42 + motion.transient * 0.38 + motion.high * 0.18,
        kick: 0.2 + motion.transient * 0.8, snare: 0.4 + frame.clickPulse * 0.6, hat: motion.high * 0.7,
        pulseSpeed: motion.flux * 0.8, pulseWidth: motion.high * 0.7, eventThreshold: 0.48 };
    case 'shibori':
      return { growth: motion.bass * 0.3 + motion.stereo * 0.24 + motion.centroid * 0.2,
        kick: motion.bass * 0.8, snare: motion.stereo * 0.7, hat: motion.high * 0.25,
        pulseSpeed: motion.stereo * 0.5, pulseWidth: motion.bass * 0.7, eventThreshold: 0.64 };
    case 'scratch':
      return { growth: motion.high * 0.32 + motion.transient * 0.38 + motion.flux * 0.22,
        kick: motion.transient * 0.8, snare: 0.35 + frame.clickPulse * 0.65, hat: motion.high * 0.8,
        pulseSpeed: motion.high * 0.7, pulseWidth: motion.transient * 0.65, eventThreshold: 0.46 };
    case 'stitch':
      return { growth: motion.mid * 0.36 + motion.low * 0.22 + frame.tonePulse * 0.2,
        kick: motion.mid * 0.65, snare: motion.transient * 0.5, hat: 0.25 + motion.high * 0.45,
        pulseSpeed: motion.mid * 0.45, pulseWidth: motion.low * 0.5, eventThreshold: 0.68 };
    case 'cut-grid':
      return { growth: motion.transient * 0.36 + motion.bass * 0.2 + motion.flux * 0.3
          + (geometry?.reconfiguration ?? 0) * 0.14,
        kick: 0.3 + frame.subPulse * 0.7, snare: 0.3 + frame.clickPulse * 0.7, hat: motion.high * 0.35,
        pulseSpeed: motion.flux * 0.65, pulseWidth: motion.transient * 0.7, eventThreshold: 0.5 };
    case 'scrawl':
      return { growth: motion.mid * 0.32 + motion.movement * 0.3 + motion.flux * 0.2,
        kick: motion.mid * 0.55, snare: motion.transient * 0.75, hat: motion.high * 0.5,
        pulseSpeed: motion.movement * 0.7, pulseWidth: motion.mid * 0.6, eventThreshold: 0.58 };
    case 'string-loom':
      return { growth: motion.stereo * 0.32 + motion.high * 0.24 + motion.transient * 0.2,
        kick: motion.stereo * 0.6, snare: motion.high * 0.6, hat: 0.25 + motion.transient * 0.5,
        pulseSpeed: motion.stereo * 0.75, pulseWidth: motion.high * 0.6, eventThreshold: 0.54 };
    case 'plumage':
      return { growth: motion.air * 0.36 + motion.high * 0.28 + motion.movement * 0.2,
        kick: motion.air * 0.65, snare: motion.high * 0.55, hat: 0.3 + motion.air * 0.5,
        pulseSpeed: motion.air * 0.75, pulseWidth: motion.high * 0.5, eventThreshold: 0.5 };
    case 'louvre':
      return { growth: motion.mid * 0.34 + motion.stereo * 0.28 + motion.movement * 0.18,
        kick: motion.mid * 0.55, snare: motion.stereo * 0.6, hat: motion.high * 0.35,
        pulseSpeed: motion.mid * 0.65, pulseWidth: motion.stereo * 0.6, eventThreshold: 0.56 };
    case 'growth-rings':
      return { growth: motion.low * 0.34 + motion.bass * 0.32 + frame.subPulse * 0.18,
        kick: 0.25 + frame.subPulse * 0.75, snare: motion.low * 0.55, hat: motion.high * 0.2,
        pulseSpeed: motion.bass * 0.8, pulseWidth: motion.low * 0.75, eventThreshold: 0.7 };
    case 'tall-grass':
      return { growth: motion.air * 0.32 + motion.movement * 0.38 + motion.high * 0.18,
        kick: motion.movement * 0.45, snare: motion.air * 0.55, hat: 0.3 + motion.high * 0.45,
        pulseSpeed: motion.movement * 0.8, pulseWidth: motion.air * 0.65, eventThreshold: 0.44 };
    case 'quarry':
      return { growth: motion.bass * 0.38 + motion.low * 0.32 + (geometry?.deformation ?? 0) * 0.16,
        kick: 0.3 + frame.subPulse * 0.7, snare: motion.low * 0.55, hat: motion.high * 0.15,
        pulseSpeed: motion.bass * 0.75, pulseWidth: motion.low * 0.7, eventThreshold: 0.66 };
    case 'velvet':
      return { growth: motion.bass * 0.3 + motion.low * 0.24 + motion.movement * 0.26,
        kick: motion.bass * 0.7, snare: motion.low * 0.6, hat: motion.air * 0.25,
        pulseSpeed: motion.low * 0.6, pulseWidth: motion.bass * 0.8, eventThreshold: 0.52 };
  }
}
