import assert from 'node:assert/strict';
import {
  buildEffectiveBeatGrid,
  getTrackBeatPosition,
  resolveDownbeatPhase,
} from '../src/audio/beatTimeline';
import { analyzePcmSamples } from '../src/audio/trackAnalysisCore';
import {
  CAPTURE_WAVE_SAMPLES,
  FULL_WAVE_SAMPLES,
  MAX_LOGGED_FRAMES,
  compactAudioFrame,
  expandAudioFrame,
} from '../src/utils/renderVideo';
import { detectDrumHits } from '../src/visuals/engine';
import type { TrackAnalysis } from '../src/types';

// 1. Authoritative downbeat preservation across 0.5x, 1x, and 2x with non-zero phase (beat index 2)
const baseAnalysis: TrackAnalysis = {
  fileName: 'phase-test.wav',
  durationSec: 16,
  sampleRate: 44100,
  channels: 2,
  bpm: 120,
  bpmConfidence: 95,
  beatOffsetSec: 0,
  beats: Array.from({ length: 32 }, (_, i) => Number((i * 0.5).toFixed(4))),
  downbeats: [1.0, 3.0, 5.0, 7.0, 9.0, 11.0, 13.0, 15.0],
  onsets: [],
  drops: [],
  key: 'C',
  scale: 'minor',
  keyConfidence: 70,
  rmsDb: -12,
  peakDb: -1,
  crestFactorDb: 11,
  spectralCentroidAvg: 1200,
  waveformPeaks: new Float32Array(300),
  lowTimeline: new Float32Array(300),
  midTimeline: new Float32Array(300),
  highTimeline: new Float32Array(300),
  hopSec: 0.01,
  frameLow: new Float32Array(1600),
  frameMid: new Float32Array(1600),
  frameHigh: new Float32Array(1600),
  frameFlux: new Float32Array(1600),
};

assert.equal(resolveDownbeatPhase(baseAnalysis), 2);

for (const mult of [0.5, 1, 2] as const) {
  const grid = buildEffectiveBeatGrid(baseAnalysis, mult);
  const expectedBpm = 120 * mult;
  const expectedBeatsPerBar = mult === 0.5 ? 2 : mult === 2 ? 8 : 4;
  assert.equal(grid.effectiveBpm, expectedBpm);
  assert.equal(grid.beatsPerBar, expectedBeatsPerBar);

  // Every generated downbeat timestamp must match analysis.downbeats identically (no skipped or invented bars!)
  assert.deepEqual(
    grid.downbeats,
    baseAnalysis.downbeats,
    `Downbeat timestamps must not change at ${mult}x`
  );

  // Count of flagged downbeats on the effective beat grid must equal detected downbeats
  const flaggedTimestamps = grid.downbeatBeatIndices.map((idx) => grid.beats[idx]);
  assert.deepEqual(
    flaggedTimestamps,
    baseAnalysis.downbeats,
    `Mapped downbeat indices must land on exact detected downbeats at ${mult}x`
  );

  // Pickup beat BEFORE first detected downbeat (0.0s..0.99s) must NOT report beatInBar === 1 or isDownbeat === true
  const pickup = getTrackBeatPosition(grid, 0.1);
  assert.equal(pickup.isDownbeat, false, `Pickup at ${mult}x must not be a downbeat`);
  assert.notEqual(pickup.beatInBar, 1, `Pickup at ${mult}x must not report beat 1`);

  // Every detected downbeat must report beatInBar === 1, isDownbeat === true, and strictly matching barNumber
  for (let barIdx = 0; barIdx < baseAnalysis.downbeats.length; barIdx++) {
    const t = baseAnalysis.downbeats[barIdx];
    const pos = getTrackBeatPosition(grid, t + 0.01);
    assert.equal(pos.isDownbeat, true, `Bar ${barIdx + 1} at ${mult}x must fire isDownbeat`);
    assert.equal(pos.barNumber, barIdx + 1, `Bar number mismatch at ${mult}x`);
    assert.equal(pos.beatInBar, 1, `Beat-in-bar must be 1 on downbeat at ${mult}x`);
  }

  // Midway between bar 1 (1.0s) and bar 2 (3.0s) at 2.0s must NEVER fire isDownbeat even at 0.5x or 2x
  const midBar = getTrackBeatPosition(grid, 2.05);
  assert.equal(midBar.isDownbeat, false, `Mid-bar 2.05s must not be a downbeat at ${mult}x`);
  assert.equal(midBar.barNumber, 1, `Mid-bar 2.05s must remain in bar 1 at ${mult}x`);
  assert.equal(
    midBar.beatInBar,
    mult === 0.5 ? 2 : mult === 2 ? 5 : 3,
    `Unexpected beatInBar at 2.05s for ${mult}x`
  );
}

// 2. Also verify a second non-zero phase (beat index 1) at all multipliers
const phase1Analysis: TrackAnalysis = {
  ...baseAnalysis,
  downbeats: [0.5, 2.5, 4.5, 6.5, 8.5, 10.5, 12.5, 14.5],
};
assert.equal(resolveDownbeatPhase(phase1Analysis), 1);
for (const mult of [0.5, 1, 2] as const) {
  const grid = buildEffectiveBeatGrid(phase1Analysis, mult);
  assert.deepEqual(grid.downbeats, phase1Analysis.downbeats);
  const flaggedTimestamps = grid.downbeatBeatIndices.map((idx) => grid.beats[idx]);
  assert.deepEqual(flaggedTimestamps, phase1Analysis.downbeats);
}

// 3. Synthetic 120 BPM PCM analysis sanity check
const sr = 22050;
const dur = 12;
const pcm = new Float32Array(sr * dur);
for (let b = 0; b < 24; b++) {
  const start = Math.floor(b * 0.5 * sr);
  const amp = b % 4 === 0 ? 0.95 : 0.5;
  for (let k = 0; k < Math.floor(0.12 * sr) && start + k < pcm.length; k++) {
    const t = k / sr;
    pcm[start + k] += amp * Math.exp(-t * 28) * Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-t * 40)) * t);
  }
}
const analyzed = analyzePcmSamples(pcm, pcm, sr, dur, 2, 'synthetic-120.wav');
assert.ok(Math.abs(analyzed.bpm - 120) <= 2, `Expected ~120 BPM, got ${analyzed.bpm}`);
assert.ok(analyzed.beats.length >= 20);
assert.ok(analyzed.downbeats.length >= 4);

// 4. Compact frame quantization, bounded memory cap, and drum hit detection parity
const left = new Float32Array(new ArrayBuffer(FULL_WAVE_SAMPLES * 4));
const right = new Float32Array(new ArrayBuffer(FULL_WAVE_SAMPLES * 4));
const spec = new Uint8Array(new ArrayBuffer(256));
for (let i = 0; i < FULL_WAVE_SAMPLES; i++) {
  left[i] = Math.sin((i / FULL_WAVE_SAMPLES) * Math.PI * 6) * 0.8;
  right[i] = Math.cos((i / FULL_WAVE_SAMPLES) * Math.PI * 6) * 0.6;
}
for (let i = 0; i < 256; i++) spec[i] = i;
const rawFrame = {
  leftTime: left,
  rightTime: right,
  spectrum: spec,
  peakLevel: 0.8,
  rmsLevel: 0.4,
  subEnergy: 0.5,
  midEnergy: 0.3,
  highEnergy: 0.2,
  spectralCentroid: 0.5,
  spectralFlatness: 0.2,
  zeroCrossingRate: 0.1,
  phaseCorrelation: 0.7,
  clickPulse: 0.65,
  tonePulse: 0.2,
  noisePulse: 0.1,
  subPulse: 0.82,
  grainPulse: 0.48,
  bytePulse: 0.1,
  lastRatio: 1,
};

const compact = compactAudioFrame(rawFrame);
const compactBytes = compact.leftQ.byteLength + compact.rightQ.byteLength + compact.spectrum.byteLength;
const rawBytes = left.byteLength + right.byteLength + spec.byteLength;
assert.equal(compact.leftQ.length, CAPTURE_WAVE_SAMPLES);
assert.ok(compactBytes < rawBytes / 3);
assert.ok(MAX_LOGGED_FRAMES * compactBytes < 100 * 1024 * 1024);
assert.deepEqual(detectDrumHits(compact, [0, 0, 0]), detectDrumHits(rawFrame, [0, 0, 0]));

const sL = new Float32Array(new ArrayBuffer(FULL_WAVE_SAMPLES * 4));
const sR = new Float32Array(new ArrayBuffer(FULL_WAVE_SAMPLES * 4));
const sS = new Uint8Array(new ArrayBuffer(256));
const expanded = expandAudioFrame(compact, sL, sR, sS);
assert.equal(expanded.leftTime.length, FULL_WAVE_SAMPLES);
assert.equal(expanded.spectrum[200], 200);
assert.ok(Math.abs(expanded.leftTime[100] - rawFrame.leftTime[100]) < 0.02);

// 5. Visual engine BeatInfo contract: verify bar/beatInBar/newBar follow authoritative track state
// using SyntaxstepVisualEngine with a minimal canvas stub
const capturedBeatInfos: Array<{ bar: number; beatInBar: number; newBar: boolean; newBeat: boolean }> = [];
// Mock minimal browser globals needed by SyntaxstepVisualEngine constructor in Node
const makeMockCanvas = () => ({
  width: 0,
  height: 0,
  getContext: () => ({
    imageSmoothingEnabled: false,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    closePath() {},
    clip() {},
    rect() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    fill() {},
    stroke() {},
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    fillText() {},
    drawImage() {},
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  }),
});
const prevDoc = (globalThis as { document?: unknown }).document;
const prevPath2D = (globalThis as { Path2D?: unknown }).Path2D;
(globalThis as { document?: unknown }).document = { createElement: makeMockCanvas };
(globalThis as { Path2D?: unknown }).Path2D = class {
  rect() {}
  moveTo() {}
  lineTo() {}
  arc() {}
  closePath() {}
};
try {
  const { SyntaxstepVisualEngine } = await import('../src/visuals/engine');
  const { BUILTIN_PRESETS } = await import('../src/data/presets');
  const engine = new SyntaxstepVisualEngine('TEST-SEED', 110);
  const patch = structuredClone(BUILTIN_PRESETS[0]);
  patch.visual.mode = 'dp_contour_relief';
  const grid = buildEffectiveBeatGrid(baseAnalysis, 1);
  const ctx = makeMockCanvas().getContext() as unknown as CanvasRenderingContext2D;

  // Step through beats 0, 1, 2 (detected downbeat!), 3, 4, 5, 6 (detected downbeat!)
  // Capture what beat info the engine receives via a spy on dtScale/beat logic
  const times = [0.05, 0.55, 1.05, 1.55, 2.05, 2.55, 3.05];
  for (let i = 0; i < times.length; i++) {
    const pos = getTrackBeatPosition(grid, times[i]);
    const trackState = {
      currentTime: times[i],
      durationSec: baseAnalysis.durationSec,
      beatIndex: pos.beatIndex,
      barNumber: pos.barNumber,
      beatInBar: pos.beatInBar,
      beatPhase: pos.beatPhase,
      isDownbeat: pos.isDownbeat,
      isDropActive: false,
      effectiveBpm: grid.effectiveBpm,
    };
    engine.render(ctx, 640, 360, rawFrame, patch, i % 16, true, false, {
      nowMs: times[i] * 1000,
      track: trackState,
    });
    const actual = engine.getLastBeatInfo()!;
    capturedBeatInfos.push({
      bar: actual.bar,
      beatInBar: actual.beatInBar,
      newBar: actual.newBar,
      newBeat: actual.newBeat,
    });
  }
  assert.deepEqual(
    capturedBeatInfos.map((b) => b.newBar),
    [false, false, true, false, false, false, true],
    'engine.render newBar must fire strictly on beats 2 (1.0s) and 6 (3.0s), never on beat 0 or 4'
  );
  assert.equal(capturedBeatInfos[2].bar, 0, 'Detected downbeat 1.0s must be bar 0 (UI B01)');
  assert.equal(capturedBeatInfos[2].beatInBar, 0, 'Detected downbeat 1.0s must be beatInBar 0 (UI :1)');
  assert.equal(capturedBeatInfos[6].bar, 1, 'Detected downbeat 3.0s must be bar 1 (UI B02)');

  // 6. Verify 15 fps live preview and 60 fps offline export advance visual phase equally over 5 seconds
  const runPhaseAt = (fps: number) => {
    const eng = new SyntaxstepVisualEngine('PARITY-SEED', 110);
    const total = Math.round(fps * 5);
    for (let f = 0; f <= total; f++) {
      eng.render(ctx, 640, 360, rawFrame, patch, f % 16, true, false, {
        nowMs: (f * 1000) / fps,
      });
    }
    return eng.getPhase();
  };
  const phase15 = runPhaseAt(15);
  const phase60 = runPhaseAt(60);
  const relDiff = Math.abs(phase15 - phase60) / Math.max(1e-6, phase60);
  assert.ok(
    relDiff < 0.02,
    `15fps (${phase15.toFixed(4)}) and 60fps (${phase60.toFixed(4)}) phase diverged by ${(relDiff * 100).toFixed(2)}%`
  );
} finally {
  (globalThis as { document?: unknown }).document = prevDoc;
  (globalThis as { Path2D?: unknown }).Path2D = prevPath2D;
}

console.log('beatSyncAndExport tests passed (0.5x/1x/2x downbeats, pickup beats, PCM analysis, compact frames, engine BeatInfo & 15/60fps parity)');
