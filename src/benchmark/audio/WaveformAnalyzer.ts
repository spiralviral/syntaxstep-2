/**
 * Computes real normalized peak amplitude bins directly from stereo PCM samples.
 * Never fabricates or smooths in fake waveform shapes.
 */
export function computeWaveformPeaks(
  left: Float32Array,
  right: Float32Array,
  binCount = 160
): number[] {
  const n = Math.min(left.length, right.length);
  const bins = Math.max(8, Math.min(1024, Math.floor(binCount)));
  if (n === 0) return new Array<number>(bins).fill(0);

  const peaks = new Array<number>(bins).fill(0);
  for (let b = 0; b < bins; b++) {
    const start = Math.floor((b * n) / bins);
    const end = Math.max(start + 1, Math.floor(((b + 1) * n) / bins));
    let maxAbs = 0;
    for (let i = start; i < end && i < n; i++) {
      const sample = Math.max(Math.abs(left[i]), Math.abs(right[i]));
      if (Number.isFinite(sample) && sample > maxAbs) maxAbs = sample;
    }
    peaks[b] = Number(Math.min(1, maxAbs).toFixed(4));
  }
  return peaks;
}

/** Measures overall stereo peak amplitude in [0, 1] from PCM buffers. */
export function measureBufferPeak(left: Float32Array, right: Float32Array): number {
  const n = Math.min(left.length, right.length);
  let maxAbs = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (Number.isFinite(v) && v > maxAbs) maxAbs = v;
  }
  return maxAbs;
}

/** Measures stereo RMS energy in [0, 1] for a given sample slice. */
export function measureWindowRms(
  left: Float32Array,
  right: Float32Array,
  startSample: number,
  windowSize: number
): number {
  const n = Math.min(left.length, right.length);
  const s = Math.max(0, startSample);
  const e = Math.min(n, s + Math.max(1, windowSize));
  if (e <= s) return 0;
  let sum = 0;
  for (let i = s; i < e; i++) {
    const l = Number.isFinite(left[i]) ? left[i] : 0;
    const r = Number.isFinite(right[i]) ? right[i] : 0;
    sum += 0.5 * (l * l + r * r);
  }
  return Math.sqrt(sum / (e - s));
}
