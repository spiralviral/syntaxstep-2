import assert from 'node:assert/strict';
import {
  buildStepEventTimeline,
  compactAudioFrame,
  getAudioSampleCountForDuration,
  takeStepEventsThrough,
} from '../src/utils/renderVideo';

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

assert.equal(getAudioSampleCountForDuration(48000, 480000, 2.5), 120000);
assert.equal(getAudioSampleCountForDuration(48000, 96000, 2.5), 96000);
assert.equal(getAudioSampleCountForDuration(48000, 480000, 0), 0);

process.stdout.write('Export replay timeline and audio-duration alignment tests passed.\\n');
