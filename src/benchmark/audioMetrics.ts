import { analyzeAudioBuffer } from '../audio/processing/metering';
import type { AudioQualityReport } from './types';

export function detectNonFiniteSamples(left: Float32Array, right: Float32Array): number {
  let bad = 0;
  for (let i = 0; i < left.length; i++) {
    if (!Number.isFinite(left[i])) bad++;
  }
  for (let i = 0; i < right.length; i++) {
    if (!Number.isFinite(right[i])) bad++;
  }
  return bad;
}

/** Computes energy loss (in dB) when folding stereo L/R down to mono. */
export function measureMonoLossDb(left: Float32Array, right: Float32Array): number {
  const n = Math.min(left.length, right.length);
  if (n === 0) return 0;
  let stereoEnergy = 0;
  let monoEnergy = 0;
  for (let i = 0; i < n; i++) {
    const l = left[i];
    const r = right[i];
    const m = 0.5 * (l + r);
    stereoEnergy += 0.5 * (l * l + r * r);
    monoEnergy += m * m;
  }
  if (stereoEnergy <= 1e-12) return 0;
  if (monoEnergy <= 1e-12) return 60;
  return Number(Math.max(0, 10 * Math.log10(stereoEnergy / monoEnergy)).toFixed(2));
}

/** Measures the longest contiguous silent window below `thresholdLinear`. */
export function measureLongestSilenceSec(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  thresholdLinear = 0.0005
): number {
  const n = Math.min(left.length, right.length);
  let cur = 0;
  let max = 0;
  for (let i = 0; i < n; i++) {
    if (Math.abs(left[i]) < thresholdLinear && Math.abs(right[i]) < thresholdLinear) {
      cur++;
      if (cur > max) max = cur;
    } else {
      cur = 0;
    }
  }
  return Number((max / Math.max(1, sampleRate)).toFixed(3));
}

/**
 * ITU-R BS.1770-4 K-weighted filter coefficients computed at runtime for any
 * sample rate (shelf pre-filter + RLB high-pass stage) for true integrated LUFS
 * and 3-second short-term Loudness Range (LRA) measurements.
 */
function applyKWeighting(input: Float32Array, sampleRate: number): Float32Array {
  const out = new Float32Array(input.length);
  // Stage 1: high-shelf (~+4 dB @ 1681 Hz)
  const f0 = 1681.974450955533;
  const G = 3.999843853973347;
  const Q = 0.7071752369554196;
  const K = Math.tan((Math.PI * f0) / sampleRate);
  const Vh = Math.pow(10, G / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  const a0 = 1 + K / Q + K * K;
  const b0 = (Vh + (Vb * K) / Q + K * K) / a0;
  const b1 = (2 * (K * K - Vh)) / a0;
  const b2 = (Vh - (Vb * K) / Q + K * K) / a0;
  const a1 = (2 * (K * K - 1)) / a0;
  const a2 = (1 - K / Q + K * K) / a0;

  // Stage 2: RLB high-pass (~38 Hz)
  const f1 = 38.13547087602444;
  const Q1 = 0.5003270373238773;
  const K1 = Math.tan((Math.PI * f1) / sampleRate);
  const c0 = 1 + K1 / Q1 + K1 * K1;
  const hb0 = 1 / c0;
  const hb1 = -2 / c0;
  const hb2 = 1 / c0;
  const ha1 = (2 * (K1 * K1 - 1)) / c0;
  const ha2 = (1 - K1 / Q1 + K1 * K1) / c0;

  let sx1 = 0, sx2 = 0, sy1 = 0, sy2 = 0;
  let hx1 = 0, hx2 = 0, hy1 = 0, hy2 = 0;

  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const s = b0 * x + b1 * sx1 + b2 * sx2 - a1 * sy1 - a2 * sy2;
    sx2 = sx1; sx1 = x; sy2 = sy1; sy1 = s;

    const h = hb0 * s + hb1 * hx1 + hb2 * hx2 - ha1 * hy1 - ha2 * hy2;
    hx2 = hx1; hx1 = s; hy2 = hy1; hy1 = h;
    out[i] = h;
  }
  return out;
}

export function measureIntegratedLoudnessLufs(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number
): { integratedLufs: number; loudnessRangeLu: number } {
  const n = Math.min(left.length, right.length);
  if (n === 0) return { integratedLufs: -70, loudnessRangeLu: 0 };

  const kwL = applyKWeighting(left.subarray(0, n), sampleRate);
  const kwR = applyKWeighting(right.subarray(0, n), sampleRate);

  // 400 ms gating blocks with 75% overlap (100 ms hop)
  const blockSize = Math.max(1, Math.round(0.4 * sampleRate));
  const hopSize = Math.max(1, Math.round(0.1 * sampleRate));
  const blockPowers: number[] = [];

  for (let start = 0; start + blockSize <= n; start += hopSize) {
    let sum = 0;
    for (let i = start; i < start + blockSize; i++) {
      sum += kwL[i] * kwL[i] + kwR[i] * kwR[i];
    }
    blockPowers.push(sum / blockSize);
  }

  // Fallback for clips shorter than 400 ms
  if (blockPowers.length === 0) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += kwL[i] * kwL[i] + kwR[i] * kwR[i];
    const pwr = sum / n;
    return {
      integratedLufs: pwr <= 1e-10 ? -70 : Number((-0.691 + 10 * Math.log10(pwr)).toFixed(2)),
      loudnessRangeLu: 0,
    };
  }

  // Absolute gate (-70 LUFS)
  const absGate = Math.pow(10, (-70 + 0.691) / 10);
  const aboveAbs = blockPowers.filter((p) => p > absGate);
  if (aboveAbs.length === 0) return { integratedLufs: -70, loudnessRangeLu: 0 };

  const absMean = aboveAbs.reduce((a, b) => a + b, 0) / aboveAbs.length;
  const relGate = absMean * Math.pow(10, -10 / 10);
  const gated = aboveAbs.filter((p) => p >= relGate);
  const finalMean = gated.length > 0 ? gated.reduce((a, b) => a + b, 0) / gated.length : absMean;
  const integratedLufs = Number((-0.691 + 10 * Math.log10(Math.max(1e-10, finalMean))).toFixed(2));

  // Loudness range (95th - 10th percentile of gated blocks in LU)
  const lufsValues = gated.map((p) => -0.691 + 10 * Math.log10(Math.max(1e-10, p))).sort((a, b) => a - b);
  const lowIdx = Math.floor(lufsValues.length * 0.1);
  const highIdx = Math.min(lufsValues.length - 1, Math.floor(lufsValues.length * 0.95));
  const loudnessRangeLu = lufsValues.length >= 2
    ? Number(Math.max(0, lufsValues[highIdx] - lufsValues[lowIdx]).toFixed(2))
    : 0;

  return { integratedLufs, loudnessRangeLu };
}

/** Runs all Phase 6 technical audio quality checks independently of musical taste. */
export function evaluateAudioQuality(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  opts?: { maxTruePeakDbtp?: number; maxDcOffset?: number; minStereoCorrelation?: number; maxMonoLossDb?: number }
): AudioQualityReport {
  const failures: string[] = [];
  const warnings: string[] = [];
  const nonFiniteSamples = detectNonFiniteSamples(left, right);
  const metering = analyzeAudioBuffer(left, right, sampleRate);
  const monoLossDb = measureMonoLossDb(left, right);
  const longestSilenceSec = measureLongestSilenceSec(left, right, sampleRate);
  const { integratedLufs, loudnessRangeLu } = measureIntegratedLoudnessLufs(left, right, sampleRate);

  const maxTruePeak = opts?.maxTruePeakDbtp ?? -0.5;
  const maxDc = opts?.maxDcOffset ?? 0.01;
  const minCorr = opts?.minStereoCorrelation ?? 0.05;
  const maxMonoLoss = opts?.maxMonoLossDb ?? 6.0;

  if (nonFiniteSamples > 0) failures.push(`Detected ${nonFiniteSamples} NaN/Infinity samples.`);
  if (metering.clippingSamples > 0) failures.push(`Detected ${metering.clippingSamples} clipped samples.`);
  if (metering.truePeakDbfs > maxTruePeak) failures.push(`True peak ${metering.truePeakDbfs} dBTP exceeds ${maxTruePeak} dBTP.`);
  if (Math.abs(metering.dcOffset) > maxDc) failures.push(`DC offset ${metering.dcOffset} exceeds ${maxDc}.`);
  if (integratedLufs < -42) failures.push(`Integrated loudness ${integratedLufs} LUFS indicates near-silent render.`);
  if (monoLossDb > maxMonoLoss) failures.push(`Mono fold-down loss ${monoLossDb} dB exceeds ${maxMonoLoss} dB.`);
  if (metering.stereoCorrelation < minCorr) warnings.push(`Low stereo correlation: ${metering.stereoCorrelation}.`);
  if (longestSilenceSec > 2.0) warnings.push(`Long silence gap detected: ${longestSilenceSec}s.`);

  return {
    passed: failures.length === 0,
    failures,
    warnings,
    metering,
    nonFiniteSamples,
    integratedLufs,
    loudnessRangeLu,
    monoLossDb,
    longestSilenceSec,
  };
}
