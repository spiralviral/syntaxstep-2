export interface AudioMeteringReport {
  samplePeakLinear: number;
  samplePeakDbfs: number;
  truePeakDbfs: number;
  rmsDbfs: number;
  crestFactorDb: number;
  dcOffset: number;
  stereoCorrelation: number;
  clippingSamples: number;
  bandEnergy: {
    low: number;
    mid: number;
    high: number;
  };
}

function linearToDbfs(linear: number): number {
  if (!Number.isFinite(linear) || linear <= 1e-8) return -120;
  return Number((20 * Math.log10(linear)).toFixed(2));
}

export function dbfsToLinear(dbfs: number): number {
  return Math.pow(10, dbfs / 20);
}

/** 4x cubic-interpolated true-peak estimate catching inter-sample overs. */
export function measureTruePeakLinear(left: Float32Array, right: Float32Array): number {
  let peak = 0;
  const check = (ch: Float32Array) => {
    const n = ch.length;
    for (let i = 0; i < n; i++) {
      const s = Math.abs(ch[i]);
      if (s > peak) peak = s;
      if (i >= 1 && i < n - 2) {
        const y0 = ch[i - 1];
        const y1 = ch[i];
        const y2 = ch[i + 1];
        const y3 = ch[i + 2];
        for (const t of [0.25, 0.5, 0.75]) {
          const a = -0.5 * y0 + 1.5 * y1 - 1.5 * y2 + 0.5 * y3;
          const b = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
          const c = -0.5 * y0 + 0.5 * y2;
          const interp = Math.abs(((a * t + b) * t + c) * t + y1);
          if (interp > peak) peak = interp;
        }
      }
    }
  };
  check(left);
  check(right);
  return peak;
}

/** Measures normalized Pearson stereo correlation [-1..+1] (1 = mono, 0 = uncorrelated, <0 = phase issues). */
export function measureStereoCorrelation(left: Float32Array, right: Float32Array): number {
  const n = Math.min(left.length, right.length);
  if (n === 0) return 1;
  let sumLR = 0;
  let sumLL = 0;
  let sumRR = 0;
  for (let i = 0; i < n; i++) {
    const l = left[i];
    const r = right[i];
    sumLR += l * r;
    sumLL += l * l;
    sumRR += r * r;
  }
  const denom = Math.sqrt(sumLL * sumRR);
  if (denom <= 1e-12) return 1;
  return Number(Math.max(-1, Math.min(1, sumLR / denom)).toFixed(3));
}

/** Estimates coarse low/mid/high spectral balance using lightweight 1-pole crossover filters. */
export function measureBandEnergy(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number
): { low: number; mid: number; high: number } {
  const n = Math.min(left.length, right.length);
  if (n === 0) return { low: 0, mid: 0, high: 0 };
  const alphaLow = Math.exp((-2 * Math.PI * 220) / sampleRate);
  const alphaHigh = Math.exp((-2 * Math.PI * 3500) / sampleRate);
  let lpLow = 0;
  let lpHigh = 0;
  let eLow = 0;
  let eMid = 0;
  let eHigh = 0;

  for (let i = 0; i < n; i++) {
    const mono = 0.5 * (left[i] + right[i]);
    lpLow = alphaLow * lpLow + (1 - alphaLow) * mono;
    lpHigh = alphaHigh * lpHigh + (1 - alphaHigh) * mono;
    const low = lpLow;
    const high = mono - lpHigh;
    const mid = lpHigh - lpLow;
    eLow += low * low;
    eMid += mid * mid;
    eHigh += high * high;
  }
  const total = Math.max(1e-12, eLow + eMid + eHigh);
  return {
    low: Number((eLow / total).toFixed(3)),
    mid: Number((eMid / total).toFixed(3)),
    high: Number((eHigh / total).toFixed(3)),
  };
}

/** Computes a comprehensive technical metering report for a stereo PCM buffer. */
export function analyzeAudioBuffer(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number
): AudioMeteringReport {
  const n = Math.min(left.length, right.length);
  let samplePeakLinear = 0;
  let sumSq = 0;
  let sumDc = 0;
  let clippingSamples = 0;

  for (let i = 0; i < n; i++) {
    const l = left[i];
    const r = right[i];
    const al = Math.abs(l);
    const ar = Math.abs(r);
    if (al > samplePeakLinear) samplePeakLinear = al;
    if (ar > samplePeakLinear) samplePeakLinear = ar;
    if (al >= 0.9999) clippingSamples++;
    if (ar >= 0.9999) clippingSamples++;
    sumSq += 0.5 * (l * l + r * r);
    sumDc += 0.5 * (l + r);
  }

  const rmsLinear = n > 0 ? Math.sqrt(sumSq / n) : 0;
  const truePeakLinear = measureTruePeakLinear(left, right);
  const samplePeakDbfs = linearToDbfs(samplePeakLinear);
  const truePeakDbfs = linearToDbfs(truePeakLinear);
  const rmsDbfs = linearToDbfs(rmsLinear);
  const crestFactorDb = Number(Math.max(0, samplePeakDbfs - rmsDbfs).toFixed(2));
  const dcOffset = n > 0 ? Number((sumDc / n).toFixed(5)) : 0;

  return {
    samplePeakLinear: Number(samplePeakLinear.toFixed(5)),
    samplePeakDbfs,
    truePeakDbfs,
    rmsDbfs,
    crestFactorDb,
    dcOffset,
    stereoCorrelation: measureStereoCorrelation(left, right),
    clippingSamples,
    bandEnergy: measureBandEnergy(left, right, sampleRate),
  };
}
