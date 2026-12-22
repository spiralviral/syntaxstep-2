import assert from 'node:assert/strict';
import {
  buildEffectiveBeatGrid,
  getTrackBeatPosition,
  resolveDownbeatPhase,
} from '../src/audio/beatTimeline';
import { analyzePcmSamples } from '../src/audio/trackAnalysisCore';
import { analyzeKeyAndLoudness } from '../src/audio/trackKey';
import {
  CAPTURE_WAVE_SAMPLES,
  FULL_WAVE_SAMPLES,
  MAX_LOGGED_FRAMES,
  buildStepEventTimeline,
  compactAudioFrame,
  expandAudioFrame,
  getAudioSampleCountForDuration,
  takeStepEventsThrough,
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

// 3b. Offline spectral centroid must move with the actual spectral centre, not zero-crossing rate.
const tonalSampleRate = 22050;
const makeTone = (hz: number) => {
  const samples = new Float32Array(tonalSampleRate * 2);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.sin((2 * Math.PI * hz * i) / tonalSampleRate) * 0.5;
  }
  return samples;
};
const lowCentroid = analyzeKeyAndLoudness(
  makeTone(220), tonalSampleRate, 0.5, 0.5
).spectralCentroidAvg;
const highCentroid = analyzeKeyAndLoudness(
  makeTone(4400), tonalSampleRate, 0.5, 0.5
).spectralCentroidAvg;
assert.ok(lowCentroid > 150 && lowCentroid < 350, `Expected low-tone centroid near 220 Hz, got ${lowCentroid}`);
assert.ok(highCentroid > 3000 && highCentroid < 5200, `Expected high-tone centroid near 4400 Hz, got ${highCentroid}`);
assert.ok(highCentroid > lowCentroid * 8, 'Spectral centroid must track spectral frequency changes');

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

// 4b. Captured step events survive a delayed animation callback and are replayed once at their timestamps.
const delayedCaptureLog = [
  {
    t: 0,
    frame: compact,
    step: 0,
    track: null,
    patch: {} as never,
  },
  {
    t: 116.7,
    frame: compact,
    step: 3,
    track: null,
    patch: {} as never,
    stepEvents: [
      { step: 1, t: 48 },
      { step: 2, t: 96 },
      { step: 3, t: 112 },
    ],
  },
];
const replayTimeline = buildStepEventTimeline(delayedCaptureLog);
assert.deepEqual(replayTimeline.map((event) => [event.step, event.t]), [
  [1, 48], [2, 96], [3, 112],
]);
assert.equal(replayTimeline[0].frame, compact, 'Replay event must retain the capture frame snapshot');
let replayCursor = 0;
const beforeFirstEvent = takeStepEventsThrough(replayTimeline, replayCursor, 47.9);
assert.equal(beforeFirstEvent.events.length, 0);
replayCursor = beforeFirstEvent.nextCursor;
const firstDelayedEvent = takeStepEventsThrough(replayTimeline, replayCursor, 66.7);
assert.deepEqual(firstDelayedEvent.events.map((event) => event.step), [1]);
replayCursor = firstDelayedEvent.nextCursor;
const twoMoreDelayedEvents = takeStepEventsThrough(replayTimeline, replayCursor, 116.7);
assert.deepEqual(twoMoreDelayedEvents.events.map((event) => event.step), [2, 3]);
assert.deepEqual(
  takeStepEventsThrough(replayTimeline, twoMoreDelayedEvents.nextCursor, 200).events,
  [],
  'Each captured event must be consumed exactly once'
);

// Audio is trimmed to the captured visual duration rather than extending the MP4 soundtrack.
assert.equal(getAudioSampleCountForDuration(48000, 480000, 2.5), 120000);
assert.equal(getAudioSampleCountForDuration(48000, 96000, 2.5), 96000);
assert.equal(getAudioSampleCountForDuration(48000, 480000, 0), 0);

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
    setTransform() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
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

  // Step through a full detected bar cycle at 0.5x, 1x, and 2x (downbeats at 1.0s and 3.0s)
  for (const mult of [0.5, 1, 2] as const) {
    const grid = buildEffectiveBeatGrid(baseAnalysis, mult);
    const expectedBpb = mult === 0.5 ? 2 : mult === 2 ? 8 : 4;
    const eng = new SyntaxstepVisualEngine('TEST-SEED', 110);
    const seen: Array<{ bar: number; beatInBar: number; beatsPerBar: number; newBar: boolean }> = [];
    for (let bi = 0; bi < grid.beats.length && grid.beats[bi] <= 3.1; bi++) {
      const t = grid.beats[bi] + 0.02;
      const pos = getTrackBeatPosition(grid, t);
      const trackState = {
        currentTime: t,
        durationSec: baseAnalysis.durationSec,
        beatIndex: pos.beatIndex,
        barNumber: pos.barNumber,
        beatInBar: pos.beatInBar,
        beatsPerBar: pos.beatsPerBar,
        beatPhase: pos.beatPhase,
        isDownbeat: pos.isDownbeat,
        isDropActive: false,
        effectiveBpm: grid.effectiveBpm,
      };
      eng.render(ctx, 640, 360, rawFrame, patch, bi % 16, true, false, {
        nowMs: t * 1000,
        track: trackState,
      });
      const actual = eng.getLastBeatInfo()!;
      seen.push({
        bar: actual.bar,
        beatInBar: actual.beatInBar,
        beatsPerBar: actual.beatsPerBar,
        newBar: actual.newBar,
      });
      assert.equal(actual.beatsPerBar, expectedBpb, `Engine BeatInfo.beatsPerBar mismatch at ${mult}x`);
      assert.ok(actual.beatInBar >= 0 && actual.beatInBar < expectedBpb, `beatInBar out of range at ${mult}x: ${actual.beatInBar}`);
      if (mult === 1) capturedBeatInfos.push({ ...actual });
    }
    const newBarTimes = seen
      .map((s, idx) => (s.newBar ? grid.beats[idx] : null))
      .filter((t): t is number => t !== null);
    assert.deepEqual(
      newBarTimes,
      [1.0, 3.0],
      `engine.render newBar must fire strictly at [1.0, 3.0] for ${mult}x, got ${JSON.stringify(newBarTimes)}`
    );
  }
  assert.equal(capturedBeatInfos[2].bar, 0, 'Detected downbeat 1.0s must be bar 0 (UI B01)');
  assert.equal(capturedBeatInfos[2].beatInBar, 0, 'Detected downbeat 1.0s must be beatInBar 0 (UI :1)');
  assert.equal(capturedBeatInfos[6].bar, 1, 'Detected downbeat 3.0s must be bar 1 (UI B02)');

  // 5b. Render every variable-bar visual style across 0.5x, 1x, and 2x without errors
  const variableBarModes = [
    'dp_contour_relief',
    'tx_ledger',
    'painted_bar',
    'one_beat_alignment',
    'domino_run',
    'growth_rings',
    'pin_fur',
  ] as const;
  for (const mode of variableBarModes) {
    const modePatch = structuredClone(patch);
    modePatch.visual.mode = mode;
    for (const mult of [0.5, 1, 2] as const) {
      const grid = buildEffectiveBeatGrid(baseAnalysis, mult);
      const eng = new SyntaxstepVisualEngine('STYLE-SEED', 110);
      for (const frac of [0, 0.25, 0.5, 0.75, 0.99]) {
        const t = 1.0 + frac * 2.0; // full bar from downbeat 1.0s to 3.0s
        const pos = getTrackBeatPosition(grid, t);
        eng.render(ctx, 640, 360, rawFrame, modePatch, 0, true, false, {
          nowMs: t * 1000,
          track: {
            currentTime: t,
            durationSec: baseAnalysis.durationSec,
            beatIndex: pos.beatIndex,
            barNumber: pos.barNumber,
            beatInBar: pos.beatInBar,
            beatsPerBar: pos.beatsPerBar,
            beatPhase: pos.beatPhase,
            isDownbeat: pos.isDownbeat,
            isDropActive: false,
            effectiveBpm: grid.effectiveBpm,
          },
        });
      }
    }
  }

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

  // 7. Queued step transitions (e.g. 240 BPM Synth/Hybrid crossing multiple steps between 15 fps preview draws)
  const qEng = new SyntaxstepVisualEngine('QUEUE-SEED', 110);
  qEng.render(ctx, 640, 360, rawFrame, patch, 0, true, false, { nowMs: 0 });
  assert.equal(qEng.getLastBeatInfo()!.bar, 0);
  // Steps 1, 2, 3, 4 all occurred between draws; flushing via pendingSteps must still count beat step 4
  qEng.render(ctx, 640, 360, rawFrame, patch, 4, true, false, {
    nowMs: 250,
    pendingSteps: [1, 2, 3, 4],
  });
  const afterQueue = qEng.getLastBeatInfo()!;
  assert.equal(afterQueue.newBeat, true, 'Flushed step queue containing step 4 must fire newBeat');
  assert.equal(afterQueue.beatInBar, 1, 'Flushed steps [1,2,3,4] after step 0 must land on beatInBar 1');

  // Flush a full extra 4-step beat (steps 5, 6, 7, 8) -> beatInBar 2
  qEng.render(ctx, 640, 360, rawFrame, patch, 8, true, false, {
    nowMs: 500,
    pendingSteps: [5, 6, 7, 8],
  });
  assert.equal(qEng.getLastBeatInfo()!.beatInBar, 2, 'Queued step 8 must advance synth beat counter');
  // Jumping straight to step 16 without skipping step 12 in pendingSteps must preserve bar 1 (newBar)
  qEng.render(ctx, 640, 360, rawFrame, patch, 16, true, false, {
    nowMs: 1000,
    pendingSteps: [9, 10, 11, 12, 13, 14, 15, 16],
  });
  assert.equal(qEng.getLastBeatInfo()!.bar, 1, 'Queued steps through 16 must advance to bar 1');
  assert.equal(qEng.getLastBeatInfo()!.beatInBar, 0, 'Queued step 16 must land on downbeat (beatInBar 0)');
  assert.equal(qEng.getLastBeatInfo()!.newBar, true, 'Queued step 16 must trigger newBar');

  // 8. Per-step snapshot and timestamp replay via pendingStepEvents
  const snapEng = new SyntaxstepVisualEngine('SNAP-SEED', 120);
  const snapPatch = structuredClone(patch);
  snapPatch.bpm = 120; // 125 ms per 16th-note step
  const silentFrame = {
    ...rawFrame,
    peakLevel: 0,
    rmsLevel: 0,
    subEnergy: 0,
    midEnergy: 0,
    highEnergy: 0,
    subPulse: 0,
    clickPulse: 0,
    tonePulse: 0,
    noisePulse: 0,
    grainPulse: 0,
    bytePulse: 0,
  };
  const hotFrame = {
    ...silentFrame,
    subPulse: 0.95,
    bytePulse: 0.9,
    highEnergy: 0.8,
  };
  snapEng.render(ctx, 640, 360, silentFrame, snapPatch, 0, true, false, { nowMs: 0 });
  const shiftBefore = (snapEng as unknown as { beatSeedShift: number }).beatSeedShift;
  // Pass a silent current frame, but the queued step-1 event carries hotFrame at timeMs = 125ms while draw is at 187.5ms
  snapEng.render(ctx, 640, 360, silentFrame, snapPatch, 1, true, false, {
    nowMs: 187.5,
    pendingStepEvents: [{ step: 1, timeMs: 125, frame: hotFrame }],
  });
  const shiftAfter = (snapEng as unknown as { beatSeedShift: number }).beatSeedShift;
  assert.ok(
    shiftAfter !== shiftBefore,
    'Queued step event must evaluate its own frame snapshot (hotFrame pulses should advance beatSeedShift even when live frame is silent)'
  );
  // stepFrac should be (187.5 - 125) / 125 = 0.5 -> beat.phase = (1 + 0.5) / 4 = 0.375
  assert.ok(
    Math.abs(snapEng.getLastBeatInfo()!.phase - 0.375) < 1e-4,
    `Expected beat.phase 0.375 from event timeMs=125 at nowMs=187.5, got ${snapEng.getLastBeatInfo()!.phase}`
  );

  // 9. Audio engine drainScheduledEvents preserves multiple overdue step events + timestamps until consumed or stopped
  const { SyntaxstepAudioEngine } = await import('../src/audio/engine');
  const audioEng = new SyntaxstepAudioEngine(snapPatch);
  const internals = audioEng as unknown as {
    ctx: { currentTime: number };
    isPlaying: boolean;
    pendingSteps: Array<{ time: number; step: number }>;
    drainScheduledEvents: () => void;
    getCurrentStep: () => number;
    consumeStepEvents: () => Array<{ time: number; step: number }>;
    stop: () => void;
  };
  internals.ctx = { currentTime: 2.5 };
  internals.isPlaying = true;
  internals.pendingSteps = [
    { time: 2.1, step: 1 },
    { time: 2.225, step: 2 },
    { time: 2.35, step: 3 },
    { time: 2.7, step: 4 }, // future event must remain pending
  ];
  internals.drainScheduledEvents();
  assert.equal(internals.getCurrentStep(), 3, 'activeVisualStep should still track latest overdue step');
  const consumed = audioEng.consumeStepEvents();
  assert.deepEqual(
    consumed,
    [
      { time: 2.1, step: 1 },
      { time: 2.225, step: 2 },
      { time: 2.35, step: 3 },
    ],
    'consumeStepEvents must return all overdue step events in order with original AudioContext timestamps'
  );
  assert.deepEqual(audioEng.consumeStepEvents(), [], 'consumeStepEvents must clear the queue');
  assert.equal(internals.pendingSteps.length, 1, 'Future step must remain queued');

  // Calling stop() must clear any unconsumed drained step events
  internals.ctx.currentTime = 3.0;
  internals.drainScheduledEvents();
  audioEng.stop();
  assert.deepEqual(audioEng.consumeStepEvents(), [], 'stop() must clear unconsumed drained step events');
} finally {
  (globalThis as { document?: unknown }).document = prevDoc;
  (globalThis as { Path2D?: unknown }).Path2D = prevPath2D;
}

console.log('beatSyncAndExport tests passed (0.5x/1x/2x downbeats, beatsPerBar, variable-bar styles, PCM analysis, compact frames, queued/per-step events, audio drain preservation & 15/60fps parity)');
