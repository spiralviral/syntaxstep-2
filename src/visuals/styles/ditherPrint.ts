import { hash2 } from './types';
import type { StyleRenderCtx } from './types';

export interface DitherConfig {
  step: number;
  dotScale: number;
  pattern: 0 | 1;
  build: number;
}

interface DitherState { pattern: 0 | 1; wasDrop: boolean; }

const makeBayer = (size: number): number[][] => {
  let matrix = [[0]];
  while (matrix.length < size) {
    const n = matrix.length;
    const next = Array.from({ length: n * 2 }, () => Array<number>(n * 2).fill(0));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const value = matrix[y][x] * 4;
      next[y][x] = value;
      next[y][x + n] = value + 2;
      next[y + n][x] = value + 3;
      next[y + n][x + n] = value + 1;
    }
    matrix = next;
  }
  return matrix;
};

const BAYER4 = makeBayer(4);
const BAYER8 = makeBayer(8);

export function getDitherConfig(rc: StyleRenderCtx, baseStep: number, minStep = 3): DitherConfig {
  const state = rc.memory(() => ({ pattern: 0 as 0 | 1, wasDrop: false })) as DitherState;
  if (rc.beat.isDrop && !state.wasDrop) state.pattern = state.pattern === 0 ? 1 : 0;
  state.wasDrop = rc.beat.isDrop;
  const build = Math.max(0, Math.min(1, rc.beat.build));
  const portrait = rc.composition?.profile.layout === 'portrait';
  const step = Math.max(minStep * rc.s, baseStep * rc.s * (portrait ? 0.92 : 1) / (1 + build * 1.55));
  const dotScale = 0.58 + Math.max(0, Math.min(1, rc.motion.bass)) * 0.52;
  return { step, dotScale, pattern: state.pattern, build };
}

export function orderedThreshold(x: number, y: number, pattern: 0 | 1, seed = 0): number {
  const matrix = pattern === 0 ? BAYER4 : BAYER8;
  const size = matrix.length;
  const offsetX = Math.floor(hash2(seed, 1, 73) * size);
  const offsetY = Math.floor(hash2(seed, 2, 73) * size);
  return (matrix[(y + offsetY) & (size - 1)][(x + offsetX) & (size - 1)] + 0.5) / (size * size);
}

/** Deterministic serpentine Floyd-Steinberg or Atkinson error diffusion. */
export function diffuseGrid(values: Float32Array, cols: number, rows: number, method: 'atkinson' | 'floyd'): Uint8Array {
  const work = values.slice();
  const output = new Uint8Array(cols * rows);
  const add = (x: number, y: number, error: number, weight: number): void => {
    if (x >= 0 && x < cols && y >= 0 && y < rows) work[y * cols + x] += error * weight;
  };
  for (let y = 0; y < rows; y++) {
    const reverse = method === 'floyd' && (y & 1) === 1;
    for (let step = 0; step < cols; step++) {
      const x = reverse ? cols - 1 - step : step;
      const index = y * cols + x;
      const old = Math.max(0, Math.min(1, work[index]));
      const quantized = old >= 0.5 ? 1 : 0;
      output[index] = quantized;
      const error = old - quantized;
      if (method === 'atkinson') {
        const direction = reverse ? -1 : 1;
        const weight = error / 8;
        add(x + direction, y, weight, 1);
        add(x + direction * 2, y, weight, 1);
        add(x - direction, y + 1, weight, 1);
        add(x, y + 1, weight, 1);
        add(x + direction, y + 1, weight, 1);
        add(x, y + 2, weight, 1);
      } else {
        const direction = reverse ? -1 : 1;
        add(x + direction, y, error, 7 / 16);
        add(x - direction, y + 1, error, 3 / 16);
        add(x, y + 1, error, 5 / 16);
        add(x + direction, y + 1, error, 1 / 16);
      }
    }
  }
  return output;
}
