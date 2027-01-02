import type { StyleRenderCtx } from './types';

export type DepthAudioRole =
  | 'contour' | 'hatch' | 'slices' | 'columns' | 'anaglyph'
  | 'focus' | 'shadow' | 'displacement' | 'stipple' | 'refract';

export type DepthDrive = { deformation: number; orientation: number; pulse: number; depth: number; detail: number };

/** Each depth instrument exposes a different measurable response: relief, normals, parallax, focus or refraction. */
export function resolveDepthDrive(rc: StyleRenderCtx, role: DepthAudioRole): DepthDrive {
  const { motion, frame } = rc;
  switch (role) {
    case 'contour': return { deformation: motion.low * .34 + motion.bass * .3, orientation: motion.movement * .2, pulse: frame.subPulse, depth: motion.bass * .5, detail: motion.low * .35 };
    case 'hatch': return { deformation: motion.high * .2 + motion.centroid * .22, orientation: motion.high * .38 + motion.air * .25, pulse: frame.clickPulse, depth: motion.mid * .2, detail: motion.high * .45 };
    case 'slices': return { deformation: motion.flux * .3 + motion.transient * .28, orientation: motion.movement * .18, pulse: frame.bytePulse, depth: motion.low * .2, detail: motion.flux * .42 };
    case 'columns': return { deformation: motion.bass * .3 + motion.low * .28, orientation: motion.stereo * .12, pulse: frame.subPulse, depth: motion.bass * .55, detail: motion.low * .24 };
    case 'anaglyph': return { deformation: motion.stereo * .42 + motion.phase * .12, orientation: motion.stereo * .36, pulse: frame.phaseCorrelation, depth: motion.stereo * .25, detail: motion.high * .15 };
    case 'focus': return { deformation: motion.high * .28 + motion.air * .24, orientation: motion.centroid * .18, pulse: frame.tonePulse, depth: motion.centroid * .3, detail: motion.high * .38 };
    case 'shadow': return { deformation: motion.low * .2 + motion.mid * .18, orientation: motion.mid * .32 + motion.centroid * .2, pulse: frame.subPulse, depth: motion.low * .24, detail: motion.centroid * .2 };
    case 'displacement': return { deformation: motion.mid * .34 + motion.stereo * .24, orientation: motion.stereo * .28 + motion.movement * .18, pulse: frame.tonePulse, depth: motion.mid * .22, detail: motion.mid * .4 };
    case 'stipple': return { deformation: motion.air * .24 + motion.high * .2, orientation: motion.air * .16, pulse: frame.clickPulse, depth: motion.high * .18, detail: motion.air * .45 + motion.high * .25 };
    case 'refract': return { deformation: motion.centroid * .34 + motion.high * .24, orientation: motion.stereo * .2, pulse: frame.tonePulse, depth: motion.centroid * .28, detail: motion.high * .36 + motion.centroid * .2 };
  }
}

export function depthAudioWarp(role: DepthAudioRole, drive: DepthDrive, x: number, y: number, t: number): number {
  switch (role) {
    case 'contour': return Math.cos(Math.hypot(x, y) * 20 + t * 2) * drive.depth * .1;
    case 'hatch': return Math.sin(x * 22 + y * 15 + drive.orientation * 4) * drive.detail * .06;
    case 'slices': return Math.sin(y * 40 + t * 4) * drive.detail * .05;
    case 'columns': return Math.sin(x * 15) * Math.cos(y * 15) * drive.depth * .09;
    case 'anaglyph': return Math.sin(x * 12 + drive.orientation * 3) * drive.deformation * .07;
    case 'focus': return Math.exp(-(x * x + y * y) * 4) * drive.depth * .08;
    case 'shadow': return Math.sin(x * 5 + y * 7) * drive.orientation * .05;
    case 'displacement': return Math.sin(x * 18 + y * 13) * drive.deformation * .1;
    case 'stipple': return Math.sin(x * 60 + y * 45) * drive.detail * .035;
    case 'refract': return Math.cos(x * 12) * Math.sin(y * 12) * drive.deformation * .08;
  }
}
