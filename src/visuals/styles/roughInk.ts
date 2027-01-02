import { hash2 } from './types';
import type { StyleRenderCtx } from './types';

export interface RoughInk {
  seed: number;
  roughness: number;
  bar: number;
}

interface RoughInkState { bar: number; seed: number; }

export function getRoughInk(rc: StyleRenderCtx, styleId: number): RoughInk {
  const bar = Math.max(0, Math.floor(rc.beat.bar));
  const state = rc.memory(() => ({
    bar,
    seed: Math.floor(hash2(styleId, bar, rc.seedOffset) * 0x7fffffff),
  })) as RoughInkState;
  if (state.bar !== bar) {
    state.bar = bar;
    state.seed = Math.floor(hash2(styleId, bar, rc.seedOffset) * 0x7fffffff);
  }
  const snare = rc.beat.snare ? 1 : 0;
  const portrait = rc.composition?.profile.layout === 'portrait';
  const roughness = (0.32 + Math.min(1, rc.motion.transient) * 0.62 + snare * 0.9) * (portrait ? 0.92 : 1);
  return { seed: state.seed, roughness, bar };
}

export function appendRoughSegment(
  path: Path2D,
  x1: number, y1: number, x2: number, y2: number,
  seed: number, roughness: number, weight: number,
): void {
  const j = Math.max(0, roughness) * Math.max(0.5, weight);
  path.moveTo(
    x1 + (hash2(seed, 1, 13) - 0.5) * j,
    y1 + (hash2(seed, 2, 13) - 0.5) * j,
  );
  path.lineTo(
    x2 + (hash2(seed, 3, 13) - 0.5) * j,
    y2 + (hash2(seed, 4, 13) - 0.5) * j,
  );
}

export function appendRoughLine(
  path: Path2D,
  x1: number, y1: number, x2: number, y2: number,
  seed: number, roughness: number, weight: number,
): void {
  const dx = x2 - x1, dy = y2 - y1;
  const length = Math.max(1e-6, Math.hypot(dx, dy));
  const nx = -dy / length, ny = dx / length;
  for (let pass = 0; pass < 2; pass++) {
    const side = pass === 0 ? -1 : 1;
    const offset = side * weight * (0.28 + hash2(seed, pass, 19) * 0.16);
    appendRoughSegment(
      path,
      x1 + nx * offset, y1 + ny * offset,
      x2 + nx * offset, y2 + ny * offset,
      seed + pass * 7, roughness, weight,
    );
  }
}

export function appendRoughPolygon(
  path: Path2D,
  points: Array<[number, number]>,
  seed: number,
  roughness: number,
  weight: number,
): void {
  for (let index = 0; index < points.length; index++) {
    const a = points[index], b = points[(index + 1) % points.length];
    appendRoughLine(path, a[0], a[1], b[0], b[1], seed + index * 11, roughness, weight);
  }
}

/** Diagonal, clipped hachure lines; deterministic shape seeds keep the fill from boiling. */
export function appendRoughHachureRect(
  path: Path2D,
  x: number, y: number, width: number, height: number,
  spacing: number, seed: number, roughness: number, weight: number,
): void {
  const step = Math.max(2, spacing);
  let line = 0;
  for (let offset = -height; offset < width; offset += step) {
    const from = Math.max(0, -offset);
    const to = Math.min(height, width - offset);
    if (to <= from) continue;
    appendRoughSegment(
      path,
      x + offset + from, y + height - from,
      x + offset + to, y + height - to,
      seed + line * 17, roughness, weight,
    );
    line++;
  }
}
