import { StyleRenderCtx } from './types';

const TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;
/** p = line pitch, D = reach needed to cover the frame, t = motion */
type Grating = (g: G, p: number, D: number, t: number) => void;

const rings: Grating = (g, p, D) => {
  for (let r = p; r < D; r += p) { g.moveTo(r, 0); g.arc(0, 0, r, 0, TAU); }
};
const lines: Grating = (g, p, D) => {
  for (let x = -D; x < D; x += p) { g.moveTo(x, -D); g.lineTo(x, D); }
};
const rays: Grating = (g, p, D) => {
  const n = Math.round(1400 / p);
  for (let i = 0; i < n; i++) { g.moveTo(0, 0); g.lineTo(Math.cos((i / n) * TAU) * D, Math.sin((i / n) * TAU) * D); }
};
const spiral = (arms: number, twist: number): Grating => (g, p, D) => {
  for (let k = 0; k < arms; k++)
    for (let r = 2, first = true; r < D; r += p * 0.7, first = false) {
      const a = (k / arms) * TAU + (r / D) * twist;
      g[first ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
};
const squares: Grating = (g, p, D) => {
  for (let r = p; r < D; r += p) g.rect(-r, -r, r * 2, r * 2);
};
const waves: Grating = (g, p, D, t) => {
  for (let x = -D; x < D; x += p)
    for (let y = -D, first = true; y <= D; y += D / 40, first = false) g[first ? 'moveTo' : 'lineTo'](x + Math.sin((y / D) * 14 + t * 2) * p * 2.2, y);
};
const dots: Grating = (g, p, D) => {
  for (let y = -D, j = 0; y < D; y += p * 0.87, j++)
    for (let x = -D + (j % 2) * p * 0.5; x < D; x += p) { g.moveTo(x + p * 0.05, y); g.arc(x, y, p * 0.05, 0, TAU); }
};
const zone: Grating = (g, p, D) => {
  for (let i = 1, r = 0; r < D; i++) { r = Math.sqrt(i) * p * 4; g.moveTo(r, 0); g.arc(0, 0, r, 0, TAU); }
};

type MoireAudioRole = 'rings' | 'grid' | 'fans' | 'vortex' | 'halftone' | 'liquid' | 'boxes' | 'zone' | 'tide' | 'iris';
type MoireDrive = { speed: number; rotation: number; translation: number; pitch: number; pulse: number };

export function resolveMoireDrive(rc: StyleRenderCtx, role: MoireAudioRole): MoireDrive {
  const { motion, frame } = rc;
  switch (role) {
    case 'rings': return { speed: motion.bass * .018 + motion.stereo * .008, rotation: motion.stereo * .12, translation: motion.bass * .08, pitch: motion.bass * .18, pulse: frame.subPulse };
    case 'grid': return { speed: motion.high * .012 + motion.transient * .018, rotation: motion.high * .2, translation: motion.stereo * .04, pitch: motion.mid * .1, pulse: frame.clickPulse };
    case 'fans': return { speed: motion.air * .014 + motion.high * .012, rotation: motion.stereo * .18, translation: motion.air * .05, pitch: motion.high * .16, pulse: motion.air };
    case 'vortex': return { speed: motion.mid * .012 + motion.high * .01, rotation: motion.mid * .22, translation: motion.stereo * .035, pitch: motion.mid * .12, pulse: frame.tonePulse };
    case 'halftone': return { speed: motion.centroid * .012 + motion.high * .01, rotation: motion.centroid * .14, translation: motion.mid * .035, pitch: motion.centroid * .2, pulse: motion.flux };
    case 'liquid': return { speed: motion.movement * .016 + motion.stereo * .008, rotation: motion.stereo * .1, translation: motion.movement * .08, pitch: motion.movement * .12, pulse: frame.tonePulse };
    case 'boxes': return { speed: motion.bass * .012 + motion.low * .01, rotation: motion.mid * .12, translation: motion.low * .06, pitch: motion.bass * .16, pulse: frame.subPulse };
    case 'zone': return { speed: motion.high * .01 + motion.centroid * .014, rotation: motion.centroid * .16, translation: motion.air * .04, pitch: motion.centroid * .22, pulse: frame.clickPulse };
    case 'tide': return { speed: motion.bass * .014 + motion.transient * .01, rotation: motion.mid * .1, translation: motion.bass * .1, pitch: motion.bass * .14, pulse: frame.subPulse };
    case 'iris': return { speed: motion.stereo * .012 + motion.high * .01, rotation: motion.stereo * .2, translation: motion.mid * .04, pitch: motion.high * .12, pulse: frame.tonePulse };
  }
}

type Layer = { make: Grating; spin?: number; drift?: number; scale?: number; red?: boolean };

/** Layers alternate white and black so that each one cuts into the last */
const moire = (layers: Layer[], role: MoireAudioRole, pitch = 1) => (rc: StyleRenderCtx) => {
  const { ctx, mx, my, w, h, phase, pal } = rc;
  const drive = resolveMoireDrive(rc, role);
  const m = rc.memory(() => ({ t: 0, push: 0 }));
  if (rc.isPlaying && !rc.reducedMotion) {
    const deformation = rc.geometry?.deformation ?? 0;
    const layering = rc.geometry?.layering ?? 0;
    const reconfiguration = rc.geometry?.reconfiguration ?? 0;
    const splitting = rc.geometry?.splitting ?? 0;
    m.push = Math.max(
      m.push * Math.pow(0.88, rc.dtScale),
      drive.pulse * 0.62 + drive.pitch * 0.7 + splitting * 0.32
    );
    m.t += (0.003 + drive.speed + deformation * 0.006 + reconfiguration * 0.004) * rc.dtScale;
  }
  const t = m.t || phase * 0.1;
  const u = Math.min(w, h), D = Math.hypot(w, h) * 0.75, p = (u / 62) * pitch * (1 + drive.pitch * 0.22);
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  layers.forEach((l, i) => {
    ctx.save();
    const d = (l.drift ?? 0) * u * (1 + m.push * 0.25 + (rc.geometry?.layering ?? 0) * 0.18) + drive.translation * u * (i % 2 ? -1 : 1);
    ctx.translate(mx + w / 2 + Math.cos(t * 1.7 + i * 2) * d, my + h / 2 + Math.sin(t * 1.3 + i * 2) * d);
    ctx.rotate(t * (l.spin ?? 0) + drive.rotation * (i % 2 ? -1 : 1) + (rc.geometry?.deformation ?? 0) * (i % 2 ? 0.24 : -0.16));
    const sc = (l.scale ?? 1) * (i ? 1 + m.push * 0.015 + (rc.geometry?.splitting ?? 0) * 0.035 + drive.pitch * 0.04 : 1 + (rc.geometry?.layering ?? 0) * 0.025 - drive.pitch * 0.02);
    ctx.beginPath();
    l.make(ctx, p * sc, D, t * 4);
    ctx.strokeStyle = l.red ? pal.accent : i % 2 ? pal.bg : pal.fgHigh;
    ctx.lineWidth = l.make === dots ? p * sc * 0.55 : p * sc * 0.48;
    ctx.stroke();
    ctx.restore();
  });
  ctx.restore();
};

export const MOIRE: [string, string, string, (rc: StyleRenderCtx) => void][] = [
  ['mo_twin_rings', 'Twin Rings', 'Two ring sets orbiting through each other.', moire([{ make: rings, drift: 0.09 }, { make: rings, drift: 0.09 }], 'rings')],
  ['mo_cross_grid', 'Shear Grid', 'Line screens sliding through shallow angles.', moire([{ make: lines, spin: 0.12 }, { make: lines, spin: -0.1, scale: 1.07 }, { make: lines, spin: 0.55, scale: 2.4, red: true }], 'grid')],
  ['mo_fans', 'Ray Storm', 'Two radial fans beating against each other.', moire([{ make: rays, drift: 0.08 }, { make: rays, drift: 0.08, spin: 0.15 }], 'fans')],
  ['mo_vortex', 'Counter Spiral', 'Opposed spirals churning into petals.', moire([{ make: spiral(36, 5), spin: 0.3 }, { make: spiral(36, -5), spin: -0.3 }], 'vortex')],
  ['mo_halftone', 'Screen Clash', 'Halftone screens making giant rosettes.', moire([{ make: dots, spin: 0.08 }, { make: dots, spin: -0.09, scale: 1.05 }], 'halftone', 1.5)],
  ['mo_liquid', 'Liquid Silk', 'Rippled lines over straight ones, like watered silk.', moire([{ make: waves }, { make: lines, spin: 0.09, drift: 0.03 }], 'liquid')],
  ['mo_box_orbit', 'Box Orbit', 'Square tunnels cut by circles.', moire([{ make: squares, spin: 0.2 }, { make: rings, drift: 0.14 }], 'boxes')],
  ['mo_zone_plate', 'Zone Lens', 'Zone plates throwing phantom rings.', moire([{ make: zone, drift: 0.12 }, { make: zone, drift: 0.12 }, { make: zone, drift: 0.2, red: true, scale: 1.6 }], 'zone')],
  ['mo_red_tide', 'Red Undertow', 'Red rings surfacing through rippled bars.', moire([{ make: rings, red: true, drift: 0.05 }, { make: waves, spin: 0.14 }, { make: rings, drift: 0.16, scale: 1.9 }], 'tide')],
  ['mo_iris', 'Iris Engine', 'Spiral, rays and rings meshing like gears.', moire([{ make: rings }, { make: rays, spin: 0.1, drift: 0.04 }, { make: spiral(24, 3), spin: -0.25, red: true }], 'iris')],
];
