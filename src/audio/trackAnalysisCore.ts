import { TrackAnalysis } from '../types';
import { analyzeKeyAndLoudness } from './trackKey';
import { createTrackBandFilterbank } from './trackFilterbank';
import { detectTempoMap, interpolateTempoMap } from './tempoMap';

function normalizeBandsWithSharedReference(low: Float32Array, mid: Float32Array, high: Float32Array): void {
  if (!low.length) return;
  const broadband = new Float32Array(low.length);
  for (let i = 0; i < low.length; i++) broadband[i] = Math.sqrt(low[i] ** 2 + mid[i] ** 2 + high[i] ** 2);
  const sorted = broadband.slice();
  sorted.sort();
  const reference = sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * 0.98))];
  if (!Number.isFinite(reference) || reference <= 1e-8) { low.fill(0); mid.fill(0); high.fill(0); return; }
  const inverse = 1 / reference;
  for (let i = 0; i < low.length; i++) {
    low[i] = Math.min(1, low[i] * inverse);
    mid[i] = Math.min(1, mid[i] * inverse);
    high[i] = Math.min(1, high[i] * inverse);
  }
}

function normalizeArray(arr: Float32Array): void {
  let max = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] > max) max = arr[i];
  }
  if (max > 1e-6) {
    const inv = 1 / max;
    for (let i = 0; i < arr.length; i++) arr[i] *= inv;
  }
}

function detectOnsets(flux: Float32Array, hopSec: number): number[] {
  const onsets: number[] = [];
  const win = Math.max(6, Math.round(0.32 / hopSec));
  const minGapFrames = Math.max(4, Math.round(0.075 / hopSec));
  let lastIdx = -minGapFrames;

  for (let i = 2; i < flux.length - 1; i++) {
    const cur = flux[i];
    if (cur < 0.08 || cur < flux[i - 1] || cur < flux[i + 1]) continue;

    const start = Math.max(0, i - win);
    const end = Math.min(flux.length, i + win);
    let sum = 0;
    for (let j = start; j < end; j++) sum += flux[j];
    const localMean = sum / Math.max(1, end - start);

    if (cur > localMean * 1.65 + 0.04 && i - lastIdx >= minGapFrames) {
      onsets.push(Number((i * hopSec).toFixed(3)));
      lastIdx = i;
    }
  }
  return onsets;
}

/**
 * Combined autocorrelation + interval-histogram tempo detector (60–190 BPM).
 */
function detectBpmAndOffset(
  flux: Float32Array, low: Float32Array, hopSec: number, durationSec: number, onsetCount: number
): { bpm: number; confidence: number; offsetSec: number } {
  const none = { bpm: 0, confidence: 0, offsetSec: 0 };
  const n = flux.length;
  if (n < 120 || onsetCount < 6) return none;
  const signal = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) { signal[i] = flux[i] * 0.7 + low[i] * 0.3; mean += signal[i]; }
  mean /= n;
  let power = 0;
  for (let i = 0; i < n; i++) { signal[i] -= mean; power += signal[i] * signal[i]; }
  if (Math.sqrt(power / n) < 0.0015) return none;
  const minLag = Math.max(8, Math.round(60 / 190 / hopSec));
  const maxLag = Math.min(Math.floor(n * 0.45), Math.round(60 / 60 / hopSec));
  if (maxLag <= minLag) return none;
  const ac = new Float32Array(maxLag + 2);
  const segLen = Math.min(n, 9000), segStart = Math.max(0, Math.floor((n - segLen) * 0.25));
  const segEnd = segStart + segLen;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0, leftPower = 0, rightPower = 0;
    for (let i = segStart; i < segEnd - lag; i++) {
      const left = signal[i], right = signal[i + lag];
      sum += left * right; leftPower += left * left; rightPower += right * right;
    }
    const denominator = Math.sqrt(leftPower * rightPower);
    ac[lag] = denominator > 1e-10 ? Math.max(-1, Math.min(1, sum / denominator)) : 0;
  }
  let bestLag = minLag, bestScore = -1, secondScore = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const half = Math.round(lag / 2);
    const score = (ac[lag] + (lag * 2 <= maxLag ? ac[lag * 2] * 0.35 : 0)
      + (half >= minLag ? ac[half] * 0.25 : 0))
      * Math.exp(-(Math.log2((60 / (lag * hopSec)) / 122) ** 2) / (2 * 0.52 ** 2));
    if (score > bestScore) { secondScore = bestScore; bestScore = score; bestLag = lag; }
    else if (score > secondScore && Math.abs(lag - bestLag) > 3) secondScore = score;
  }
  const correlation = ac[bestLag];
  const strength = Math.max(0, Math.min(1, (correlation - 0.08) / 0.5));
  const separation = bestScore > 0 ? Math.max(0, Math.min(1, (bestScore - secondScore) / bestScore)) : 0;
  const confidence = Math.round(35 + strength * 55 + separation * 10);
  if (correlation < 0.16 || confidence < 55) return none;
  const left = ac[Math.max(minLag, bestLag - 1)], centre = ac[bestLag], right = ac[Math.min(maxLag, bestLag + 1)];
  const denominator = left - 2 * centre + right;
  const shift = Math.abs(denominator) > 1e-8 ? Math.max(-0.5, Math.min(0.5, 0.5 * (left - right) / denominator)) : 0;
  let bpm = 60 / ((bestLag + shift) * hopSec);
  while (bpm < 76) bpm *= 2;
  while (bpm > 172) bpm /= 2;
  bpm = Math.round(bpm * 2) / 2;
  const period = 60 / bpm;
  let bestOffset = 0, bestEnergy = -1;
  for (let step = 0; step < 48; step++) {
    const offset = step / 48 * period;
    let energy = 0, count = 0;
    for (let time = offset; time < durationSec - hopSec; time += period) {
      const index = Math.floor(time / hopSec);
      if (index >= 0 && index < n) { energy += low[index] * 0.6 + flux[index] * 0.4; count++; }
    }
    const average = count ? energy / count : 0;
    if (average > bestEnergy) { bestEnergy = average; bestOffset = offset; }
  }
  return { bpm, confidence, offsetSec: Number(bestOffset.toFixed(4)) };
}

function buildBeatGrid(
  durationSec: number,
  bpm: number,
  offsetSec: number,
  low: Float32Array,
  hopSec: number,
  tempoMap: Array<{ timeSec: number; bpm: number }>
): { beats: number[]; downbeats: number[] } {
  const beats: number[] = [];
  let time = offsetSec;
  while (time < durationSec) {
    beats.push(Number(time.toFixed(4)));
    const localBpm = Math.max(40, Math.min(240, interpolateTempoMap(tempoMap, time, bpm)));
    time += 60 / localBpm;
  }

  const phaseEnergy = [0, 0, 0, 0];
  const phaseCount = [0, 0, 0, 0];
  for (let i = 0; i < beats.length; i++) {
    const idx = Math.min(low.length - 1, Math.floor(beats[i] / hopSec));
    phaseEnergy[i % 4] += low[idx];
    phaseCount[i % 4]++;
  }
  let bestPhase = 0;
  let bestAvg = -1;
  for (let p = 0; p < 4; p++) {
    const avg = phaseCount[p] > 0 ? phaseEnergy[p] / phaseCount[p] : 0;
    if (avg > bestAvg) {
      bestAvg = avg;
      bestPhase = p;
    }
  }

  const downbeats: number[] = [];
  for (let i = bestPhase; i < beats.length; i += 4) {
    downbeats.push(beats[i]);
  }
  return { beats, downbeats };
}

function detectDrops(
  low: Float32Array,
  mid: Float32Array,
  high: Float32Array,
  hopSec: number,
  durationSec: number
): number[] {
  const n = low.length;
  const winBack = Math.round(6.0 / hopSec);
  const winFwd = Math.round(2.0 / hopSec);
  const minGap = Math.round(8.0 / hopSec);
  const drops: number[] = [];

  if (n < winBack + winFwd + 10) return drops;

  const energy = new Float32Array(n);
  for (let i = 0; i < n; i++) energy[i] = Math.sqrt(low[i] ** 2 + mid[i] ** 2 + high[i] ** 2);

  const scores: Array<{ idx: number; surge: number }> = [];
  for (let i = winBack; i < n - winFwd; i += 4) {
    let before = 0;
    for (let j = i - winBack; j < i; j += 4) before += energy[j];
    let after = 0;
    for (let j = i; j < i + winFwd; j += 4) after += energy[j];
    const bAvg = before / Math.max(1, winBack / 4);
    const aAvg = after / Math.max(1, winFwd / 4);
    const surge = aAvg - bAvg * 1.18;
    if (surge > 0.14 && aAvg > 0.42) {
      scores.push({ idx: i, surge });
    }
  }

  scores.sort((a, b) => b.surge - a.surge);
  for (const s of scores) {
    if (drops.length >= 12) break;
    const t = s.idx * hopSec;
    if (t < 2 || t > durationSec - 2) continue;
    const tooClose = drops.some((existing) => Math.abs(existing - t) < minGap * hopSec);
    if (!tooClose) drops.push(Number(t.toFixed(3)));
  }
  return drops.sort((a, b) => a - b);
}

/**
 * Pure PCM track analyzer safe to execute inside a Web Worker or Node tests.
 */
export function analyzePcmSamples(
  ch0: Float32Array,
  ch1: Float32Array,
  sampleRate: number,
  durationSec: number,
  channels: number,
  fileName: string,
  onProgress?: (pct: number, stage: string) => void
): TrackAnalysis {
  const totalSamples = ch0.length;

  onProgress?.(18, 'Mixing channels');
  const mono = new Float32Array(totalSamples);
  let stereoPeak = 0;
  let sumSq = 0;

  for (let i = 0; i < totalSamples; i++) {
    const l = ch0[i];
    const r = ch1[i];
    const m = (l + r) * 0.5;
    mono[i] = m;
    const ap = Math.max(Math.abs(l), Math.abs(r));
    if (ap > stereoPeak) stereoPeak = ap;
    sumSq += m * m;
  }
  const rmsLinear = Math.sqrt(sumSq / Math.max(1, totalSamples));

  onProgress?.(38, 'Separating frequency bands');

  const hopSamples = Math.max(128, Math.round(sampleRate * 0.01));
  const hopSec = hopSamples / sampleRate;
  const frameCount = Math.max(1, Math.floor(totalSamples / hopSamples));

  const frameLow = new Float32Array(frameCount);
  const frameMid = new Float32Array(frameCount);
  const frameHigh = new Float32Array(frameCount);
  const frameFlux = new Float32Array(frameCount);

  const filterbank = createTrackBandFilterbank(sampleRate);
  const bandSample = new Float64Array(3);
  let prevLow = 0;
  let prevMid = 0;
  let prevHigh = 0;

  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSamples;
    const end = Math.min(totalSamples, start + hopSamples);
    let eLow = 0;
    let eMid = 0;
    let eHigh = 0;

    for (let i = start; i < end; i++) {
      filterbank.processSample(mono[i], bandSample);
      const bLow = bandSample[0];
      const bMid = bandSample[1];
      const bHigh = bandSample[2];
      eLow += bLow * bLow;
      eMid += bMid * bMid;
      eHigh += bHigh * bHigh;
    }

    const inv = 1 / Math.max(1, end - start);
    const lRms = Math.sqrt(eLow * inv);
    const mRms = Math.sqrt(eMid * inv);
    const hRms = Math.sqrt(eHigh * inv);
    frameLow[f] = lRms;
    frameMid[f] = mRms;
    frameHigh[f] = hRms;

    const dL = Math.max(0, lRms - prevLow);
    const dM = Math.max(0, mRms - prevMid);
    const dH = Math.max(0, hRms - prevHigh);
    frameFlux[f] = dL * 0.55 + dM * 0.3 + dH * 0.15;
    prevLow = lRms;
    prevMid = mRms;
    prevHigh = hRms;
  }

  normalizeBandsWithSharedReference(frameLow, frameMid, frameHigh);
  normalizeArray(frameFlux);

  onProgress?.(60, 'Detecting BPM & beat grid');

  const onsets = detectOnsets(frameFlux, hopSec);
  const { bpm, confidence: bpmConfidence, offsetSec: beatOffsetSec } = detectBpmAndOffset(frameFlux, frameLow, hopSec, durationSec, onsets.length);
  onProgress?.(68, 'Detecting tempo changes');
  const hasReliableBeat = bpmConfidence >= 55 && bpm > 0;
  const tempoMap = hasReliableBeat ? detectTempoMap(frameFlux, frameLow, hopSec, durationSec, bpm) : [];
  const { beats, downbeats } = hasReliableBeat
    ? buildBeatGrid(durationSec, bpm, beatOffsetSec, frameLow, hopSec, tempoMap)
    : { beats: [], downbeats: [] };
  const drops = detectDrops(frameLow, frameMid, frameHigh, hopSec, durationSec);

  onProgress?.(80, 'Estimating key & dynamics');

  const tonal = analyzeKeyAndLoudness(mono, sampleRate, stereoPeak, rmsLinear);

  const overviewBins = 300;
  const waveformPeaks = new Float32Array(overviewBins);
  const lowTimeline = new Float32Array(overviewBins);
  const midTimeline = new Float32Array(overviewBins);
  const highTimeline = new Float32Array(overviewBins);

  const samplesPerBin = Math.max(1, Math.floor(totalSamples / overviewBins));
  const framesPerBin = Math.max(1, frameCount / overviewBins);

  for (let b = 0; b < overviewBins; b++) {
    const sStart = b * samplesPerBin;
    const sEnd = Math.min(totalSamples, sStart + samplesPerBin);
    let maxAbs = 0;
    const stride = Math.max(1, Math.floor((sEnd - sStart) / 256));
    for (let i = sStart; i < sEnd; i += stride) {
      const av = Math.abs(mono[i]);
      if (av > maxAbs) maxAbs = av;
    }
    waveformPeaks[b] = maxAbs;

    const fStart = Math.floor(b * framesPerBin);
    const fEnd = Math.min(frameCount, Math.max(fStart + 1, Math.floor((b + 1) * framesPerBin)));
    let lSum = 0;
    let mSum = 0;
    let hSum = 0;
    for (let j = fStart; j < fEnd; j++) {
      lSum += frameLow[j];
      mSum += frameMid[j];
      hSum += frameHigh[j];
    }
    const fInv = 1 / Math.max(1, fEnd - fStart);
    lowTimeline[b] = lSum * fInv;
    midTimeline[b] = mSum * fInv;
    highTimeline[b] = hSum * fInv;
  }

  normalizeArray(waveformPeaks);
  onProgress?.(100, 'Ready');

  return {
    fileName,
    durationSec,
    sampleRate,
    channels,
    bpm,
    bpmConfidence,
    tempoMap,
    beatOffsetSec,
    beats,
    downbeats,
    onsets,
    drops,
    key: tonal.key,
    scale: tonal.scale,
    keyConfidence: tonal.keyConfidence,
    rmsDb: tonal.rmsDb,
    peakDb: tonal.peakDb,
    crestFactorDb: tonal.crestFactorDb,
    spectralCentroidAvg: tonal.spectralCentroidAvg,
    waveformPeaks,
    lowTimeline,
    midTimeline,
    highTimeline,
    hopSec,
    frameLow,
    frameMid,
    frameHigh,
    frameFlux,
  };
}
