import type { AudioMotion } from '../audioMotion';
import type { StyleRenderCtx } from '../styles/types';
import { project3D } from '../styles/types';

export interface GenerativeAudio {
  bass: number;
  low: number;
  mid: number;
  high: number;
  air: number;
  flux: number;
  transient: number;
  energy: number;
  movement: number;
  phase: number;
}

export const clamp01 = (value: number): number =>
  Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

/** Freeze procedural animation while preserving direct audio-driven geometry changes. */
export function getGenerativeDelta(reducedMotion: boolean, dtScale: number): number {
  if (reducedMotion) return 0;
  return Math.max(0, Math.min(4, Number.isFinite(dtScale) ? dtScale : 0));
}

export const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = clamp01((value - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
};

export function getGenerativeAudio(motion: AudioMotion): GenerativeAudio {
  return {
    bass: clamp01(motion.bass),
    low: clamp01(motion.low),
    mid: clamp01(motion.mid),
    high: clamp01(motion.high),
    air: clamp01(motion.air),
    flux: clamp01(motion.flux),
    transient: clamp01(motion.transient),
    energy: clamp01(motion.energy),
    movement: clamp01(motion.movement),
    phase: Number.isFinite(motion.phase) ? motion.phase : 0,
  };
}

/** Stable 0..1 value for a seed and integer coordinates. */
export function seededValue(seed: number, x: number, y = 0, z = 0): number {
  let n = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  n = Math.imul(n ^ Math.floor(x * 374761393), 0xc2b2ae35);
  n = Math.imul(n ^ Math.floor(y * 668265263), 0x27d4eb2f);
  n = Math.imul(n ^ Math.floor(z * 2246822519), 0x165667b1);
  n ^= n >>> 15;
  return (n >>> 0) / 4294967295;
}

export function seedFromString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function projectPoint(
  x: number, y: number, z: number,
  cx: number, cy: number, scale: number, rx: number, ry: number,
): [number, number, number] {
  return project3D(x, y, z, rx, ry, cx, cy, scale, 3.5);
}

export function clearStage(rc: StyleRenderCtx): void {
  rc.ctx.fillStyle = rc.pal.bg;
  rc.ctx.fillRect(rc.mx, rc.my, rc.w, rc.h);
}

export function drawSystemHeading(
  rc: StyleRenderCtx,
  title: string,
  detail: string,
  accent: string,
): void {
  const { ctx, mx, my, s } = rc;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '600 ' + Math.max(9, 11 * s) + 'px ui-monospace, SFMono-Regular, Consolas, monospace';
  ctx.fillStyle = accent;
  ctx.fillText(title, mx + 22 * s, my + 18 * s);
  ctx.font = '400 ' + Math.max(7, 8 * s) + 'px ui-monospace, SFMono-Regular, Consolas, monospace';
  ctx.fillStyle = rc.pal.fg;
  ctx.fillText(detail, mx + 22 * s, my + 34 * s);
  ctx.restore();
}

export function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - radius, y);
  ctx.lineTo(x + radius, y);
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x, y + radius);
  ctx.stroke();
}
