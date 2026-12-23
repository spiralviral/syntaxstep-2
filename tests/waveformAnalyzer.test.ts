import assert from 'node:assert/strict';
import {
  computeLoudnessMatchPlan,
  computeWaveformPeaks,
  measureBufferPeak,
  measureWindowRms,
} from '../src/benchmark';

// 1. Real PCM waveform peaks match buffer energy
const n = 4800;
const left = new Float32Array(n);
const right = new Float32Array(n);
for (let i = 0; i < n; i++) {
  if (i < n / 2) {
    const s = Math.sin((2 * Math.PI * 220 * i) / 4800) * 0.5;
    left[i] = s;
    right[i] = s * 0.5;
  }
}

const peaks = computeWaveformPeaks(left, right, 32);
assert.equal(peaks.length, 32);
assert.ok(peaks[0] > 0.4 && peaks[0] <= 0.51, `Expected real peak ~0.5, got ${peaks[0]}`);
assert.equal(peaks[31], 0, 'Silent second half must have zero peak.');
assert.ok(Math.abs(measureBufferPeak(left, right) - 0.5) < 0.01);
assert.ok(measureWindowRms(left, right, 0, 1000) > 0.25);
assert.equal(measureWindowRms(left, right, 3000, 1000), 0);

// 2. Loudness matching: composition matches downward safely; production stays unity
const compPlan = computeLoudnessMatchPlan({
  mode: 'composition',
  lufsA: -12,
  lufsB: -16,
  truePeakA: -1,
  truePeakB: -1,
});
assert.equal(compPlan.matched, true);
assert.equal(compPlan.gainDbA, -4);
assert.equal(compPlan.gainDbB, 0);
assert.ok(compPlan.linearA < compPlan.linearB);

const prodPlan = computeLoudnessMatchPlan({
  mode: 'production',
  lufsA: -12,
  lufsB: -16,
});
assert.equal(prodPlan.matched, false);
assert.equal(prodPlan.gainDbA, 0);
assert.equal(prodPlan.gainDbB, 0);
assert.equal(prodPlan.linearA, 1);
assert.equal(prodPlan.linearB, 1);

process.stdout.write('waveformAnalyzer tests passed.\n');
