import type { StyleRenderCtx } from './types';

export type TextureAudioRole =
  | 'facets' | 'spheres' | 'dial' | 'pursuit' | 'ledger'
  | 'scales' | 'quilt' | 'spiral' | 'monolith' | 'plates';

export type TextureDrive = { deform: number; orient: number; pulse: number; detail: number };

/** Four independent controls let each material treatment react through its own construction. */
export function resolveTextureDrive(rc: StyleRenderCtx, role: TextureAudioRole): TextureDrive {
  const { motion, frame } = rc;
  switch (role) {
    case 'facets': return { deform: motion.high * .34 + motion.transient * .26, orient: motion.mid * .42 + motion.centroid * .18, pulse: frame.clickPulse, detail: motion.high * .45 + motion.air * .2 };
    case 'spheres': return { deform: motion.bass * .3 + motion.low * .2, orient: motion.air * .4 + motion.high * .3, pulse: frame.subPulse, detail: motion.air * .5 + motion.centroid * .2 };
    case 'dial': return { deform: motion.mid * .32 + motion.centroid * .28, orient: motion.mid * .45 + motion.stereo * .2, pulse: frame.tonePulse, detail: motion.high * .35 + motion.centroid * .25 };
    case 'pursuit': return { deform: motion.bass * .3 + motion.low * .24, orient: motion.low * .45 + motion.mid * .2, pulse: motion.flux, detail: motion.mid * .4 + motion.bass * .2 };
    case 'ledger': return { deform: motion.flux * .36 + motion.transient * .3, orient: motion.mid * .38 + motion.stereo * .2, pulse: frame.bytePulse, detail: motion.high * .4 + motion.flux * .2 };
    case 'scales': return { deform: motion.air * .32 + motion.high * .24, orient: motion.movement * .4 + motion.stereo * .18, pulse: frame.subPulse, detail: motion.high * .35 + motion.air * .3 };
    case 'quilt': return { deform: motion.mid * .3 + motion.centroid * .3, orient: motion.centroid * .4 + motion.stereo * .2, pulse: frame.tonePulse, detail: motion.high * .35 + motion.mid * .25 };
    case 'spiral': return { deform: motion.centroid * .36 + motion.mid * .22, orient: motion.bass * .35 + motion.stereo * .25, pulse: motion.movement, detail: motion.mid * .4 + motion.centroid * .2 };
    case 'monolith': return { deform: motion.transient * .34 + motion.high * .24, orient: motion.flux * .38 + motion.mid * .2, pulse: frame.clickPulse, detail: motion.mid * .35 + motion.flux * .25 };
    case 'plates': return { deform: motion.bass * .4 + motion.low * .24, orient: motion.mid * .3 + motion.high * .2, pulse: frame.subPulse, detail: motion.high * .35 + motion.bass * .2 };
  }
}
