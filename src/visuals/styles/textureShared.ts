import { StyleRenderCtx, hash2, specAt } from './types';

// Ten textured geometric styles. Three colours only (ground, ink, red), so both polarities work.
// Everything is drawn as vectors in frame units, so 4K exports carry real detail.

export const TAU = Math.PI * 2;
export type G = CanvasRenderingContext2D;
export type Pt = [number, number];
export type Fn = (rc: StyleRenderCtx) => void;

export interface Env {
  g: G;
  w: number;
  h: number;
  /** One thousandth of the short side */
  u: number;
  t: number;
  rc: StyleRenderCtx;
  seed: number;
  /** Drum envelopes, 1 on the hit and decaying */
  kick: number;
  snare: number;
  hat: number;
  /** Beats elapsed, with an eased step at the start of each one */
  beats: number;
  ink: string;
  red: string;
  bg: string;
  cache: <T>(key: string, make: () => T) => T;
}

export const style = (draw: (e: Env) => void): Fn => (rc) => {
  const m = rc.memory(() => ({ seed: rc.seedOffset, kick: 0, snare: 0, hat: 0, key: '', value: undefined as unknown }));
  const { ctx: g, w, h, beat } = rc;
  m.kick = beat.kick || beat.newBeat ? 1 : m.kick * Math.pow(0.9, rc.dtScale);
  m.snare = beat.snare ? 1 : m.snare * Math.pow(0.86, rc.dtScale);
  m.hat = beat.hat ? 1 : m.hat * Math.pow(0.8, rc.dtScale);
  const step = Math.min(1, beat.phase * 4);
  const geometryRc: StyleRenderCtx = {
    ...rc,
    complexity: Math.min(1.8, rc.complexity
      + (rc.geometry?.layering ?? 0) * 0.3
      + (rc.geometry?.erosion ?? 0) * 0.2
      + (rc.geometry?.growth ?? 0) * 0.18),
    phase: rc.phase + (rc.geometry?.deformation ?? 0) * 0.28
      + (rc.geometry?.reconfiguration ?? 0) * 0.2,
    energyFlux: Math.min(1, rc.energyFlux + (rc.geometry?.splitting ?? 0) * 0.18),
  };
  g.save();
  g.translate(rc.mx, rc.my);
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  g.lineCap = 'butt';
  g.lineJoin = 'miter';
  draw({
    g, w, h, rc: geometryRc,
    u: Math.min(w, h) / 1000,
    t: rc.phase,
    seed: m.seed,
    kick: m.kick,
    snare: m.snare,
    hat: m.hat,
    beats: beat.bar * beat.beatsPerBar + beat.beatInBar + step * step * (3 - 2 * step),
    ink: rc.pal.fgHigh,
    red: rc.pal.accent,
    bg: rc.pal.bg,
    cache: <T,>(key: string, make: () => T): T => {
      if (m.key !== key) {
        m.key = key;
        m.value = make();
      }
      return m.value as T;
    },
  });
  g.restore();
};

export const path = (g: G, pts: Pt[]) => {
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
};
export const stroke = (g: G, color: string, width: number) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
};
/** Canvas stroking slows sharply as one path grows, so long lists are drawn in small batches */
export const batched = <T,>(g: G, items: T[], add: (item: T) => void, color: string, width: number, size = 24) => {
  for (let i = 0; i < items.length; i += size) {
    g.beginPath();
    for (let j = i; j < Math.min(items.length, i + size); j++) add(items[j]);
    stroke(g, color, width);
  }
};
export const mix = (a: Pt, b: Pt, k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** Parallel lines at angle `a`, trimmed to a convex polygon without using clip() */
export const hatch = (g: G, pts: Pt[], a: number, gap: number, shift = 0) => {
  const nx = -Math.sin(a), ny = Math.cos(a);
  const d = pts.map(([x, y]) => x * nx + y * ny);
  const lo = Math.min(...d), hi = Math.max(...d);
  for (let o = Math.ceil((lo - shift) / gap) * gap + shift; o < hi; o += gap) {
    let n = 0;
    for (let i = 0; i < pts.length && n < 2; i++) {
      const j = (i + 1) % pts.length;
      if (d[i] > o === d[j] > o) continue;
      const [x, y] = mix(pts[i], pts[j], (o - d[i]) / (d[j] - d[i]));
      if (n++ === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
  }
};

// ---------- 342 Hatch Facets ----------
