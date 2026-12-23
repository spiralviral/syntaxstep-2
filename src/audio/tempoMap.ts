import type { TempoPoint } from '../types';

function estimateWindowBpm(
  flux: Float32Array,
  low: Float32Array,
  startFrame: number,
  endFrame: number,
  hopSec: number
): number | null {
  const length = endFrame - startFrame;
  if (length < Math.round(6 / hopSec)) return null;
  const signal = new Float32Array(length);
  let mean = 0;
  for (let i = 0; i < length; i++) {
    signal[i] = flux[startFrame + i] * 0.7 + low[startFrame + i] * 0.3;
    mean += signal[i];
  }
  mean /= length;
  for (let i = 0; i < length; i++) signal[i] = Math.max(0, signal[i] - mean * 0.65);

  const minLag = Math.max(8, Math.round(60 / 190 / hopSec));
  const maxLag = Math.min(Math.floor(length * 0.45), Math.round(60 / 60 / hopSec));
  if (maxLag <= minLag) return null;
  const scores = new Float32Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < length - lag; i++) sum += signal[i] * signal[i + lag];
    const candidateBpm = 60 / (lag * hopSec);
    const distance = Math.log2(candidateBpm / 122);
    const weight = Math.exp(-(distance * distance) / (2 * 0.52 * 0.52));
    scores[lag] = (sum / Math.max(1, length - lag)) * weight;
  }

  let bestLag = minLag;
  let bestScore = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const score = scores[lag] +
      (lag * 2 <= maxLag ? scores[lag * 2] * 0.35 : 0) +
      (Math.round(lag / 2) >= minLag ? scores[Math.round(lag / 2)] * 0.25 : 0);
    if (score > bestScore) { bestScore = score; bestLag = lag; }
  }
  const left = scores[Math.max(minLag, bestLag - 1)];
  const centre = scores[bestLag];
  const right = scores[Math.min(maxLag, bestLag + 1)];
  const denominator = left - 2 * centre + right;
  const shift = Math.abs(denominator) > 1e-8
    ? Math.max(-0.5, Math.min(0.5, 0.5 * (left - right) / denominator))
    : 0;
  let bpm = 60 / ((bestLag + shift) * hopSec);
  while (bpm < 76) bpm *= 2;
  while (bpm > 172) bpm /= 2;
  return Number((Math.round(bpm * 2) / 2).toFixed(1));
}

/** Tempo points are breakpoints: their BPM remains active until the next point. */
export function interpolateTempoMap(map: TempoPoint[], timeSec: number, fallbackBpm: number): number {
  if (!map.length) return fallbackBpm;
  let active = map[0].bpm;
  for (let i = 1; i < map.length; i++) {
    if (timeSec < map[i].timeSec) break;
    active = map[i].bpm;
  }
  return active;
}

/** Overlapping eight-second windows capture sustained tempo changes; a median filter rejects isolated errors. */
export function detectTempoMap(
  flux: Float32Array,
  low: Float32Array,
  hopSec: number,
  durationSec: number,
  fallbackBpm: number
): TempoPoint[] {
  const windowFrames = Math.round(8 / hopSec);
  const stepFrames = Math.round(4 / hopSec);
  if (durationSec < 16 || flux.length < windowFrames) return [{ timeSec: 0, bpm: fallbackBpm }];
  const starts: number[] = [];
  for (let start = 0; start + windowFrames <= flux.length; start += stepFrames) starts.push(start);
  const lastStart = Math.max(0, flux.length - windowFrames);
  if (!starts.length || starts[starts.length - 1] !== lastStart) starts.push(lastStart);
  const estimates = starts.map((start) => ({
    timeSec: Math.min(durationSec, (start + windowFrames * 0.5) * hopSec),
    bpm: estimateWindowBpm(flux, low, start, start + windowFrames, hopSec),
  })).filter((point): point is { timeSec: number; bpm: number } => point.bpm !== null);
  if (estimates.length < 2) return [{ timeSec: 0, bpm: fallbackBpm }];
  const smoothed = estimates.map((_, index) => {
    const values = estimates.slice(Math.max(0, index - 1), Math.min(estimates.length, index + 2))
      .map((point) => point.bpm).sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  });
  if (Math.max(...smoothed) - Math.min(...smoothed) < 4.5) return [{ timeSec: 0, bpm: fallbackBpm }];
  // Keep only sustained changes (two adjacent windows agree) rather than emitting
  // a noisy tempo point every four seconds. Window centres lag a true change by ~4s.
  const map: TempoPoint[] = [{ timeSec: 0, bpm: smoothed[0] }];
  let activeBpm = smoothed[0];
  for (let index = 1; index < smoothed.length - 1; index++) {
    const candidate = smoothed[index];
    const confirmation = smoothed[index + 1];
    const sustained =
      Math.abs(candidate - activeBpm) >= 3.5 &&
      Math.abs(confirmation - candidate) <= 2.5 &&
      Math.abs(confirmation - activeBpm) >= 3.5;
    if (!sustained) continue;
    const changeSec = Math.max(map[map.length - 1].timeSec + 0.25, estimates[index].timeSec - 4);
    if (changeSec < durationSec) {
      map.push({ timeSec: Number(changeSec.toFixed(3)), bpm: candidate });
      activeBpm = candidate;
      index++;
    }
  }
  return map;
}
