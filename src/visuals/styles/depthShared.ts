import { StyleRenderCtx, hash2, specAt } from './types';
import { resolveDepthDrive, depthAudioWarp, type DepthAudioRole } from './depthAudio';

// Ten procedural depth-map styles. Pure ground, ink, and red only (works in both polarities).
// Everything renders as crisp vectors in frame units for sharp 1080p/2K/4K output.
// All state advances using rc.dtScale so 30 fps and 60 fps exports match.

export const TAU = Math.PI * 2;
export type G = CanvasRenderingContext2D;
export type Pt = [number, number];
export type Fn = (rc: StyleRenderCtx) => void;

export interface Ripple {
  x: number;
  y: number;
  r: number;
  amp: number;
  speed: number;
  decay: number;
}

export interface DepthState {
  seed: number;
  kick: number;
  snare: number;
  hat: number;
  ripples: Ripple[];
  focusZ: number;
  lightAngle: number;
  morph: number;
  lastBar: number;
  shapeA: number;
  shapeB: number;
  shapeT: number;
  tearShift: number;
}

export interface Env {
  g: G;
  w: number;
  h: number;
  cx: number;
  cy: number;
  rad: number;
  u: number;
  t: number;
  rc: StyleRenderCtx;
  st: DepthState;
  beats: number;
  ink: string;
  red: string;
  bg: string;
  zAt: (nx: number, ny: number) => number;
  normalAt: (nx: number, ny: number) => [number, number, number];
  gradAt: (nx: number, ny: number) => [number, number];
  laplacianAt: (nx: number, ny: number) => number;
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a || 1e-6));
  return t * t * (3 - 2 * t);
};

// Four bold sculptural depth primitives in aspect-normalized coordinates (~ -1..1)
export function depthPrimitive(kind: number, x: number, y: number, t: number, seed: number): number {
  const r = Math.hypot(x, y);
  const a = Math.atan2(y, x);
  const s = seed * 0.17;
  switch (kind % 4) {
    case 0: {
      // Sculpted domes + orbiting satellite globe
      const d1 = Math.max(0, 1 - (x * x + y * y) / 0.62);
      const ox = Math.cos(t * 0.55 + s) * 0.56;
      const oy = Math.sin(t * 0.42 + s * 1.3) * 0.44;
      const d2 = Math.max(0, 1 - ((x - ox) * (x - ox) + (y - oy) * (y - oy)) / 0.24);
      const ox2 = Math.cos(-t * 0.4 + s + 2.4) * 0.62;
      const oy2 = Math.sin(-t * 0.5 + s + 1.1) * 0.36;
      const d3 = Math.max(0, 1 - ((x - ox2) * (x - ox2) + (y - oy2) * (y - oy2)) / 0.18);
      return Math.min(1, Math.sqrt(d1) * 0.85 + Math.sqrt(d2) * 0.62 + Math.sqrt(d3) * 0.5);
    }
    case 1: {
      // Sculpted torus crater + central spire
      const ringR = 0.54 + Math.sin(t * 0.35 + s) * 0.08;
      const dr = (r - ringR) / 0.28;
      const torus = Math.max(0, 1 - dr * dr);
      const spire = Math.max(0, 1 - r / 0.24);
      const lob = 0.12 * Math.sin(a * 4 + t * 0.5);
      return clamp01(torus * 0.92 + spire * spire * 0.65 + lob * torus);
    }
    case 2: {
      // Stepped architectural monolith / rotated pyramid ridges
      const ca = Math.cos(t * 0.22 + s * 0.5);
      const sa = Math.sin(t * 0.22 + s * 0.5);
      const rx = x * ca - y * sa;
      const ry = x * sa + y * ca;
      const oct = Math.max(Math.abs(rx), Math.abs(ry), (Math.abs(rx) + Math.abs(ry)) * 0.72);
      const pyr = Math.max(0, 1 - oct * 0.88);
      const terrace = Math.floor(pyr * 6) / 6;
      const smooth = pyr * 0.65 + terrace * 0.35;
      const bar = Math.max(0, 1 - Math.abs(ry - Math.sin(t * 0.4) * 0.32) / 0.16) * 0.35;
      return clamp01(smooth + bar * (1 - oct * 0.5));
    }
    default: {
      // Crossed wave saddle & interference peaks
      const w1 = Math.sin(x * 4.2 + t * 0.85 + s) * Math.cos(y * 3.8 - t * 0.6);
      const w2 = Math.cos((x * 0.7 + y * 0.7) * 5.0 - t * 0.7);
      const env = Math.max(0, 1 - r * r * 0.34);
      return clamp01((0.52 + 0.34 * w1 + 0.2 * w2) * env + 0.08 * Math.max(0, 1 - r));
    }
  }
}

export const makeStyle = (draw: (e: Env) => void, role: DepthAudioRole): Fn => (rc) => {
  const drive = resolveDepthDrive(rc, role);
  const st = rc.memory<DepthState>(() => ({
    seed: rc.seedOffset,
    kick: 0,
    snare: 0,
    hat: 0,
    ripples: [],
    focusZ: 0.55,
    lightAngle: -0.7,
    morph: 0,
    lastBar: rc.beat.bar,
    shapeA: Math.floor(Math.abs(rc.seedOffset) * 7) % 4,
    shapeB: (Math.floor(Math.abs(rc.seedOffset) * 7) + 1) % 4,
    shapeT: 0,
    tearShift: 0,
  }));

  const { ctx: g, w, h, beat, frame, dtScale } = rc;
  const isHit = beat.kick || beat.newBeat;
  st.kick = isHit ? 1 : st.kick * Math.pow(0.89, dtScale);
  st.snare = beat.snare ? 1 : st.snare * Math.pow(0.85, dtScale);
  st.hat = beat.hat ? 1 : st.hat * Math.pow(0.79, dtScale);

  // Morph primitive every 2 bars smoothly
  if (beat.bar !== st.lastBar) {
    st.lastBar = beat.bar;
    if (beat.bar % 2 === 0) {
      st.shapeA = st.shapeB;
      st.shapeB = (st.shapeB + 1 + (beat.bar % 2)) % 4;
      st.shapeT = 0;
    }
  }
  st.shapeT = Math.min(1, st.shapeT + (0.012 + drive.deformation * 0.018) * dtScale);

  // Spawn depth shockwave ripples on kick/snare
  if (beat.kick) {
    st.ripples.push({
      x: (hash2(beat.bar, beat.beatInBar, st.seed) - 0.5) * 0.45,
      y: (hash2(beat.beatInBar, beat.bar, st.seed + 3) - 0.5) * 0.35,
      r: 0.02,
      amp: 0.3 + frame.subEnergy * 0.2 + drive.pulse * 0.22,
      speed: 0.026 + drive.depth * 0.018,
      decay: 0.945,
    });
  } else if (beat.snare) {
    st.ripples.push({
      x: (hash2(beat.beatInBar, st.seed, beat.bar + 7) - 0.5) * 0.9,
      y: (hash2(st.seed, beat.bar, beat.beatInBar + 5) - 0.5) * 0.7,
      r: 0.02,
      amp: 0.22 + frame.midEnergy * 0.16 + drive.pulse * 0.18,
      speed: 0.034 + drive.detail * 0.018,
      decay: 0.92,
    });
  }
  if (st.ripples.length > 5) st.ripples.splice(0, st.ripples.length - 5);

  for (let i = st.ripples.length - 1; i >= 0; i--) {
    const rp = st.ripples[i];
    rp.r += rp.speed * dtScale;
    rp.amp *= Math.pow(rp.decay, dtScale);
    if (rp.amp < 0.015 || rp.r > 2.4) st.ripples.splice(i, 1);
  }

  // Advance light, focus plane, and snare tear smoothly with dtScale
  const spinSpeed = rc.reducedMotion ? 0 : 0.004 + frame.midEnergy * 0.006 + drive.orientation * 0.022;
  st.lightAngle += spinSpeed * dtScale;
  const targetFocus = 0.2 + 0.65 * (0.5 + 0.5 * Math.sin(rc.phase * 0.6 + st.seed + drive.orientation * 2)) + drive.depth * 0.06;
  st.focusZ += (targetFocus - st.focusZ) * (1 - Math.pow(0.92, dtScale));
  if (beat.snare) st.tearShift = 1;
  else st.tearShift = Math.max(drive.pulse * 0.22, st.tearShift * Math.pow(0.84, dtScale));

  const blend = smoothstep(0, 1, st.shapeT);
  const subBoost = 0.12 * frame.subEnergy + 0.18 * st.kick + drive.depth * 0.2;
  const t = rc.phase;
  const seed = st.seed;
  const ripples = st.ripples;

  const zAt = (nx: number, ny: number): number => {
    const a = depthPrimitive(st.shapeA, nx, ny, t, seed);
    const b = depthPrimitive(st.shapeB, nx, ny, t, seed + 1.1);
    let z = a + (b - a) * blend + depthAudioWarp(role, drive, nx, ny, t);
    for (let i = 0; i < ripples.length; i++) {
      const rp = ripples[i];
      const d = Math.hypot(nx - rp.x, ny - rp.y);
      const band = (d - rp.r) / 0.12;
      z += Math.exp(-band * band) * Math.cos(band * 2.2) * rp.amp;
    }
    const r = Math.hypot(nx, ny);
    z += subBoost * Math.max(0, 1 - r * 0.85) * 0.45;
    return clamp01(z);
  };

  const eps = 0.025;
  const gradAt = (nx: number, ny: number): [number, number] => [
    (zAt(nx + eps, ny) - zAt(nx - eps, ny)) / (2 * eps),
    (zAt(nx, ny + eps) - zAt(nx, ny - eps)) / (2 * eps),
  ];

  const normalAt = (nx: number, ny: number): [number, number, number] => {
    const [gx, gy] = gradAt(nx, ny);
    const inv = 1 / Math.hypot(gx * 0.9, gy * 0.9, 1);
    return [-gx * 0.9 * inv, -gy * 0.9 * inv, inv];
  };

  const laplacianAt = (nx: number, ny: number): number => {
    const c = zAt(nx, ny);
    const n = zAt(nx + eps, ny) + zAt(nx - eps, ny) + zAt(nx, ny + eps) + zAt(nx, ny - eps);
    return n * 0.25 - c;
  };

  const step = Math.min(1, beat.phase * 4);
  const rad = Math.min(w, h) * 0.5;
  g.save();
  g.translate(rc.mx, rc.my);
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  g.lineCap = 'butt';
  g.lineJoin = 'miter';
  const geometryRc: StyleRenderCtx = {
    ...rc,
    complexity: Math.min(1.8, rc.complexity
      + (rc.geometry?.layering ?? 0) * 0.34
      + (rc.geometry?.growth ?? 0) * 0.22
      + (rc.geometry?.erosion ?? 0) * 0.18),
    phase: rc.phase + (rc.geometry?.deformation ?? 0) * 0.32
      + (rc.geometry?.reconfiguration ?? 0) * 0.18,
    energyFlux: Math.min(1, rc.energyFlux + (rc.geometry?.splitting ?? 0) * 0.22),
  };
  draw({
    g,
    w,
    h,
    cx: w * 0.5,
    cy: h * 0.5,
    rad,
    u: Math.min(w, h) / 1000,
    t,
    rc: geometryRc,
    st,
    beats: beat.bar * beat.beatsPerBar + beat.beatInBar + step * step * (3 - 2 * step),
    ink: rc.pal.fgHigh,
    red: rc.pal.accent,
    bg: rc.pal.bg,
    zAt,
    normalAt,
    gradAt,
    laplacianAt,
  });
  g.restore();
};

export const flushSegments = (g: G, segs: number[], color: string, lw: number) => {
  if (!segs.length) return;
  g.strokeStyle = color;
  g.lineWidth = lw;
  const chunk = 200; // 50 segments per path keeps 4K canvas fast
  for (let i = 0; i < segs.length; i += chunk) {
    g.beginPath();
    const end = Math.min(segs.length, i + chunk);
    for (let j = i; j < end; j += 4) {
      g.moveTo(segs[j], segs[j + 1]);
      g.lineTo(segs[j + 2], segs[j + 3]);
    }
    g.stroke();
  }
};

