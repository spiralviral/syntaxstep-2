import assert from 'node:assert/strict';
import {
  advanceReplayFrameCursor,
  buildStepEventTimeline,
  compactAudioFrame,
  takeStepEventsThrough,
} from '../src/utils/exportReplay';
import { getAudioAlignmentPlan, getAudioSampleCountForDuration } from '../src/utils/exportAudioAlignment';
import { audioEventTimeToExportMs, getExportDurationSeconds, getExportElapsedMs, getExportFrameCount, getExportFrameTimeMs } from '../src/utils/exportTiming';

const leftTime = new Float32Array(1024);
const rightTime = new Float32Array(1024);
const spectrum = new Uint8Array(256);
for (let i = 0; i < 1024; i++) {
  leftTime[i] = Math.sin((i / 1024) * Math.PI * 6) * 0.8;
  rightTime[i] = Math.cos((i / 1024) * Math.PI * 6) * 0.6;
}
const compact = compactAudioFrame({
  leftTime,
  rightTime,
  spectrum,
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
});

// A delayed animation callback drains three scheduled steps in one capture sample.
const captureLog = [
  { t: 0, frame: compact, step: -1, track: null, patch: {} as never },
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
const beforeFirstSample = advanceReplayFrameCursor(captureLog, 0, 47.9);
assert.deepEqual(beforeFirstSample, { frameIndex: 0, nextCursor: 0 });
const laterSample = advanceReplayFrameCursor(captureLog, beforeFirstSample.nextCursor, 116.7);
assert.deepEqual(laterSample, { frameIndex: 1, nextCursor: 1 });
assert.equal(advanceReplayFrameCursor([], 0, 0).frameIndex, -1);

const timeline = buildStepEventTimeline(captureLog);
assert.deepEqual(timeline.map((event) => [event.step, event.t]), [
  [1, 48], [2, 96], [3, 112],
]);
assert.equal(timeline[0].frame, compact, 'Replay event retains its source audio snapshot');

let cursor = 0;
const beforeFirst = takeStepEventsThrough(timeline, cursor, 47.9);
assert.equal(beforeFirst.events.length, 0);
cursor = beforeFirst.nextCursor;
const first = takeStepEventsThrough(timeline, cursor, 66.7);
assert.deepEqual(first.events.map((event) => event.step), [1]);
cursor = first.nextCursor;
const delayedBatch = takeStepEventsThrough(timeline, cursor, 116.7);
assert.deepEqual(delayedBatch.events.map((event) => event.step), [2, 3]);
assert.deepEqual(takeStepEventsThrough(timeline, delayedBatch.nextCursor, 200).events, []);

assert.equal(getAudioSampleCountForDuration(48000, 2.5), 120000);
assert.equal(getAudioSampleCountForDuration(48000, 0), 0);
assert.deepEqual(getAudioAlignmentPlan(100, 120), { targetSamples: 120, copySamples: 100, silenceSamples: 20, trimmedSamples: 0 });
assert.deepEqual(getAudioAlignmentPlan(140, 120), { targetSamples: 120, copySamples: 120, silenceSamples: 0, trimmedSamples: 20 });
assert.deepEqual(getAudioAlignmentPlan(120, 120), { targetSamples: 120, copySamples: 120, silenceSamples: 0, trimmedSamples: 0 });

// Capture, AudioContext events and offline frames share one explicit export timebase.
assert.equal(getExportElapsedMs(1250, 1000), 250);
assert.equal(getExportElapsedMs(900, 1000), 0);
assert.equal(getExportDurationSeconds(1000, 3250), 2.25);
assert.equal(audioEventTimeToExportMs(4.75, 5, 1000), 750);
assert.equal(audioEventTimeToExportMs(6, 5, 1000), 1000);
assert.equal(getExportFrameTimeMs(30, 30), 1000);
assert.equal(getExportFrameTimeMs(60, 60), 1000);
assert.equal(getExportFrameCount(2.01, 30), 60);
assert.equal(getExportFrameCount(2.01, 60), 121);
assert.equal(getExportFrameCount(15, 30), 450, 'A 15-second 30fps export is exactly 450 frames');
assert.equal(getExportFrameCount(15, 60), 900, 'A 15-second 60fps export is exactly 900 frames');

process.stdout.write('Export replay timeline and audio-duration alignment tests passed.\\n');
