import type { StyleRenderCtx } from './types';
import { hash2 } from './types';

export interface DatamoshFallbackState {
  seed: number;
  width: number;
  height: number;
  initialized: boolean;
  sourceCanvas: HTMLCanvasElement;
  previousSourceCanvas: HTMLCanvasElement;
  previousOutputCanvas: HTMLCanvasElement;
  sourceContext: CanvasRenderingContext2D;
  previousSourceContext: CanvasRenderingContext2D;
  previousOutputContext: CanvasRenderingContext2D;
}

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  return context ? [canvas, context] : null;
}

function luminance(data: Uint8ClampedArray, width: number, x: number, y: number): number {
  const height = data.length / (width * 4);
  const px = Math.max(0, Math.min(width - 1, x));
  const py = Math.max(0, Math.min(height - 1, y));
  const index = (py * width + px) * 4;
  return (data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114) / 255;
}

export interface DatamoshMotionEstimate { dx: number; dy: number; score: number; }

export function estimateDatamoshMotion(
  current: Uint8ClampedArray,
  previous: Uint8ClampedArray,
  width: number,
  height: number,
  centerX: number,
  centerY: number,
  blockWidth: number,
  blockHeight: number,
): DatamoshMotionEstimate {
  const currentCenter = luminance(current, width, centerX, centerY);
  const patchX = Math.max(1, Math.floor(blockWidth * 0.18));
  const patchY = Math.max(1, Math.floor(blockHeight * 0.18));
  const nowX = luminance(current, width, centerX + patchX, centerY);
  const nowY = luminance(current, width, centerX, centerY + patchY);
  let bestScore = Number.POSITIVE_INFINITY;
  let bestX = 0;
  let bestY = 0;
  for (let sy = -2; sy <= 2; sy++) {
    for (let sx = -2; sx <= 2; sx++) {
      const dx = Math.round(sx * blockWidth * 0.34);
      const dy = Math.round(sy * blockHeight * 0.34);
      const px = Math.max(0, Math.min(width - 1, centerX + dx));
      const py = Math.max(0, Math.min(height - 1, centerY + dy));
      const center = luminance(previous, width, px, py);
      const gx = luminance(previous, width, px + patchX, py);
      const gy = luminance(previous, width, px, py + patchY);
      const score = Math.abs(currentCenter - center) * 0.56
        + Math.abs((nowX - currentCenter) - (gx - center)) * 0.22
        + Math.abs((nowY - currentCenter) - (gy - center)) * 0.22;
      if (score < bestScore) { bestScore = score; bestX = dx; bestY = dy; }
    }
  }
  return { dx: bestX, dy: bestY, score: bestScore };
}

/** CPU fallback: patch matching plus persistent previous-output smears at a bounded working resolution. */
export function drawTrueDatamoshFallback(
  rc: StyleRenderCtx,
  holder: { fallback: DatamoshFallbackState | null },
): void {
  if (typeof document === 'undefined') return;
  const { ctx, mx, my, w, h, seedOffset } = rc;
  const scale = Math.min(1, 640 / Math.max(w, h));
  const width = Math.max(96, Math.round(w * scale));
  const height = Math.max(96, Math.round(h * scale));
  let state = holder.fallback;
  if (!state || state.seed !== seedOffset || state.width !== width || state.height !== height) {
    const source = createCanvas(width, height);
    const previousSource = createCanvas(width, height);
    const previousOutput = createCanvas(width, height);
    if (!source || !previousSource || !previousOutput) return;
    state = {
      seed: seedOffset, width, height, initialized: false,
      sourceCanvas: source[0], sourceContext: source[1],
      previousSourceCanvas: previousSource[0], previousSourceContext: previousSource[1],
      previousOutputCanvas: previousOutput[0], previousOutputContext: previousOutput[1],
    };
    holder.fallback = state;
  }

  state.sourceContext.clearRect(0, 0, width, height);
  state.sourceContext.drawImage(ctx.canvas, mx, my, w, h, 0, 0, width, height);
  const current = state.sourceContext.getImageData(0, 0, width, height);
  if (!state.initialized) {
    state.previousSourceContext.drawImage(state.sourceCanvas, 0, 0);
    state.previousOutputContext.drawImage(state.sourceCanvas, 0, 0);
    state.initialized = true;
    return;
  }
  const previous = state.previousSourceContext.getImageData(0, 0, width, height);
  const cols = 16;
  const rows = 12;
  const blockWidth = Math.ceil(width / cols);
  const blockHeight = Math.ceil(height / rows);
  const destScaleX = w / width;
  const destScaleY = h / height;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = Math.min(width - 1, col * blockWidth);
      const y = Math.min(height - 1, row * blockHeight);
      const cx = Math.min(width - 1, x + Math.floor(blockWidth * 0.5));
      const cy = Math.min(height - 1, y + Math.floor(blockHeight * 0.5));
      const estimate = estimateDatamoshMotion(
        current.data, previous.data, width, height, cx, cy, blockWidth, blockHeight,
      );
      const bestX = estimate.dx;
      const bestY = estimate.dy;
      const bestScore = estimate.score;
      const confidence = Math.max(0, Math.min(1, 1 - bestScore * 4.2));
      const blockW = Math.min(blockWidth, width - x);
      const blockH = Math.min(blockHeight, height - y);
      const sourceX = Math.max(0, Math.min(width - blockW, x + bestX));
      const sourceY = Math.max(0, Math.min(height - blockH, y + bestY));
      const shiftX = bestX * destScaleX * (1.4 + confidence * 1.2);
      const shiftY = bestY * destScaleY * (1.1 + confidence * 0.8);
      const hash = hash2(col, row, seedOffset + Math.floor(rc.phase * 0.2));
      ctx.globalAlpha = 0.34 + confidence * 0.48;
      ctx.drawImage(
        state.previousOutputCanvas, sourceX, sourceY, blockW, blockH,
        mx + x * destScaleX + shiftX, my + y * destScaleY + shiftY,
        blockW * destScaleX * (hash > 0.82 ? 1.9 : 1.28), blockH * destScaleY,
      );
      if (hash > 0.91) {
        ctx.globalAlpha = 0.72;
        ctx.drawImage(
          state.previousOutputCanvas, sourceX, sourceY, blockW, blockH,
          mx + x * destScaleX - shiftX * 1.8, my + y * destScaleY,
          blockW * destScaleX * 2.2, blockH * destScaleY * 0.72,
        );
      }
    }
  }
  ctx.restore();

  state.previousOutputContext.clearRect(0, 0, width, height);
  state.previousOutputContext.drawImage(ctx.canvas, mx, my, w, h, 0, 0, width, height);
  state.previousSourceContext.clearRect(0, 0, width, height);
  state.previousSourceContext.drawImage(state.sourceCanvas, 0, 0);
}
