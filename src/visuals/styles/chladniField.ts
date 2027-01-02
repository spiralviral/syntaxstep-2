import { hash2 } from './types';
import type { StyleRenderCtx } from './types';

export type ChladniVariant = 'plate' | 'drum' | 'ripple' | 'pins';
interface Grain {
  x: number; y: number; vx: number; vy: number;
  mass: number; seed: number;
}
interface Contours { key: string; white: Path2D; red: Path2D; }
export interface ChladniState {
  bar: number;
  modeL: number;
  modeM: number;
  modeN: number;
  seed: number;
  variant: ChladniVariant;
  grains: Grain[];
  wasDrop: boolean;
  dropBar: number;
  contours: Contours | null;
}
export interface ChladniOptions { particles: number; variant: ChladniVariant; }

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
const modesFromBands = (low: number, mid: number): [number, number, number] => {
  const l = 2 + Math.floor(clamp(low, 0, 1) * 5);
  const m = 2 + Math.floor(clamp(mid, 0, 1) * 5);
  let n = 2 + Math.floor(clamp((low + mid) * 0.5, 0, 1) * 5);
  if (n === l) n = n === 7 ? 3 : n + 1;
  return [l, m, n];
};

export function createChladniState(count: number, seed: number, bar: number, low: number, mid: number, variant: ChladniVariant): ChladniState {
  const [modeL, modeM, modeN] = modesFromBands(low, mid);
  const total = Math.max(64, Math.min(900, Math.floor(count)));
  const grains = Array.from({ length: total }, (_, index) => ({
    x: 0.04 + hash2(index, 1, seed) * 0.92,
    y: 0.04 + hash2(index, 2, seed) * 0.92,
    vx: (hash2(index, 3, seed) - 0.5) * 0.001,
    vy: (hash2(index, 4, seed) - 0.5) * 0.001,
    mass: index % 3,
    seed: hash2(index, 5, seed),
  }));
  return { bar, modeL, modeM, modeN, seed, variant, grains, wasDrop: false, dropBar: -1, contours: null };
}

/** 3D modal sum evaluated on a fixed 2D slice; force is -grad(Phi²), toward nodal minima. */
function modalPotential(
  x: number, y: number, state: ChladniState, variant: ChladniVariant, aspect: number,
): [number, number, number] {
  const l = state.modeL, m = state.modeM, n = state.modeN;
  const a = Math.PI * l * x, b = Math.PI * m * y;
  const c = Math.PI * m * x, d = Math.PI * n * y;
  const e = Math.PI * n * x, f = Math.PI * l * y;
  const z = variant === 'drum' ? 0.37 : variant === 'ripple' ? 0.46 : 0.41;
  const slz = Math.sin(Math.PI * l * z), smz = Math.sin(Math.PI * m * z), snz = Math.sin(Math.PI * n * z);
  let value = Math.sin(a) * Math.sin(d) * snz + Math.sin(c) * Math.sin(f) * slz + Math.sin(e) * Math.sin(b) * smz;
  let dx = Math.PI * l * Math.cos(a) * Math.sin(d) * snz
    + Math.PI * m * Math.cos(c) * Math.sin(f) * slz
    + Math.PI * n * Math.cos(e) * Math.sin(b) * smz;
  let dy = Math.PI * n * Math.sin(a) * Math.cos(d) * snz
    + Math.PI * l * Math.sin(c) * Math.cos(f) * slz
    + Math.PI * m * Math.sin(e) * Math.cos(b) * smz;
  if (variant === 'drum') {
    const term = Math.sin(a) * Math.sin(d) * slz;
    value += term * 0.18;
    dx += Math.PI * l * Math.cos(a) * Math.sin(d) * slz * 0.18;
    dy += Math.PI * n * Math.sin(a) * Math.cos(d) * slz * 0.18;
  } else if (variant === 'ripple') {
    const sources: Array<[number, number]> = [[0.32, 0.42], [0.68, 0.58], [0.5, 0.5]];
    const k = (l + m + n) * 0.62;
    for (const [sx, sy] of sources) {
      const ox = x - sx, oy = (y - sy) * aspect;
      const radius = Math.max(0.025, Math.hypot(ox, oy));
      const weight = 0.105;
      value += Math.sin(radius * k) * weight;
      const slope = Math.cos(radius * k) * k * weight / radius;
      dx += slope * ox;
      dy += slope * oy * aspect;
    }
  }
  return [value, dx, dy];
}

export function chladniShock(rc: StyleRenderCtx, state: ChladniState): number {
  if (state.dropBar < 0) return 0;
  const bars = rc.beat.bar - state.dropBar
    + (rc.beat.beatInBar + rc.beat.phase) / Math.max(1, rc.beat.beatsPerBar);
  return clamp(1 - bars, 0, 1);
}

export function getChladniState(rc: StyleRenderCtx, options: ChladniOptions): ChladniState {
  const state = rc.memory(() => createChladniState(
    options.particles, rc.seedOffset, rc.beat.bar, rc.motion.low, rc.motion.mid, options.variant,
  ));
  if (rc.beat.newBar && state.bar !== rc.beat.bar) {
    [state.modeL, state.modeM, state.modeN] = modesFromBands(rc.motion.low, rc.motion.mid);
    state.bar = rc.beat.bar;
    state.contours = null;
  }
  const dropEdge = rc.beat.isDrop && !state.wasDrop;
  if (dropEdge) {
    state.dropBar = rc.beat.bar;
    for (const grain of state.grains) {
      const dx = grain.x - 0.5, dy = grain.y - 0.5;
      const distance = Math.max(0.06, Math.hypot(dx, dy));
      const mobility = [0.55, 0.9, 1.25][grain.mass];
      const impulse = (0.008 + rc.motion.bass * 0.012) * mobility;
      grain.vx += dx / distance * impulse;
      grain.vy += dy / distance * impulse;
    }
  }
  state.wasDrop = rc.beat.isDrop;
  const dt = rc.isPlaying ? Math.max(0, rc.dtScale) : 0;
  if (dt > 0) {
    const aspect = rc.h / Math.max(1, rc.w);
    const forceScale = 0.00000135 * (0.75 + rc.motion.bass * 0.5);
    for (const grain of state.grains) {
      const [value, dx, dy] = modalPotential(grain.x, grain.y, state, options.variant, aspect);
      const mobility = [0.55, 0.9, 1.25][grain.mass];
      grain.vx = (grain.vx - 2 * value * dx * forceScale * mobility * dt) * Math.pow(0.955, dt);
      grain.vy = (grain.vy - 2 * value * dy * forceScale * mobility * dt) * Math.pow(0.955, dt);
      grain.x += grain.vx * dt;
      grain.y += grain.vy * dt;
      if (grain.x < 0.015 || grain.x > 0.985) { grain.x = clamp(grain.x, 0.015, 0.985); grain.vx *= -0.42; }
      if (grain.y < 0.015 || grain.y > 0.985) { grain.y = clamp(grain.y, 0.015, 0.985); grain.vy *= -0.42; }
    }
  }
  return state;
}

const contourKey = (rc: StyleRenderCtx, state: ChladniState, variant: ChladniVariant): string =>
  [rc.w, rc.h, rc.mx, rc.my, state.modeL, state.modeM, state.modeN, variant].join(':');

const buildContours = (rc: StyleRenderCtx, state: ChladniState, variant: ChladniVariant): Contours => {
  const key = contourKey(rc, state, variant);
  const white = new Path2D(), red = new Path2D();
  const portrait = rc.composition?.profile.layout === 'portrait';
  const cols = portrait ? 38 : 44, rows = Math.max(18, Math.round(cols * rc.h / Math.max(1, rc.w)));
  const values = new Float32Array((cols + 1) * (rows + 1));
  for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) {
    values[y * (cols + 1) + x] = modalPotential(x / cols, y / rows, state, variant, rc.h / Math.max(1, rc.w))[0];
  }
  const edges = [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const corners = [
      values[y * (cols + 1) + x], values[y * (cols + 1) + x + 1],
      values[(y + 1) * (cols + 1) + x + 1], values[(y + 1) * (cols + 1) + x],
    ];
    const points: Array<[number, number]> = [];
    for (let edge = 0; edge < 4; edge++) {
      const [ax, ay, bx, by] = edges[edge];
      const va = corners[edge], vb = corners[(edge + 1) & 3];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      points.push([(x + ax + (bx - ax) * t) / cols, (y + ay + (by - ay) * t) / rows]);
    }
    if (points.length < 2) continue;
    const path = hash2(x, y, state.seed) > 0.84 ? red : white;
    for (let p = 0; p + 1 < points.length; p += 2) {
      path.moveTo(rc.mx + points[p][0] * rc.w, rc.my + points[p][1] * rc.h);
      path.lineTo(rc.mx + points[p + 1][0] * rc.w, rc.my + points[p + 1][1] * rc.h);
    }
  }
  return { key, white, red };
};

export function drawChladniField(
  rc: StyleRenderCtx, state: ChladniState, variant: ChladniVariant, particleScale = 1,
): void {
  const { ctx, mx, my, w, h, pal, s } = rc;
  const key = contourKey(rc, state, variant);
  if (!state.contours || state.contours.key !== key) state.contours = buildContours(rc, state, variant);
  const shock = chladniShock(rc, state);
  const white = new Path2D(), red = new Path2D();
  for (const grain of state.grains) {
    const x = mx + grain.x * w, y = my + grain.y * h;
    const portraitScale = rc.composition?.profile.layout === 'portrait' ? 0.92 : 1;
    const radius = Math.max(0.65 * s, (0.72 + grain.mass * 0.22 + rc.motion.bass * 0.18 + shock * 0.24) * s * particleScale * portraitScale);
    const target = grain.mass === 2 || (shock > 0.6 && grain.seed > 0.52) ? red : white;
    target.moveTo(x + radius, y); target.arc(x, y, radius, 0, Math.PI * 2);
  }
  ctx.save(); ctx.beginPath(); ctx.rect(mx, my, w, h); ctx.clip();
  ctx.strokeStyle = pal.fg; ctx.lineWidth = Math.max(0.7, 0.95 * s); ctx.stroke(state.contours.white);
  ctx.strokeStyle = pal.accent; ctx.lineWidth = Math.max(0.9, 1.1 * s); ctx.stroke(state.contours.red);
  ctx.fillStyle = pal.fg; ctx.fill(white);
  ctx.fillStyle = pal.accent; ctx.fill(red);
  ctx.restore();
}
