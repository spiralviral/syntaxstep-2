import assert from 'node:assert/strict';
import type { AudioFrameData } from '../src/types';
import {
  advanceAudioMotion,
  advanceCavaFalloff,
  createCavaFalloffState,
  createAudioMotionState,
  getAudioMotionTransform,
} from '../src/visuals/audioMotion';

function makeFrame(): AudioFrameData {
  return {
    leftTime: new Float32Array(256),
    rightTime: new Float32Array(256),
    spectrum: new Uint8Array(1024),
    spectrumBinHz: 48000 / 2048,
    peakLevel: 0,
    rmsLevel: 0,
    subEnergy: 0,
    midEnergy: 0,
    highEnergy: 0,
    spectralCentroid: 0.35,
    spectralFlatness: 0.2,
    zeroCrossingRate: 0,
    phaseCorrelation: 0,
    clickPulse: 0,
    tonePulse: 0,
    noisePulse: 0,
    subPulse: 0,
    grainPulse: 0,
    bytePulse: 0,
    lastRatio: 0,
  };
}

function fillBand(frame: AudioFrameData, start: number, end: number, value: number): void {
  for (let i = start; i < end; i++) frame.spectrum[i] = value;
}

const quiet = makeFrame();
fillBand(quiet, 0, 768, 12);
const quietState = createAudioMotionState();
for (let i = 0; i < 48; i++) advanceAudioMotion(quietState, quiet, 1);
const quietTransform = getAudioMotionTransform(quietState, 1920, 1080);

const bass = makeFrame();
fillBand(bass, 2, 6, 224);
fillBand(bass, 6, 18, 70);
fillBand(bass, 18, 107, 30);
fillBand(bass, 107, 384, 18);
fillBand(bass, 384, 768, 10);
bass.subEnergy = 0.82;
bass.rmsLevel = 0.36;
bass.spectralCentroid = 0.12;
const bassState = createAudioMotionState();
for (let i = 0; i < 48; i++) advanceAudioMotion(bassState, bass, 1);
const bassTransform = getAudioMotionTransform(bassState, 1920, 1080);
assert.ok(bassState.bass > quietState.bass + 0.2, 'Bass envelope must track sustained low-frequency energy.');
assert.ok(bassTransform.scaleY > quietTransform.scaleY + 0.025, 'Bass pressure must visibly expand the render vertically.');

const mids = makeFrame();
fillBand(mids, 2, 6, 18);
fillBand(mids, 6, 18, 60);
fillBand(mids, 18, 107, 218);
fillBand(mids, 107, 384, 105);
fillBand(mids, 384, 768, 20);
mids.midEnergy = 0.76;
mids.rmsLevel = 0.28;
mids.spectralCentroid = 0.62;
const midState = createAudioMotionState();
for (let i = 0; i < 48; i++) advanceAudioMotion(midState, mids, 1);
const midTransform = getAudioMotionTransform(midState, 1920, 1080);
assert.ok(midState.mid > quietState.mid + 0.2, 'Midrange envelope must track sustained mid-frequency energy.');
assert.ok(midTransform.scaleX > quietTransform.scaleX + 0.025, 'Midrange pressure must alter horizontal geometry.');

const shifted = makeFrame();
fillBand(shifted, 2, 6, 14);
fillBand(shifted, 6, 18, 22);
fillBand(shifted, 18, 107, 40);
fillBand(shifted, 107, 384, 236);
fillBand(shifted, 384, 768, 28);
shifted.highEnergy = 0.8;
shifted.spectralCentroid = 0.88;
advanceAudioMotion(bassState, shifted, 1);
assert.ok(bassState.flux > 0.05, 'Abrupt spectral redistribution must create motion even without a beat event.');
assert.ok(bassState.transient > 0.05, 'Spectral novelty must create a transient independent of kick/snare events.');
assert.ok(bassState.phase > 0, 'The content-driven morph clock must advance without BPM or beat input.');
assert.ok(midTransform.rotation !== quietTransform.rotation, 'Changing spectral balance must change the field orientation.');
const lowOnly = { ...quietState, low: 0.95 };
const highOnly = { ...quietState, high: 0.95 };
const airOnly = { ...quietState, air: 0.95 };
const lowTransform = getAudioMotionTransform(lowOnly, 1920, 1080);
const highTransform = getAudioMotionTransform(highOnly, 1920, 1080);
const airTransform = getAudioMotionTransform(airOnly, 1920, 1080);
assert.notEqual(lowTransform.shearY, quietTransform.shearY, 'Low frequencies must bend the field independently.');
assert.notEqual(highTransform.rotation, quietTransform.rotation, 'High frequencies must rotate the field independently.');
assert.notEqual(airTransform.translateX, quietTransform.translateX, 'Air frequencies must widen/shift the field independently.');
assert.notEqual(midTransform.shearX, quietTransform.shearX, 'Mid frequencies must shear the field independently.');

const beforeFreeze = { ...bassState, previousSpectrum: bassState.previousSpectrum.slice() };
advanceAudioMotion(bassState, makeFrame(), 0);
assert.equal(bassState.phase, beforeFreeze.phase, 'Frozen renders must not advance the audio-motion clock.');
assert.deepEqual(bassState.previousSpectrum, beforeFreeze.previousSpectrum, 'Frozen renders must preserve spectral history.');

const calmFrame = makeFrame();
for (let i = 0; i < 48; i++) advanceAudioMotion(bassState, calmFrame, 1);
assert.ok(bassState.transient < 0.2, 'Transient energy must release smoothly after the source becomes quiet.');

const cavaFrame = makeFrame();
fillBand(cavaFrame, 0, 1024, 220);
const cava = createCavaFalloffState(8);
for (let i = 0; i < 24; i++) advanceCavaFalloff(cava, cavaFrame, 1);
assert.ok(cava.values[0] > 0.7, 'CAVA bars must rise on sustained input.');
assert.ok(cava.peaks[0] >= cava.values[0], 'Peak hold must remain at or above the smoothed bar.');
const held = cava.values[0];
advanceCavaFalloff(cava, makeFrame(), 0);
assert.equal(cava.values[0], held, 'Frozen frames must not advance CAVA fall-off.');
for (let i = 0; i < 48; i++) advanceCavaFalloff(cava, makeFrame(), 1);
assert.ok(cava.values[0] < held, 'CAVA bars must fall after the source stops.');
assert.equal(advanceCavaFalloff(cava, cavaFrame, 1, 12).values.length, 12, 'Bar count changes must resize safely.');
console.log('Audio motion passed: independent spectral bands, continuous growth, spectral novelty, freeze behavior and CAVA fall-off.');
