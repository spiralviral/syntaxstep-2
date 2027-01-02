import { StyleRenderCtx, hash2 } from './types';
import type { AudioMotion } from '../audioMotion';

const TAU = Math.PI * 2;
export type Hit = { x: number; y: number; age: number };
export type Env = { w: number; h: number; u: number; t: number; hits: Hit[]; drive: number; bass: number; motion: AudioMotion; memory?: <T>(key: string, init: () => T) => T };
export type Variant = {
  /** Surface height 0..~1.4 at a point */
  z: (x: number, y: number, e: Env) => number;
  /** Which way a raised pin leans, per unit height, in pin spacings */
  lean?: (x: number, y: number, e: Env) => [number, number];
  /** Preset-specific spectral deformation; no universal pin-field overlay. */
  audioHeight?: (x: number, y: number, e: Env) => number;
  audioLean?: (x: number, y: number, e: Env) => [number, number];
  head: 'dot' | 'square' | 'ring' | 'dash' | 'hair' | 'cross';
  gap?: number;
  overlay?: (rc: StyleRenderCtx, env: Env) => void;
  /** Preset-specific simulation clock and edge-triggered excitation. */
  clock?: (env: Env) => number;
  trigger?: (rc: StyleRenderCtx) => boolean;
};

const bell = (q: number) => Math.exp(-q * q);
/** Sum of expanding rings from recent kicks */
const ripples = (x: number, y: number, e: Env, speed = 0.022, width = 0.07) =>
  e.hits.reduce((z, p) => z + bell((Math.hypot(x - p.x, y - p.y) - p.age * e.u * speed) / (e.u * width)) * Math.exp(-p.age / 55), 0);
const domes = (x: number, y: number, e: Env, size = 0.18) =>
  e.hits.reduce((z, p) => z + bell(Math.hypot(x - p.x, y - p.y) / (e.u * size)) * Math.exp(-p.age / 40) * Math.min(1, p.age / 4), 0);
const polar = (x: number, y: number, e: Env) => {
  const dx = x - e.w / 2, dy = y - e.h / 2;
  return [Math.hypot(dx, dy) / e.u, Math.atan2(dy, dx)];
};

export const pinStyle = (v: Variant) => (rc: StyleRenderCtx) => {
  const { ctx, mx, my, w, h, beat, pal, complexity } = rc;
  const motion = rc.motion;
  const m = rc.memory(() => ({ hits: [] as Hit[], n: 0, t: 0, seed: rc.seedOffset, wasTrigger: false, extra: {} as Record<string, unknown> }));
  const u = Math.min(w, h);
  const drive = Math.max(0, Math.min(1, motion.energy * 0.34 + motion.movement * 0.30 + motion.flux * 0.22 + motion.transient * 0.14));
  const e: Env = { w, h, u, t: m.t, hits: m.hits, drive, bass: motion.bass, motion, memory: <T>(key: string, init: () => T): T => (m.extra[key] ??= init()) as T };
  const trigger = v.trigger?.(rc) ?? (beat.kick || beat.snare);
  if (trigger && !m.wasTrigger) {
    const i = m.n++;
    m.hits.push({ x: w * (0.12 + 0.76 * hash2(i, 1, m.seed)), y: h * (0.12 + 0.76 * hash2(i, 2, m.seed)), age: 0 });
    if (m.hits.length > 6) m.hits.shift();
  }
  m.wasTrigger = trigger;
  m.t += (v.clock?.(e) ?? (0.008 + motion.energy * 0.014 + motion.movement * 0.021 + motion.flux * 0.018)) * rc.dtScale;
  e.t = m.t;
  for (const p of m.hits) p.age += rc.dtScale;
  const step = (u / (48 + complexity * 26)) * (v.gap ?? 1);
  const white = new Path2D(), red = new Path2D(), shafts = new Path2D();
  // The base relief remains authored by this preset. Only its own response
  // callback may deform it, so unrelated pin designs do not share one motion.
  const heightAt = (px: number, py: number): number =>
    Math.max(0, Math.min(1.4, v.z(px, py, e) + (v.audioHeight?.(px, py, e) ?? 0)));
  for (let row = 0, y = step / 2; y < h; y += step * 0.866, row++)
    for (let x = row % 2 ? step : step / 2; x < w; x += step) {
      const z = heightAt(x, y);
      const slopeX = heightAt(x + step, y) - z, slopeY = heightAt(x, y + step) - z;
      const lit = Math.max(0.1, Math.min(1, 0.22 + z * 0.3 + (slopeX + slopeY) * 1.8));
      const [baseLx, baseLy] = v.lean?.(x, y, e) ?? [-0.9, -1.3];
      const [audioLx, audioLy] = v.audioLean?.(x, y, e) ?? [0, 0];
      const lx = baseLx + audioLx;
      const ly = baseLy + audioLy;
      const bx = mx + x, by = my + y, tx = bx + lx * z * step, ty = by + ly * z * step;
      const path = z > 0.92 ? red : white;
      const r = step * 0.55 * lit;
      if (v.head === 'hair') {
        path.moveTo(bx, by);
        path.lineTo(tx + lit * step * 0.4, ty + lit * step * 0.4);
        continue;
      }
      if (z > 0.1) { shafts.moveTo(bx, by); shafts.lineTo(tx, ty); }
      if (v.head === 'square') path.rect(tx - r, ty - r, r * 2, r * 2);
      else if (v.head === 'dash' || v.head === 'cross') {
        const a = Math.atan2(slopeY, slopeX) + Math.PI / 2;
        const dx = Math.cos(a) * r * 1.7, dy = Math.sin(a) * r * 1.7;
        path.moveTo(tx - dx, ty - dy);
        path.lineTo(tx + dx, ty + dy);
        if (v.head === 'cross' && z > 0.3) { path.moveTo(tx + dy, ty - dx); path.lineTo(tx - dy, ty + dx); }
      } else {
        path.moveTo(tx + r, ty);
        path.arc(tx, ty, r, 0, TAU);
      }
    }
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  ctx.lineWidth = Math.max(0.6, step * 0.09);
  ctx.strokeStyle = pal.fg;
  ctx.stroke(shafts);
  const stroked = v.head === 'ring' || v.head === 'dash' || v.head === 'cross' || v.head === 'hair';
  ctx.lineWidth = Math.max(0.7, step * (v.head === 'hair' ? 0.14 : 0.2));
  for (const [path, colour] of [[white, pal.fgHigh], [red, pal.accent]] as const) {
    ctx.fillStyle = ctx.strokeStyle = colour;
    if (stroked) ctx.stroke(path);
    else ctx.fill(path);
  }
  ctx.restore();
  v.overlay?.(rc, e);
};

const VARIANTS: [string, string, string, Variant][] = [
  ['pin_vortex', 'Pin Vortex', 'Spiral arms of pins that lean into the spin.', {
    audioHeight: (x, y, e) => { const [r, a] = polar(x, y, e); return Math.sin(a * 3 + e.motion.low * 5 + e.t * 0.4) * e.motion.bass * r * 0.42; },
    audioLean: (x, y, e) => { const [, a] = polar(x, y, e); return [-Math.sin(a) * e.motion.low * 1.1, Math.cos(a) * e.motion.low * 1.1]; },
    clock: (e) => 0.005 + e.motion.low * 0.026 + e.motion.stereo * 0.008,
    trigger: (rc) => rc.motion.low > 0.76 || rc.motion.stereo > 0.78, 
    head: 'dot',
    z: (x, y, e) => { const [r, a] = polar(x, y, e); return (0.5 + 0.5 * Math.sin(a * 4 + r * 16 - e.t * 4)) ** 2 * 0.8 + ripples(x, y, e); },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [-Math.sin(a) * 2, Math.cos(a) * 2]; },
  }],
  ['pin_tide', 'Pin Tide', 'A heavy sea of pins swelling with the bass.', {
    audioHeight: (x, y, e) => Math.sin(y / e.u * 8 - e.motion.bass * 5) * e.motion.bass * 0.42,
    clock: (e) => 0.004 + e.motion.bass * 0.034 + e.motion.low * 0.012,
    trigger: (rc) => rc.beat.kick || rc.frame.subPulse > 0.72,
    head: 'dot',
    z: (x, y, e) => (0.5 + 0.5 * Math.sin((y / e.u) * 14 + Math.sin((x / e.u) * 5 + e.t) * 2 - e.t * 3)) ** 3 * (0.5 + e.bass * 0.9) + domes(x, y, e),
  }],
  ['pin_studs', 'Pin Studs', 'Square studs punched up by expanding rings.', {
    audioHeight: (x, y, e) => ripples(x, y, e, 0.008 + e.motion.high * 0.035, 0.035) * (0.25 + e.motion.high * 0.85),
    clock: (e) => 0.004 + e.motion.high * 0.014 + e.motion.transient * 0.026,
    trigger: (rc) => rc.beat.snare || rc.frame.clickPulse > 0.66,
    head: 'square', gap: 1.15,
    z: (x, y, e) => ripples(x, y, e) + 0.18 + 0.2 * Math.sin((x / e.u) * 7 + e.t) * Math.sin((y / e.u) * 7 - e.t),
  }],
  ['pin_fur', 'Pin Exodus', 'Pins break loose under spectral pressure, swarm and reform around a moving figure.', {
    audioHeight: (x, y, e) => Math.sin(x / e.u * 37 + y / e.u * 19 + e.motion.flux * 12) * e.motion.flux * 0.7,
    audioLean: (x, y, e) => [Math.sin(y / e.u * 24 + e.motion.high * 9) * e.motion.high * 1.8, Math.cos(x / e.u * 21 + e.motion.mid * 8) * e.motion.mid * 1.6],
    clock: (e) => 0.004 + e.motion.flux * 0.03 + e.motion.movement * 0.012,
    trigger: (rc) => rc.motion.flux > 0.68 || rc.motion.transient > 0.72,
    head: 'hair', gap: 0.85,
    z: (x, y, e) => 0.6 + 0.3 * Math.sin((x + y) / e.u * 6 - e.t * 2) + domes(x, y, e, 0.3) * 0.5,
    lean: (x, y, e) => {
      const p = e.hits[e.hits.length - 1] ?? { x: e.w / 2, y: e.h / 2 };
      const a = Math.atan2(p.y - y, p.x - x) + Math.sin(e.t + (x - y) / e.u * 4) * 0.8;
      return [Math.cos(a) * 1.8, Math.sin(a) * 1.8];
    },
  }],
  ['pin_craters', 'Pin Craters', 'Hollow ring pins cratered by every drum.', {
    audioHeight: (x, y, e) => -domes(x, y, e, 0.12 + e.motion.low * 0.16) * e.motion.bass * 0.85 + ripples(x, y, e, 0.018, 0.025) * e.motion.high * 0.5 - (0.08 + e.motion.low * 0.08) * e.motion.bass * (0.5 + 0.5 * Math.cos(x / e.u * 13 + Math.sin(y / e.u * 9) * 2)),
    clock: (e) => 0.004 + e.motion.bass * 0.022 + e.motion.transient * 0.014,
    trigger: (rc) => rc.beat.kick || rc.frame.subPulse > 0.68,
    head: 'ring', gap: 1.3,
    z: (x, y, e) => 0.45 - domes(x, y, e, 0.14) * 0.6 + ripples(x, y, e, 0.012, 0.035) * 1.2,
  }],
  ['pin_mandala', 'Pin Mandala', 'Six-fold relief that reshapes with changing spectral pressure.', {
    audioHeight: (x, y, e) => { const [r, a] = polar(x, y, e); return bell((r - 0.28 - e.motion.mid * 0.11 * Math.sin(a * 6 + e.motion.phase * 2)) / 0.035) * e.motion.mid * 0.8; },
    clock: (e) => 0.004 + e.motion.mid * 0.026 + e.motion.centroid * 0.008,
    trigger: (rc) => rc.frame.tonePulse > 0.72 || rc.motion.mid > 0.82,
    head: 'dot',
    z: (x, y, e) => { const [r, a] = polar(x, y, e); return bell((r - 0.28 - 0.08 * Math.cos(a * 6 + e.t)) / 0.06) + (0.5 + 0.5 * Math.sin(r * 34 - e.t * 5)) * (0.5 + 0.5 * Math.cos(a * 12)) * 0.6 + e.drive * bell(r / 0.12); },
  }],
  ['pin_eye', 'Pin Eye', 'A giant eye in relief that looks about and blinks.', {
    audioHeight: (x, y, e) => { const dx = (x - e.w / 2) / e.u, dy = (y - e.h / 2) / e.u; return bell(Math.hypot(dx - e.motion.high * 0.08, dy) / 0.045) * e.motion.high * 0.85; },
    clock: (e) => 0.003 + e.motion.high * 0.022 + e.motion.air * 0.012,
    trigger: (rc) => rc.motion.high > 0.82 || rc.motion.transient > 0.78,
    head: 'dot',
    z: (x, y, e) => {
      const dx = (x - e.w / 2) / (e.u * 0.46), dy = (y - e.h / 2) / (e.u * 0.46);
      const open = Math.max(0.08, 0.62 - e.motion.high * 0.38 - e.motion.transient * 0.14);
      const lid = open * (1 - dx * dx), rim = bell((Math.abs(dy) - Math.max(0, lid)) * 14) * (Math.abs(dx) < 1 ? 1 : 0);
      const iris = Math.hypot(dx - Math.sin(e.t * 0.7) * 0.22, dy);
      const ball = Math.abs(dy) < lid ? bell((iris - 0.3) * 8) + (iris < 0.14 ? 1.2 : 0.25) : 0;
      return rim * 0.85 + ball + ripples(x, y, e) * 0.4;
    },
  }],
  ['pin_hatch', 'Pin Cast', 'A tumbling 3D knot pushes through the board.', {
    audioHeight: (x, y, e) => { const [r, a] = polar(x, y, e); return Math.sin(a * 9 + e.motion.low * 7 + e.motion.stereo * 8) * (e.motion.mid * 0.35 + e.motion.stereo * 0.12) + Math.cos(r * 55 - e.motion.high * 12 - e.motion.phase * 8) * (e.motion.high * 0.3 + e.motion.phase * 0.08); },
    clock: (e) => 0.004 + e.motion.stereo * 0.024 + e.motion.high * 0.008,
    trigger: (rc) => Math.abs(rc.frame.phaseCorrelation) < 0.18 && rc.motion.stereo > 0.58,
    head: 'dash',
    z: (x, y, e) => 0.45 + 0.4 * Math.sin((x / e.u) * 6 + Math.sin((y / e.u) * 4 + e.t + e.motion.stereo * 2) * 2) + domes(x, y, e, 0.22) * 0.8,
  }],
  ['pin_cross', 'Pin Stitch', 'Raised areas turn into crossed stitches.', {
    audioHeight: (x, y, e) => Math.sin(x / e.u * 55 + e.motion.high * 18) * Math.sin(y / e.u * 55 - e.motion.high * 18) * e.motion.high * 0.55,
    clock: (e) => 0.004 + e.motion.high * 0.016 + e.motion.transient * 0.014,
    trigger: (rc) => rc.beat.hat || rc.frame.clickPulse > 0.74,
    head: 'cross', gap: 1.25,
    z: (x, y, e) => { const [r] = polar(x, y, e); return Math.abs(Math.sin((x / e.u) * 9 + e.t) * Math.sin((y / e.u) * 9)) * (0.4 + e.bass * 0.5) + ripples(x, y, e) + bell((r - 0.33) / 0.05) * 0.5; },
  }],
  ['pin_tower', 'Pin Towers', 'Tall blocks of pins that rise and fall with low-frequency pressure.', {
    audioHeight: (x, y, e) => { const i = Math.floor(x / (e.u / 7)), j = Math.floor(y / (e.u / 7)); return hash2(i, j, 818) * e.motion.bass * 0.9; },
    audioLean: (x, y, e) => [0, -e.motion.bass * 2.4],
    clock: (e) => 0.004 + e.motion.bass * 0.03 + e.motion.low * 0.012,
    trigger: (rc) => rc.beat.kick || rc.motion.bass > 0.84,
    head: 'square', gap: 1.4,
    z: (x, y, e) => { const i = Math.floor((x / e.u) * 6), j = Math.floor((y / e.u) * 6); return hash2(i, j, Math.floor(e.t * 0.8)) * (0.4 + e.drive * 0.7) + domes(x, y, e, 0.12) * 0.6; },
    lean: () => [-1.6, -3.2],
  }],
];

export const PINS_AUDIO_HEIGHTS = VARIANTS.map(([, , , variant]) => variant.audioHeight);

export const PINS = VARIANTS.map(([id, label, description, v]) => [id, label, description, pinStyle(v)] as const);
