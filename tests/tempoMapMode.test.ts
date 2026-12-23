import assert from 'node:assert/strict';
import { buildEffectiveBeatGrid, getTempoAtTime, getTrackBeatPosition } from '../src/audio/beatTimeline';
import type { TrackAnalysis } from '../src/types';

const analysis = {
  fileName: 'tempo-map-switch.wav',
  durationSec: 8,
  sampleRate: 44100,
  channels: 2,
  bpm: 120,
  bpmConfidence: 92,
  tempoMap: [{ timeSec: 0, bpm: 120 }, { timeSec: 4, bpm: 60 }],
  beatOffsetSec: 0,
  beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7],
  downbeats: [0, 2, 4, 6],
  onsets: [],
  drops: [],
  key: 'C',
  scale: 'major',
  keyConfidence: 90,
  rmsDb: -12,
  peakDb: -1,
  crestFactorDb: 11,
  spectralCentroidAvg: 1200,
  waveformPeaks: new Float32Array(8),
  lowTimeline: new Float32Array(8),
  midTimeline: new Float32Array(8),
  highTimeline: new Float32Array(8),
  hopSec: 0.01,
  frameLow: new Float32Array(800),
  frameMid: new Float32Array(800),
  frameHigh: new Float32Array(800),
  frameFlux: new Float32Array(800),
} satisfies TrackAnalysis;

const dynamic = buildEffectiveBeatGrid(analysis, 1, undefined, 'dynamic');
assert.equal(getTempoAtTime(dynamic.tempoMap, 3.9, 120), 120);
assert.equal(getTempoAtTime(dynamic.tempoMap, 4, 120), 60);
assert.equal(getTrackBeatPosition(dynamic, 1.1).effectiveBpm, 120);
assert.equal(getTrackBeatPosition(dynamic, 4.1).effectiveBpm, 60);
assert.ok(Math.abs(dynamic.beats[9] - 5) < 1e-6, 'Dynamic beats must slow to one beat per second after the change.');

const flat = buildEffectiveBeatGrid(analysis, 1, undefined, 'flat', 90);
assert.equal(getTrackBeatPosition(flat, 4.1).effectiveBpm, 90);
assert.ok(Math.abs(flat.beats[1] - 60 / 90) < 1e-4, 'Flat mode must rebuild a uniform 90 BPM beat grid.');

const edited = {
  ...analysis,
  tempoMap: [{ timeSec: 0, bpm: 110 }, { timeSec: 3, bpm: 140 }],
};
const manual = buildEffectiveBeatGrid(edited, 1, 3, 'dynamic');
assert.equal(getTrackBeatPosition(manual, 3.1).effectiveBpm, 140);
assert.equal(manual.beatsPerBar, 3);
assert.equal(getTrackBeatPosition(manual, 3.1).beatInBar, 3, 'The beat count continues through the tempo breakpoint; the selected 3-beat bar remains intact.');

console.log('Tempo-map mode tests passed (reviewed dynamic clock, flat clock, edited breakpoints and selectable meter).');
