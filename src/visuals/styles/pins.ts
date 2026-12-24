import { StyleRenderCtx, hash2 } from './types';
import type { AudioMotion } from '../audioMotion';

const TAU = Math.PI * 2;
export type Hit = { x: number; y: number; age: number };
export type Env = { w: number; h: number; u: number; t: number; hits: Hit[]; drive: number; bass: number; motion: AudioMotion };
export type Variant = {
  /** Surface height 0..~1.4 at a point */
  z: (x: number, y: number, e: Env) => number;
  /** Which way a raised pin leans, per unit height, in pin spacings */
  lean?: (x: number, y: number, e: Env) => [number, number];
  head: 'dot' | 'square' | 'ring' | 'dash' | 'hair' | 'cross';
  gap?: number;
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
  const m = rc.memory(() => ({ hits: [] as Hit[], n: 0, t: 0, seed: rc.seedOffset }));
  if (beat.kick || beat.snare) {
    const i = m.n++;
    m.hits.push({ x: w * (0.12 + 0.76 * hash2(i, 1, m.seed)), y: h * (0.12 + 0.76 * hash2(i, 2, m.seed)), age: 0 });
    if (m.hits.length > 6) m.hits.shift();
  }
  m.t += (0.008 + motion.energy * 0.014 + motion.movement * 0.021 + motion.flux * 0.018) * rc.dtScale;
  for (const p of m.hits) p.age += rc.dtScale;
  const u = Math.min(w, h);
  const drive = Math.max(0, Math.min(1, motion.energy * 0.34 + motion.movement * 0.30 + motion.flux * 0.22 + motion.transient * 0.14));
  const e: Env = { w, h, u, t: m.t, hits: m.hits, drive, bass: motion.bass, motion };
  const step = (u / (48 + complexity * 26)) * (v.gap ?? 1);
  const white = new Path2D(), red = new Path2D(), shafts = new Path2D();
  // Each band owns a different physical behaviour, large enough to read at preview size.
  const heightAt = (px: number, py: number): number => {
    const nx = px / u, ny = py / u;
    const lowWarp = Math.sin(ny * 17 + motion.phase * 1.7) * motion.low * 0.075 * u;
    const midWarp = Math.sin(nx * 13 - ny * 9 + motion.phase * 2.4) * motion.mid * 0.052 * u;
    const wx = px + lowWarp + midWarp;
    const wy = py + Math.cos(nx * 15 + motion.phase * 1.9) * motion.low * 0.045 * u;
    const baseHeight = v.z(wx, wy, e);
    const midRidge = Math.sin(nx * 22 + ny * 8 - motion.phase * 3.1) * motion.mid * 0.24;
    const highGrain = Math.sin(nx * 71 - ny * 59 + motion.phase * 8) * motion.high * 0.15;
    const fluxFront = Math.sin((nx + ny) * 31 - motion.phase * 5.5) * motion.flux * 0.30;
    const bassLift = 0.42 + motion.bass * 1.05;
    return Math.max(0, Math.min(1.4, baseHeight * bassLift + midRidge + highGrain + fluxFront));
  };
  for (let row = 0, y = step / 2; y < h; y += step * 0.866, row++)
    for (let x = row % 2 ? step : step / 2; x < w; x += step) {
      const z = heightAt(x, y);
      const slopeX = heightAt(x + step, y) - z, slopeY = heightAt(x, y + step) - z;
      const lit = Math.max(0.1, Math.min(1, 0.22 + z * 0.3 + (slopeX + slopeY) * 1.8));
      const [baseLx, baseLy] = v.lean?.(x, y, e) ?? [-0.9, -1.3];
      const lowAngle = Math.sin((x + y) / u * 18 + motion.phase * 1.8) * motion.low * 0.9;
      const midAngle = Math.cos(x / u * 27 - y / u * 19 + motion.phase * 2.6) * motion.mid * 0.72;
      const highJitter = Math.sin((x * 0.17 + y * 0.13) + motion.phase * 11) * motion.high * 0.55;
      const lx = baseLx + lowAngle + midAngle + highJitter;
      const ly = baseLy - lowAngle * 0.7 + midAngle * 0.55 - highJitter;
      const bx = mx + x, by = my + y, tx = bx + lx * z * step, ty = by + ly * z * step;
      const path = z > 0.72 + motion.bass * 0.12 || (motion.air > 0.72 && z > 0.48) ? red : white;
      const r = step * (0.42 + motion.high * 0.28 + motion.air * 0.16) * lit;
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
};

const VARIANTS: [string, string, string, Variant][] = [
  ['pin_vortex', 'Pin Vortex', 'Spiral arms of pins that lean into the spin.', {
    head: 'dot',
    z: (x, y, e) => { const [r, a] = polar(x, y, e); return (0.5 + 0.5 * Math.sin(a * 4 + r * 16 - e.t * 4)) ** 2 * 0.8 + ripples(x, y, e); },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [-Math.sin(a) * 2, Math.cos(a) * 2]; },
  }],
  ['pin_tide', 'Pin Tide', 'A heavy sea of pins swelling with the bass.', {
    head: 'dot',
    z: (x, y, e) => (0.5 + 0.5 * Math.sin((y / e.u) * 14 + Math.sin((x / e.u) * 5 + e.t) * 2 - e.t * 3)) ** 3 * (0.5 + e.bass * 0.9) + domes(x, y, e),
  }],
  ['pin_studs', 'Pin Studs', 'Square studs punched up by expanding rings.', {
    head: 'square', gap: 1.15,
    z: (x, y, e) => ripples(x, y, e) + 0.18 + 0.2 * Math.sin((x / e.u) * 7 + e.t) * Math.sin((y / e.u) * 7 - e.t),
  }],
  ['pin_fur', 'Pin Exodus', 'Pins break loose under spectral pressure, swarm and reform around a moving figure.', {
    head: 'hair', gap: 0.85,
    z: (x, y, e) => 0.6 + 0.3 * Math.sin((x + y) / e.u * 6 - e.t * 2) + domes(x, y, e, 0.3) * 0.5,
    lean: (x, y, e) => {
      const p = e.hits[e.hits.length - 1] ?? { x: e.w / 2, y: e.h / 2 };
      const a = Math.atan2(p.y - y, p.x - x) + Math.sin(e.t + (x - y) / e.u * 4) * 0.8;
      return [Math.cos(a) * 1.8, Math.sin(a) * 1.8];
    },
  }],
  ['pin_craters', 'Pin Craters', 'Hollow ring pins cratered by every drum.', {
    head: 'ring', gap: 1.3,
    z: (x, y, e) => 0.45 - domes(x, y, e, 0.14) * 0.6 + ripples(x, y, e, 0.012, 0.035) * 1.2,
  }],
  ['pin_mandala', 'Pin Mandala', 'Six-fold relief that reshapes with changing spectral pressure.', {
    head: 'dot',
    z: (x, y, e) => { const [r, a] = polar(x, y, e); return bell((r - 0.28 - 0.08 * Math.cos(a * 6 + e.t)) / 0.06) + (0.5 + 0.5 * Math.sin(r * 34 - e.t * 5)) * (0.5 + 0.5 * Math.cos(a * 12)) * 0.6 + e.drive * bell(r / 0.12); },
  }],
  ['pin_eye', 'Pin Eye', 'A giant eye in relief that looks about and blinks.', {
    head: 'dot',
    z: (x, y, e) => {
      const dx = (x - e.w / 2) / (e.u * 0.46), dy = (y - e.h / 2) / (e.u * 0.46);
      const open = Math.max(0.08, 0.62 - e.drive * 0.25);
      const lid = open * (1 - dx * dx), rim = bell((Math.abs(dy) - Math.max(0, lid)) * 14) * (Math.abs(dx) < 1 ? 1 : 0);
      const iris = Math.hypot(dx - Math.sin(e.t * 0.7) * 0.22, dy);
      const ball = Math.abs(dy) < lid ? bell((iris - 0.3) * 8) + (iris < 0.14 ? 1.2 : 0.25) : 0;
      return rim * 0.85 + ball + ripples(x, y, e) * 0.4;
    },
  }],
  ['pin_hatch', 'Pin Cast', 'A tumbling 3D knot pushes through the board.', {
    head: 'dash',
    z: (x, y, e) => 0.45 + 0.4 * Math.sin((x / e.u) * 6 + Math.sin((y / e.u) * 4 + e.t) * 2) + domes(x, y, e, 0.22) * 0.8,
  }],
  ['pin_cross', 'Pin Stitch', 'Raised areas turn into crossed stitches.', {
    head: 'cross', gap: 1.25,
    z: (x, y, e) => { const [r] = polar(x, y, e); return Math.abs(Math.sin((x / e.u) * 9 + e.t) * Math.sin((y / e.u) * 9)) * (0.4 + e.bass * 0.5) + ripples(x, y, e) + bell((r - 0.33) / 0.05) * 0.5; },
  }],
  ['pin_tower', 'Pin Towers', 'Tall blocks of pins that rise and fall with low-frequency pressure.', {
    head: 'square', gap: 1.4,
    z: (x, y, e) => { const i = Math.floor((x / e.u) * 6), j = Math.floor((y / e.u) * 6); return hash2(i, j, Math.floor(e.t * 0.8)) * (0.4 + e.drive * 0.7) + domes(x, y, e, 0.12) * 0.6; },
    lean: () => [-1.6, -3.2],
  }],
];

export const PINS = VARIANTS.map(([id, label, description, v]) => [id, label, description, pinStyle(v)] as const);
