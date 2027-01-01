import { hash2 } from './types';
import type { StyleRenderCtx } from './types';

export interface StreamlinePoint { x: number; y: number; }
export interface StreamlinePath {
  points: StreamlinePoint[];
  seed: number;
  priority: number;
  family: number;
}
export interface StreamlineOptions {
  count: number;
  maxSteps: number;
  stepSize: number;
  aspect: number;
}
export type StreamlineField = (x: number, y: number, epoch: number, family: number) => [number, number];

const normalize = (x: number, y: number): StreamlinePoint => {
  const length = Math.hypot(x, y);
  return length > 1e-8 ? { x: x / length, y: y / length } : { x: 0, y: 0 };
};

const integrate = (
  start: StreamlinePoint,
  direction: number,
  options: StreamlineOptions,
  epoch: number,
  family: number,
  field: StreamlineField,
): StreamlinePoint[] => {
  const points: StreamlinePoint[] = [{ ...start }];
  let point = { ...start };
  for (let step = 0; step < options.maxSteps; step++) {
    const first = normalize(...field(point.x, point.y, epoch, family));
    if (first.x === 0 && first.y === 0) break;
    const midpoint = {
      x: point.x + first.x * options.stepSize * direction * 0.5,
      y: point.y + first.y * options.stepSize * direction * 0.5,
    };
    const second = normalize(...field(midpoint.x, midpoint.y, epoch, family));
    const next = {
      x: point.x + second.x * options.stepSize * direction,
      y: point.y + second.y * options.stepSize * direction,
    };
    if (next.x < 0.005 || next.x > 0.995 || next.y < 0.005 || next.y > 0.995) break;
    if (Math.hypot(next.x - point.x, next.y - point.y) < 1e-7) break;
    points.push(next);
    point = next;
  }
  return points;
};

/** Evenly seeded, deterministic RK2 streamlines; geometry is stable for a phrase. */
export function createStreamlinePaths(
  options: StreamlineOptions,
  seed: number,
  epoch: number,
  field: StreamlineField,
): StreamlinePath[] {
  const count = Math.max(1, Math.floor(options.count));
  const aspect = Math.max(0.35, Math.min(3.2, options.aspect));
  const columns = Math.max(2, Math.ceil(Math.sqrt(count * aspect)));
  const rows = Math.max(2, Math.ceil(count / columns));
  const paths: StreamlinePath[] = [];
  for (let index = 0; index < count; index++) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = (column + 0.5 + (hash2(index, 1, seed) - 0.5) * 0.42) / columns;
    const y = (row + 0.5 + (hash2(index, 2, seed) - 0.5) * 0.42) / rows;
    const family = index % 2;
    const backward = integrate({ x, y }, -1, options, epoch, family, field).reverse();
    const forward = integrate({ x, y }, 1, options, epoch, family, field);
    const points = backward.concat(forward.slice(1));
    if (points.length < 5) continue;
    paths.push({ points, seed: hash2(index, 3, seed), priority: hash2(index, 4, seed), family });
  }
  return paths;
}

/** Rebuild only at phrase boundaries or on a drop edge; build reveals tighter cached spacing. */
export function getCachedStreamlinePaths(
  rc: StyleRenderCtx,
  options: StreamlineOptions,
  field: StreamlineField,
): StreamlinePath[] {
  const state = rc.memory(() => ({
    phrase: -1, epoch: 0, wasDrop: false, paths: [] as StreamlinePath[],
  }));
  const phrase = rc.choreography?.phraseIndex ?? Math.floor(rc.beat.bar / 4);
  const dropEdge = rc.beat.isDrop && !state.wasDrop;
  if (phrase !== state.phrase || dropEdge) {
    if (dropEdge) state.epoch += 1;
    state.phrase = phrase;
    state.paths = createStreamlinePaths(
      options,
      rc.seedOffset + phrase * 101 + state.epoch * 997,
      state.epoch,
      field,
    );
  }
  state.wasDrop = rc.beat.isDrop;
  const reveal = 0.56 + Math.max(0, Math.min(1, rc.beat.build)) * 0.44;
  return state.paths.filter((path) => path.priority <= reveal);
}

export function appendStreamlinePaths(
  ctx: CanvasRenderingContext2D,
  paths: StreamlinePath[],
  mx: number,
  my: number,
  width: number,
  height: number,
): void {
  for (const path of paths) {
    const first = path.points[0];
    ctx.moveTo(mx + first.x * width, my + first.y * height);
    for (let index = 1; index < path.points.length; index++) {
      const point = path.points[index];
      ctx.lineTo(mx + point.x * width, my + point.y * height);
    }
  }
}
