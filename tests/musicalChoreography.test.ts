import assert from 'node:assert/strict';
import type { TrackAnalysis } from '../src/types';
import type { EffectiveBeatGrid } from '../src/audio/beatTimeline';
import { buildMusicalChoreography, getMusicalChoreographyAt } from '../src/audio/musicalChoreography';

const durationSec = 64;
const hopSec = 0.1;
const frameCount = durationSec / hopSec;
const frameLow = new Float32Array(frameCount);
const frameMid = new Float32Array(frameCount);
const frameHigh = new Float32Array(frameCount);
const frameFlux = new Float32Array(frameCount);

function envelope(phrase: number, progress: number): number {
  switch (phrase) {
    case 0: return 0.12;
    case 1: return 0.12 + progress * 0.55;
    case 2: return 0.86;
    case 3: return 0.94;
    case 4: return 0.92 - progress * 0.70;
    case 5: return 0.12;
    case 6: return 0.40;
    default: return 0.40 - progress * 0.23;
  }
}

for (let i = 0; i < frameCount; i++) {
  const timeSec = i * hopSec;
  const phrase = Math.min(7, Math.floor(timeSec / 8));
  const progress = (timeSec - phrase * 8) / 8;
  const energy = envelope(phrase, progress);
  frameLow[i] = energy;
  frameMid[i] = energy;
  frameHigh[i] = energy;
  frameFlux[i] = phrase === 1 ? 0.12 : phrase === 2 ? 0.08 : 0.01;
}

const analysis: TrackAnalysis = {
  fileName: 'phrase-fixture.wav',
  durationSec,
  sampleRate: 48000,
  channels: 2,
  bpm: 120,
  bpmConfidence: 99,
  tempoMap: [{ timeSec: 0, bpm: 120 }],
  beatOffsetSec: 0,
  beats: Array.from({ length: 128 }, (_, index) => index * 0.5),
  downbeats: Array.from({ length: 32 }, (_, index) => index * 2),
  onsets: Array.from({ length: 64 }, (_, index) => index + 0.25),
  drops: [16.0],
  key: 'C',
  scale: 'major',
  keyConfidence: 80,
  rmsDb: -12,
  peakDb: -1,
  crestFactorDb: 11,
  spectralCentroidAvg: 2400,
  waveformPeaks: new Float32Array(300),
  lowTimeline: new Float32Array(300),
  midTimeline: new Float32Array(300),
  highTimeline: new Float32Array(300),
  hopSec,
  frameLow,
  frameMid,
  frameHigh,
  frameFlux,
};

const beatGrid = {
  beats: analysis.beats,
  downbeatBeatIndices: Array.from({ length: 32 }, (_, index) => index * 4),
  beatsPerBar: 4,
} as unknown as EffectiveBeatGrid;

const timeline = buildMusicalChoreography(analysis, beatGrid);
assert.equal(timeline.phrases.length, 8, 'A 64-second 120 BPM track should produce eight four-bar phrases.');
assert.deepEqual(timeline.phrases.map((phrase) => phrase.kind), [
  'intro', 'build', 'drop', 'peak', 'release', 'breakdown', 'steady', 'outro',
]);

const atBuildStart = getMusicalChoreographyAt(timeline, 8);
const atBuildMiddle = getMusicalChoreographyAt(timeline, 12);
const atBuildEnd = getMusicalChoreographyAt(timeline, 16);
assert.equal(atBuildStart?.kind, 'build');
assert.equal(atBuildStart?.phraseIndex, 1);
assert.equal(atBuildStart?.phrasePhase, 0);
assert.equal(atBuildStart?.boundary, 1);
assert.equal(atBuildMiddle?.phrasePhase, 0.5);
assert.equal(atBuildMiddle?.boundary, 0);
assert.equal(atBuildEnd?.kind, 'drop');

const drop = getMusicalChoreographyAt(timeline, 18);
assert.equal(drop?.kind, 'drop');
assert.ok((drop?.tension ?? 0) > (atBuildMiddle?.tension ?? 0), 'The drop should carry higher musical tension than the middle of the build.');
assert.ok((drop?.contrast ?? 0) > 0, 'Phrase transitions should expose local contrast.');

const repeat = buildMusicalChoreography(analysis, beatGrid);
assert.deepEqual(repeat, timeline, 'Phrase analysis must be deterministic for identical analysis and beat-grid inputs.');

const damaged: TrackAnalysis = {
  ...analysis,
  frameLow: analysis.frameLow.slice(),
  frameMid: analysis.frameMid.slice(),
  frameHigh: analysis.frameHigh.slice(),
  frameFlux: analysis.frameFlux.slice(),
};
damaged.frameLow.fill(Number.NaN, 0, 40);
damaged.frameMid.fill(Number.NaN, 40, 80);
damaged.frameHigh.fill(Number.NaN, 80, 120);
damaged.frameFlux.fill(Number.NaN, 120, 160);
const tolerant = buildMusicalChoreography(damaged, beatGrid);
assert.equal(tolerant.phrases.length, 8);
for (const phrase of tolerant.phrases) {
  for (const value of [phrase.intensity, phrase.low, phrase.mid, phrase.high, phrase.flux, phrase.tension, phrase.contrast]) {
    assert.ok(Number.isFinite(value), 'Malformed analysis samples must not create non-finite choreography values.');
  }
}

const empty: TrackAnalysis = { ...analysis, durationSec: 0 };
assert.deepEqual(buildMusicalChoreography(empty, beatGrid), { durationSec: 0, phrases: [] });
assert.equal(getMusicalChoreographyAt(timeline, -10)?.phraseIndex, 0);
assert.equal(getMusicalChoreographyAt(timeline, durationSec + 10)?.phraseIndex, 7);

console.log('Musical choreography passed: phrase roles, boundaries, section phase, contrast and deterministic malformed-input handling.');
