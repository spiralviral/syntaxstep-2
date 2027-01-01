import assert from 'node:assert/strict';
import type { AudioFrameData } from '../src/types';
import { createAudioMotionState } from '../src/visuals/audioMotion';
import { deriveSoundRoleSignals } from '../src/visuals/soundEvents';
const frame: AudioFrameData = {
  leftTime: new Float32Array(128), rightTime: new Float32Array(128),
  spectrum: new Uint8Array(256), spectrumBinHz: 48000 / 512,
  peakLevel: 0.6, rmsLevel: 0.35, subEnergy: 0.9, midEnergy: 0.3, highEnergy: 0.2,
  spectralCentroid: 0.4, spectralFlatness: 0.2, zeroCrossingRate: 0.8, phaseCorrelation: 0.2,
  clickPulse: 0.9, tonePulse: 0.8, noisePulse: 0.4, subPulse: 0.95,
  grainPulse: 0.7, bytePulse: 0.85, lastRatio: 1,
};
const motion = { ...createAudioMotionState(), bass: 0.8, flux: 0.7, movement: 0.6 };
const signals = deriveSoundRoleSignals(frame, motion);
for (const [name, value] of Object.entries(signals)) assert.ok(value >= 0 && value <= 1, name);
assert.ok(signals.kick > signals.pluck * 0.8);
assert.ok(signals.snare > 0.8);
assert.ok(signals.bass > 0.7);
assert.ok(signals.pluck > 0.7);
assert.ok(signals.glitch > 0.7);
assert.ok(signals.feedback > 0.5);
const silence = deriveSoundRoleSignals({
  ...frame, subPulse: 0, clickPulse: 0, tonePulse: 0, noisePulse: 0,
  grainPulse: 0, bytePulse: 0, subEnergy: 0, zeroCrossingRate: 0,
}, createAudioMotionState());
assert.deepEqual(silence, { kick: 0, snare: 0, bass: 0, pluck: 0, glitch: 0, feedback: 0 });
console.log('Sound-role event tests passed.');
